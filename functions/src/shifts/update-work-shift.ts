// functions/src/shifts/update-work-shift.ts
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { FieldValue, Timestamp, getFirestore } from 'firebase-admin/firestore';
import { z } from 'zod';
import {
  CreateWorkShiftSchema,
  WorkShiftDocSchema,
  WorkShiftPatchSchema,
} from '#shared-canon/schemas/work-shift.schema.js';
import { addConflictAudit } from '../audit/conflict-audit';
import { hasApprovalRole, MutationIdSchema, parseInput, requireUid, runOnce } from '../core/mutations';
import { assertCanManageShift, assertNoOverlap, computeShiftUtcBounds } from './shift-rules';

const UpdateWorkShiftInputSchema = z.object({
  shiftId: z.string().min(1),
  mutationId: MutationIdSchema,
  expectedVersion: z.number().int().min(1),
  patch: WorkShiftPatchSchema,
  // Solo al resolver un conflicto (§10)
  conflictStrategy: z.enum(['force_client', 'manual_merge']).optional(),
});

export const updateWorkShift = onCall({ region: 'europe-west1', cors: true }, async (request) => {
  const uid = requireUid(request);
  const input = parseInput(UpdateWorkShiftInputSchema, request.data);
  if (input.conflictStrategy === 'force_client' && !hasApprovalRole(request)) {
    throw new HttpsError('permission-denied', 'Requiere rol de supervisor.');
  }

  const db = getFirestore();
  const shiftRef = db.collection('workShifts').doc(input.shiftId);

  return runOnce(db, uid, input.mutationId, async (tx) => {
    const snap = await tx.get(shiftRef);
    if (!snap.exists) throw new HttpsError('not-found', 'Turno no encontrado.');

    const current = WorkShiftDocSchema.parse({ id: snap.id, ...snap.data() });
    assertCanManageShift(request, current.employeeId);

    if (current.version !== input.expectedVersion) {
      throw new HttpsError('failed-precondition', 'Conflicto de versión.', {
        serverVersion: current.version,
        serverSnapshot: current, // Fechas ya convertidas a cadenas canónicas
      });
    }

    // Se valida el turno resultante completo y se recalcula su proyección UTC
    const { endDayOffset = current.endDayOffset, ...changes } = input.patch;
    const next = parseInput(CreateWorkShiftSchema, {
      ...current,
      ...changes,
      endDayOffset: endDayOffset ?? undefined,
    });
    const bounds = computeShiftUtcBounds(next);
    await assertNoOverlap(tx, db, next.employeeId, bounds, shiftRef.id);

    const version = current.version + 1;
    tx.update(shiftRef, {
      ...next,
      endDayOffset: next.endDayOffset ?? FieldValue.delete(),
      startUtc: Timestamp.fromDate(bounds.startUtc),
      endUtc: Timestamp.fromDate(bounds.endUtc),
      version,
      updatedAt: FieldValue.serverTimestamp(),
    });

    if (input.conflictStrategy) {
      addConflictAudit(tx, db, input.mutationId, {
        userId: uid,
        entityType: 'workShift',
        entityId: shiftRef.id,
        strategy: input.conflictStrategy,
        serverVersion: current.version,
      });
    }
    return { id: shiftRef.id, version };
  });
});
