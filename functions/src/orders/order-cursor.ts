// functions/src/orders/order-cursor.ts
import { HttpsError } from 'firebase-functions/v2/https';
import { Timestamp, type QueryDocumentSnapshot } from 'firebase-admin/firestore';
import { z } from 'zod';
import type { OrderCursor } from '#shared-canon/schemas/order.schema.js';

// Valor EXACTO del campo de orden. Un ISO con milisegundos perdería los microsegundos
// de serverTimestamp() y el cursor saltaría o repetiría filas.
const CursorValueSchema = z.union([
  z.object({ t: z.tuple([z.number().int(), z.number().int().min(0).max(999_999_999)]) }),
  z.object({ v: z.union([z.string(), z.number(), z.boolean(), z.null()]) }),
]);

/** Se crea con la última fila LEÍDA, aunque no supere la validación: así la página siempre avanza. */
export function toOrderCursor(doc: QueryDocumentSnapshot, field: string): OrderCursor {
  const value: unknown = doc.get(field);
  const encoded = value instanceof Timestamp ? { t: [value.seconds, value.nanoseconds] } : { v: value };
  return { sortValue: JSON.stringify(CursorValueSchema.parse(encoded)), id: doc.id };
}

export function fromOrderCursor(cursor: OrderCursor): [value: unknown, id: string] {
  try {
    const decoded = CursorValueSchema.parse(JSON.parse(cursor.sortValue));
    return ['t' in decoded ? new Timestamp(...decoded.t) : decoded.v, cursor.id];
  } catch {
    throw new HttpsError('invalid-argument', 'Cursor de paginación inválido.');
  }
}
