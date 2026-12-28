// functions/src/shifts/shift-rules.ts
import { type CallableRequest, HttpsError } from 'firebase-functions/v2/https';
import { Timestamp, type Firestore, type Transaction } from 'firebase-admin/firestore';
import { resolveWorkShift, WorkShiftSchema } from '#shared-canon';
import type { CreateWorkShiftInput } from '#shared-canon/schemas/work-shift.schema.js';
import { hasApprovalRole } from '../core/mutations';

export interface ShiftBounds {
  startUtc: Date;
  endUtc: Date;
}

/** Cada persona gestiona sus turnos; supervisor y admin, los de cualquiera. */
export function assertCanManageShift(request: CallableRequest, employeeId: string): void {
  if (request.auth?.uid !== employeeId && !hasApprovalRole(request)) {
    throw new HttpsError('permission-denied', 'No tienes permiso sobre este turno.');
  }
}

export function computeShiftUtcBounds(data: CreateWorkShiftInput): ShiftBounds {
  try {
    const { start, endExclusive } = resolveWorkShift(
      WorkShiftSchema.parse({
        localDate: data.localDate,
        startLocalTime: data.startLocalTime,
        endLocalTime: data.endLocalTime,
        endDayOffset: data.endDayOffset,
        timeZone: data.timeZone,
      })
    );
    return { startUtc: new Date(start), endUtc: new Date(endExclusive) };
  } catch (err) {
    // Hora inexistente o repetida, o fin que no es posterior al inicio
    if (err instanceof RangeError) throw new HttpsError('invalid-argument', err.message);
    throw err;
  }
}

export async function assertNoOverlap(
  tx: Transaction,
  db: Firestore,
  employeeId: string,
  { startUtc, endUtc }: ShiftBounds,
  ignoreShiftId?: string
): Promise<void> {
  // Un turno dura menos de 48 h de reloj; 49 h reales cubren el cambio de otoño
  const windowStart = new Date(startUtc.getTime() - 49 * 60 * 60 * 1000);
  const snap = await tx.get(
    db
      .collection('workShifts')
      .where('employeeId', '==', employeeId)
      .where('startUtc', '>=', Timestamp.fromDate(windowStart))
      .where('startUtc', '<', Timestamp.fromDate(endUtc))
  );

  const overlaps = snap.docs.some(
    (doc) => doc.id !== ignoreShiftId && (doc.get('endUtc') as Timestamp).toMillis() > startUtc.getTime()
  );
  if (overlaps) throw new HttpsError('already-exists', 'Existe un turno solapado para este empleado.');
}
