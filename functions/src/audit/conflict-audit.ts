// functions/src/audit/conflict-audit.ts
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { FieldValue, getFirestore, type Firestore, type Transaction } from 'firebase-admin/firestore';
import { z } from 'zod';
import { hasApprovalRole, MutationIdSchema, parseInput, requireUid, runOnce } from '../core/mutations';

// Colección y campo del propietario de cada entidad que admite conflictos
const ENTITIES = {
  workShift: { collection: 'workShifts', ownerField: 'employeeId' },
  order: { collection: 'orders', ownerField: 'userId' },
  recurringAlarm: { collection: 'recurringAlarms', ownerField: 'userId' },
} as const;

export interface ConflictAudit {
  userId: string;
  entityType: keyof typeof ENTITIES;
  entityId: string;
  strategy: 'keep_server' | 'force_client' | 'manual_merge';
  serverVersion: number;
}

/** Añade el registro dentro de la transacción que resuelve el conflicto. */
export function addConflictAudit(tx: Transaction, db: Firestore, auditId: string, audit: ConflictAudit): void {
  tx.set(db.collection('conflictAudits').doc(`${audit.userId}_${auditId}`), {
    ...audit,
    resolvedAt: FieldValue.serverTimestamp(), // Instante canónico UTC del servidor
  });
}

const KeepServerInputSchema = z.object({
  mutationId: MutationIdSchema, // La operación que provocó el conflicto
  entityType: z.enum(['workShift', 'order', 'recurringAlarm']),
  entityId: z.string().min(1),
  serverVersion: z.number().int().min(1),
});

/** Registra que el usuario descartó su cambio. Las otras estrategias se auditan al escribir. */
export const logKeepServer = onCall({ region: 'europe-west1', cors: true }, async (request) => {
  const uid = requireUid(request);
  const input = parseInput(KeepServerInputSchema, request.data);
  const { collection, ownerField } = ENTITIES[input.entityType];
  const db = getFirestore();

  return runOnce(db, uid, input.mutationId, async (tx) => {
    const entity = await tx.get(db.collection(collection).doc(input.entityId));
    if (!entity.exists) throw new HttpsError('not-found', 'Entidad no encontrada.');
    if (entity.get(ownerField) !== uid && !hasApprovalRole(request)) {
      throw new HttpsError('permission-denied', 'No tienes permiso sobre esta entidad.');
    }

    addConflictAudit(tx, db, input.mutationId, {
      userId: uid,
      entityType: input.entityType,
      entityId: input.entityId,
      strategy: 'keep_server',
      serverVersion: input.serverVersion,
    });
    return { logged: true };
  });
});
