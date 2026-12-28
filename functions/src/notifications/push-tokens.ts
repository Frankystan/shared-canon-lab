// functions/src/notifications/push-tokens.ts
import { onCall } from 'firebase-functions/v2/https';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { z } from 'zod';
import { parseInput, requireUid } from '../core/mutations';

// El token es el ID del documento: se acota a los caracteres que usa FCM
const PushTokenSchema = z.object({ token: z.string().regex(/^[\w:-]{20,1000}$/) });
const OPTIONS = { region: 'europe-west1', cors: true };

export const registerPushToken = onCall(OPTIONS, async (request) => {
  const uid = requireUid(request);
  const { token } = parseInput(PushTokenSchema, request.data);
  await getFirestore().doc(`users/${uid}/fcmTokens/${token}`).set({
    userAgent: (request.rawRequest.get('user-agent') ?? '').slice(0, 300),
    refreshedAt: FieldValue.serverTimestamp(),
  });
  return { ok: true };
});

export const unregisterPushToken = onCall(OPTIONS, async (request) => {
  const uid = requireUid(request);
  const { token } = parseInput(PushTokenSchema, request.data);
  await getFirestore().doc(`users/${uid}/fcmTokens/${token}`).delete();
  return { ok: true };
});
