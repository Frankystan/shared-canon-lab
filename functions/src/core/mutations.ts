// functions/src/core/mutations.ts
import { type CallableRequest, HttpsError } from 'firebase-functions/v2/https';
import { FieldValue, Timestamp, type Firestore, type Transaction } from 'firebase-admin/firestore';
import { z } from 'zod';

const TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const MutationIdSchema = z.string().uuid();

export function requireUid(request: CallableRequest): string {
  if (!request.auth?.uid) throw new HttpsError('unauthenticated', 'Debes iniciar sesión.');
  return request.auth.uid;
}

export function hasApprovalRole(request: CallableRequest): boolean {
  return ['supervisor', 'admin'].includes(String(request.auth?.token['role']));
}

export function parseInput<S extends z.ZodType>(schema: S, data: unknown): z.output<S> {
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    throw new HttpsError('invalid-argument', 'Datos inválidos.', z.flattenError(parsed.error));
  }
  return parsed.data;
}

/**
 * Ejecuta `work` una sola vez por usuario y `mutationId`. Si la operación ya se confirmó,
 * devuelve el resultado guardado. `work` debe hacer todas sus lecturas antes de escribir.
 */
export function runOnce<T extends object>(
  db: Firestore,
  uid: string,
  mutationId: string,
  work: (tx: Transaction) => Promise<T>
): Promise<T> {
  // El uid forma parte de la clave: nadie puede leer el resultado de otro usuario
  const ref = db.collection('processedMutations').doc(`${uid}_${mutationId}`);

  return db.runTransaction(async (tx) => {
    const processed = await tx.get(ref);
    if (processed.exists) return processed.get('result') as T;

    const result = await work(tx);
    tx.set(ref, {
      result,
      processedAt: FieldValue.serverTimestamp(),
      expireAt: Timestamp.fromMillis(Date.now() + TTL_MS), // Campo de la política TTL
    });
    return result;
  });
}
