// functions/src/monitoring/monitor-conflict-volume.ts
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { defineSecret } from 'firebase-functions/params';
import * as logger from 'firebase-functions/logger';
import { FieldValue, Timestamp, getFirestore } from 'firebase-admin/firestore';

const alertWebhookUrl = defineSecret('ALERT_WEBHOOK_URL');

const WINDOW_MINUTES = 15;
const THRESHOLD = 25;
const COOLDOWN_MINUTES = 30;

export const monitorConflictVolume = onSchedule(
  {
    schedule: 'every 5 minutes',
    timeZone: 'UTC',
    region: 'europe-west1',
    secrets: [alertWebhookUrl],
  },
  async () => {
    const db = getFirestore();
    const nowMs = Date.now();
    const windowStart = Timestamp.fromDate(new Date(nowMs - WINDOW_MINUTES * 60_000));

    // Agregación count(): cuesta 1 lectura por cada 1000 documentos contados
    const countSnap = await db
      .collection('conflictAudits')
      .where('resolvedAt', '>=', windowStart)
      .count()
      .get();

    const conflictCount = countSnap.data().count;
    if (conflictCount < THRESHOLD) return;

    // Control de cooldown para evitar spam de alertas
    const alertRef = db.collection('systemAlerts').doc('conflictVolume');
    const lastAlertSnap = await alertRef.get();
    const lastSentAt = (lastAlertSnap.data()?.['lastSentAt'] as Timestamp | undefined)?.toMillis() ?? 0;

    if (nowMs - lastSentAt < COOLDOWN_MINUTES * 60_000) {
      logger.info('Pico de conflictos activo, pero en periodo de cooldown.', { conflictCount });
      return;
    }

    const message = `⚠️ Alerta de sincronización: ${conflictCount} conflictos en los últimos ${WINDOW_MINUTES} min (umbral: ${THRESHOLD}).`;
    logger.error('CONFLICT_SPIKE_ALERT', { conflictCount, windowMinutes: WINDOW_MINUTES });

    const response = await fetch(alertWebhookUrl.value(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: message }),
    });
    // Sin esto, un aviso no entregado activaría el cooldown y no se reintentaría
    if (!response.ok) throw new Error(`El webhook de alertas respondió ${response.status}`);

    await alertRef.set({
      lastSentAt: FieldValue.serverTimestamp(),
      lastCount: conflictCount,
    });
  }
);
