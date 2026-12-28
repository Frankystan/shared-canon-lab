// functions/src/notifications/send-conflict-push.ts
import { getMessaging } from 'firebase-admin/messaging';
import { getFirestore } from 'firebase-admin/firestore';

export async function sendConflictPush(
  userId: string,
  entityLabel: string,
  entityId: string
): Promise<void> {
  const db = getFirestore();
  const tokensSnap = await db.collection(`users/${userId}/fcmTokens`).get();
  if (tokensSnap.empty) return;

  await getMessaging().sendEachForMulticast({
    tokens: tokensSnap.docs.map((d) => d.id),
    data: {
      title: 'Conflicto de sincronización',
      body: `Tu cambio en "${entityLabel}" requiere revisión manual.`,
      type: 'sync_conflict',
      entityId,
      route: '/sync-conflicts',
    },
  });
}
