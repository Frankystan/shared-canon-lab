// functions/src/notifications/send-alarm-push.ts
import { getMessaging } from 'firebase-admin/messaging';
import { getFirestore } from 'firebase-admin/firestore';

export async function sendAlarmPush(
  userId: string,
  alarm: { alarmId: string; label: string }
): Promise<{ sent: number; failed: number }> {
  const db = getFirestore();
  const tokensSnap = await db.collection(`users/${userId}/fcmTokens`).get();
  if (tokensSnap.empty) return { sent: 0, failed: 0 };

  const tokens = tokensSnap.docs.map((d) => d.id);
  const response = await getMessaging().sendEachForMulticast({
    tokens,
    // Solo `data`: el aviso lo construye el Service Worker
    data: { title: 'Alarma programada', body: alarm.label, route: '/alarms', tag: alarm.alarmId },
    webpush: { headers: { Urgency: 'high', TTL: '300' } }, // Pasados 5 minutos ya no sirve
  });

  // Solo los tokens dados de baja: un fallo pasajero de FCM no debe borrar el dispositivo
  await Promise.all(
    response.responses.map((res, idx) =>
      res.error?.code === 'messaging/registration-token-not-registered' ? tokensSnap.docs[idx].ref.delete() : null
    )
  );
  return { sent: response.successCount, failed: response.failureCount };
}
