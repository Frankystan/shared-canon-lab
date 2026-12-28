// Funciones propias del laboratorio: no forman parte del documento canónico.
import { setTimeout as wait } from 'node:timers/promises';
import { onCall } from 'firebase-functions/v2/https';
import { FieldValue, Timestamp, getFirestore } from 'firebase-admin/firestore';
import { z } from 'zod';
import {
  CanonicalTimeZoneIdSchema,
  computeNextAlarmUtc,
  LocalMinuteSchema,
  RecurringAlarmSchema,
  toUtcInstant,
} from '#shared-canon';
import { parseInput, requireUid } from './core/mutations';
import { sendAlarmPush } from './notifications/send-alarm-push';

const OPTIONS = { region: 'europe-west1', cors: true };

const LabAlarmSchema = z.object({
  localTime: LocalMinuteSchema,
  timeZone: CanonicalTimeZoneIdSchema,
  label: z.string().trim().min(1).max(80),
});

/** Alarma diaria; la dispara processRecurringAlarms. */
export const labCreateAlarm = onCall(OPTIONS, async (request) => {
  const userId = requireUid(request);
  const { label, ...input } = parseInput(LabAlarmSchema, request.data);
  const alarm = { ...input, daysOfWeek: [0, 1, 2, 3, 4, 5, 6], disambiguation: 'compatible' as const };
  const next = computeNextAlarmUtc(RecurringAlarmSchema.parse(alarm), toUtcInstant(new Date()));
  const ref = await getFirestore().collection('recurringAlarms').add({
    ...alarm,
    label,
    userId,
    active: true,
    nextExecutionAt: Timestamp.fromDate(new Date(next)),
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  return { id: ref.id, nextExecutionAt: next };
});

/** Desactiva las alarmas del usuario para que no sigan sonando al terminar. */
export const labStopAlarms = onCall(OPTIONS, async (request) => {
  const userId = requireUid(request);
  const alarms = await getFirestore().collection('recurringAlarms').where('userId', '==', userId).get();
  await Promise.all(alarms.docs.map((doc) => doc.ref.update({ active: false })));
  return { stopped: alarms.size };
});

const LabPushSchema = z.object({
  delaySeconds: z.number().int().min(0).max(30),
  times: z.number().int().min(1).max(10),
});

/** Envía avisos de prueba al propio usuario, con margen para cerrar la aplicación. */
export const labSendTestPush = onCall({ ...OPTIONS, timeoutSeconds: 120 }, async (request) => {
  const userId = requireUid(request);
  const { delaySeconds, times } = parseInput(LabPushSchema, request.data);
  await wait(delaySeconds * 1_000);

  const results = [];
  for (let i = 1; i <= times; i += 1) {
    results.push(await sendAlarmPush(userId, { alarmId: `prueba-${Date.now()}`, label: `Aviso de prueba ${i} de ${times}` }));
    if (i < times) await wait(3_000);
  }
  return { results };
});
