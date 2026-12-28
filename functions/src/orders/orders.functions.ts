import { onCall, HttpsError, CallableRequest } from 'firebase-functions/v2/https';
import * as logger from 'firebase-functions/logger';
import {
  FieldPath,
  FieldValue,
  Timestamp,
  getFirestore,
} from 'firebase-admin/firestore';
import { z } from 'zod';
import {
  CreateOrderSchema,
  Order,
  OrderCursor,
  OrderQuerySchema,
  OrderSchema,
  PaginatedOrdersResponse,
  UpdateOrderSchema,
} from '#shared-canon/schemas/order.schema.js';
import { fromOrderCursor, toOrderCursor } from './order-cursor';

const REGION_OPTS = { region: 'europe-west1', cors: true } as const;
const IdInputSchema = z.object({ id: z.string().min(1) });
const UpdatePayloadSchema = z.object({
  id: z.string().min(1),
  data: UpdateOrderSchema,
});

function requireUid(request: CallableRequest): string {
  if (!request.auth?.uid) {
    throw new HttpsError('unauthenticated', 'Debes iniciar sesión.');
  }
  return request.auth.uid;
}

async function getOwnedOrderRef(uid: string, orderId: string) {
  const db = getFirestore();
  const ref = db.collection('orders').doc(orderId);
  const snap = await ref.get();

  if (!snap.exists) {
    throw new HttpsError('not-found', 'Pedido no encontrado.');
  }
  if (snap.data()?.['userId'] !== uid) {
    throw new HttpsError('permission-denied', 'No tienes permiso sobre este pedido.');
  }
  return ref;
}

// ============================================================================
// 1. LISTAR CON PAGINACIÓN, RANGOS Y ORDENACIÓN DINÁMICA
// ============================================================================
export const listOrders = onCall(
  REGION_OPTS,
  async (request): Promise<PaginatedOrdersResponse> => {
    const uid = requireUid(request);
    const parsed = OrderQuerySchema.safeParse(request.data);
    if (!parsed.success) {
      throw new HttpsError(
        'invalid-argument',
        'Parámetros de consulta inválidos.',
        parsed.error.flatten()
      );
    }

    const {
      dateField,
      startUtc,
      endUtc,
      sortBy,
      sortDirection,
      includeDeleted,
      pageSize,
      cursor,
    } = parsed.data;

    const hasRange = Boolean(startUtc || endUtc);
    // Regla de Firestore: si hay filtro de rango en dateField, debe ser el primer orderBy
    const primarySortField = hasRange ? dateField : sortBy;

    const db = getFirestore();
    let query: FirebaseFirestore.Query = db
      .collection('orders')
      .where('userId', '==', uid);

    if (!includeDeleted) {
      query = query.where('deletedAt', '==', null);
    }
    if (startUtc) {
      query = query.where(dateField, '>=', Timestamp.fromDate(new Date(startUtc)));
    }
    if (endUtc) {
      query = query.where(dateField, '<', Timestamp.fromDate(new Date(endUtc)));
    }

    query = query
      .orderBy(primarySortField, sortDirection)
      .orderBy(FieldPath.documentId(), sortDirection);

    if (cursor) {
      query = query.startAfter(...fromOrderCursor(cursor));
    }

    const snapshot = await query.limit(pageSize + 1).get();
    const hasMore = snapshot.docs.length > pageSize;
    const pageDocs = hasMore ? snapshot.docs.slice(0, pageSize) : snapshot.docs;

    const items: Order[] = [];
    for (const doc of pageDocs) {
      const res = OrderSchema.safeParse({ id: doc.id, ...doc.data() });
      if (!res.success) {
        logger.error('Documento corrupto en orders', { orderId: doc.id, issues: res.error.flatten() });
        continue;
      }
      items.push(res.data);
    }

    const lastDoc = pageDocs.at(-1);
    const nextCursor: OrderCursor | null =
      hasMore && lastDoc ? toOrderCursor(lastDoc, primarySortField) : null;

    return { items, nextCursor, hasMore };
  }
);

// ============================================================================
// 2. CREAR PEDIDO
// ============================================================================
export const createOrder = onCall(REGION_OPTS, async (request): Promise<Order> => {
  const uid = requireUid(request);
  const parsed = CreateOrderSchema.safeParse(request.data);
  if (!parsed.success) {
    throw new HttpsError('invalid-argument', 'Datos de pedido inválidos.', parsed.error.flatten());
  }

  const db = getFirestore();
  const ref = db.collection('orders').doc();

  await ref.set({
    ...parsed.data,
    userId: uid,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    deletedAt: null,
  });

  const saved = await ref.get();
  return OrderSchema.parse({ id: saved.id, ...saved.data() });
});

// ============================================================================
// 3. ACTUALIZAR PEDIDO
// ============================================================================
export const updateOrder = onCall(REGION_OPTS, async (request): Promise<Order> => {
  const uid = requireUid(request);
  const parsed = UpdatePayloadSchema.safeParse(request.data);
  if (!parsed.success) {
    throw new HttpsError('invalid-argument', 'Datos de actualización inválidos.', parsed.error.flatten());
  }

  const ref = await getOwnedOrderRef(uid, parsed.data.id);
  await ref.update({
    ...parsed.data.data,
    updatedAt: FieldValue.serverTimestamp(),
  });

  const updated = await ref.get();
  return OrderSchema.parse({ id: updated.id, ...updated.data() });
});

// ============================================================================
// 4. BORRADO LÓGICO (SOFT DELETE)
// ============================================================================
export const softDeleteOrder = onCall(REGION_OPTS, async (request): Promise<Order> => {
  const uid = requireUid(request);
  const { id } = IdInputSchema.parse(request.data);
  const ref = await getOwnedOrderRef(uid, id);

  await ref.update({
    deletedAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  const deleted = await ref.get();
  return OrderSchema.parse({ id: deleted.id, ...deleted.data() });
});

// ============================================================================
// 5. RESTAURAR PEDIDO
// ============================================================================
export const restoreOrder = onCall(REGION_OPTS, async (request): Promise<Order> => {
  const uid = requireUid(request);
  const { id } = IdInputSchema.parse(request.data);
  const ref = await getOwnedOrderRef(uid, id);

  await ref.update({
    deletedAt: null,
    updatedAt: FieldValue.serverTimestamp(),
  });

  const restored = await ref.get();
  return OrderSchema.parse({ id: restored.id, ...restored.data() });
});

// ============================================================================
// 6. BORRADO FÍSICO DEFINITIVO (HARD DELETE)
// ============================================================================
export const hardDeleteOrder = onCall(REGION_OPTS, async (request): Promise<{ deleted: true }> => {
  const uid = requireUid(request);
  const { id } = IdInputSchema.parse(request.data);
  const ref = await getOwnedOrderRef(uid, id);

  await ref.delete();
  return { deleted: true };
});
