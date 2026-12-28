// functions/src/alarms/process-recurring-alarms.ts
import { onSchedule } from 'firebase-functions/v2/scheduler';
import * as logger from 'firebase-functions/logger';
import { FieldValue, Timestamp, getFirestore } from 'firebase-admin/firestore';
import { computeNextAlarmUtc, RecurringAlarmSchema, toUtcInstant } from '#shared-canon';
import { sendAlarmPush } from '../notifications/send-alarm-push';

export const processRecurringAlarms = onSchedule(
  {
    schedule: 'every 1 minutes',
    timeZone: 'UTC',
    region: 'europe-west1',
    memory: '256MiB',
  },
  async () => {
    const db = getFirestore();
    const now = new Date();
    const nowTs = Timestamp.fromDate(now);

    const dueSnap = await db
      .collection('recurringAlarms')
      .where('active', '==', true)
      .where('nextExecutionAt', '<=', nowTs)
      .limit(200)
      .get();

    if (dueSnap.empty) return;

    for (const doc of dueSnap.docs) {
      try {
        const shouldDispatch = await db.runTransaction(async (tx) => {
          const fresh = await tx.get(doc.ref);
          const data = fresh.data();
          if (!fresh.exists || !data?.['active']) return false;

          const currentNext = (data['nextExecutionAt'] as Timestamp).toDate();
          // Evita doble disparo si otra ejecución ya reprogramó esta alarma
          if (currentNext.getTime() > now.getTime()) return false;

          const nextIso = computeNextAlarmUtc(
            RecurringAlarmSchema.parse({
              localTime: data['localTime'],
              timeZone: data['timeZone'],
              daysOfWeek: data['daysOfWeek'],
              disambiguation: data['disambiguation'] ?? 'compatible',
            }),
            toUtcInstant(now)
          );

          tx.update(doc.ref, {
            lastExecutedAt: FieldValue.serverTimestamp(),
            nextExecutionAt: Timestamp.fromDate(new Date(nextIso)),
            updatedAt: FieldValue.serverTimestamp(),
          });
          return true;
        });

        if (shouldDispatch) {
          logger.info('Alarma disparada', {
            alarmId: doc.id,
            userId: doc.data()['userId'],
          });
          // Si el envío falla no se repite: la alarma ya está reprogramada
          await sendAlarmPush(doc.data()['userId'], {
            alarmId: doc.id,
            label: doc.data()['label'] ?? doc.data()['localTime'],
          });
        }
      } catch (err) {
        logger.error('Error procesando alarma', { alarmId: doc.id, err });
      }
    }
  }
);
