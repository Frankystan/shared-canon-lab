// functions/src/shifts/create-work-shift.ts
import { onCall } from 'firebase-functions/v2/https';
import { FieldValue, Timestamp, getFirestore } from 'firebase-admin/firestore';
import { CreateWorkShiftSchema } from '#shared-canon/schemas/work-shift.schema.js';
import { MutationIdSchema, parseInput, requireUid, runOnce } from '../core/mutations';
import { assertCanManageShift, assertNoOverlap, computeShiftUtcBounds } from './shift-rules';

export const createWorkShift = onCall({ region: 'europe-west1', cors: true }, async (request) => {
  const uid = requireUid(request);
  const mutationId = parseInput(MutationIdSchema, request.data?.mutationId);
  const data = parseInput(CreateWorkShiftSchema, request.data);
  assertCanManageShift(request, data.employeeId);

  const bounds = computeShiftUtcBounds(data);
  const db = getFirestore();

  return runOnce(db, uid, mutationId, async (tx) => {
    await assertNoOverlap(tx, db, data.employeeId, bounds);

    const ref = db.collection('workShifts').doc();
    tx.set(ref, {
      ...data,
      startUtc: Timestamp.fromDate(bounds.startUtc),
      endUtc: Timestamp.fromDate(bounds.endUtc),
      version: 1,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    return {
      id: ref.id,
      ...data,
      startUtc: bounds.startUtc.toISOString(),
      endUtc: bounds.endUtc.toISOString(),
      version: 1,
    };
  });
});
