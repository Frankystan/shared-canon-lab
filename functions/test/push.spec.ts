import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import functionsTest from 'firebase-functions-test';

const send = vi.hoisted(() => vi.fn());
vi.mock('firebase-admin/messaging', () => ({ getMessaging: () => ({ sendEachForMulticast: send }) }));

process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';
if (!getApps().length) initializeApp({ projectId: 'demo-lab-tests' });
const { registerPushToken, unregisterPushToken } = await import('../src/notifications/push-tokens');
const { processRecurringAlarms } = await import('../src/alarms/process-recurring-alarms');

const db = getFirestore();
const env = functionsTest();
const register = env.wrap(registerPushToken);
const unregister = env.wrap(unregisterPushToken);
const as = (uid: string, token: string) =>
  ({ data: { token }, auth: { uid, token: {} }, rawRequest: { get: () => 'navegador de prueba' } }) as never;
const tokens = async (uid: string) => (await db.collection(`users/${uid}/fcmTokens`).get()).docs.map((doc) => doc.id).sort();
const T = (name: string) => `${name}_${'x'.repeat(30)}:APA91b-y`;

const alarm = (data: object) => ({
  userId: 'ana', label: 'Turno', localTime: '02:30', timeZone: 'Europe/Madrid', daysOfWeek: [0, 1, 2, 3, 4, 5, 6], disambiguation: 'compatible',
  active: true, nextExecutionAt: Timestamp.fromMillis(Date.now() - 60_000), ...data,
});

describe('avisos push', () => {
  beforeEach(async () => {
    send.mockReset().mockImplementation(async ({ tokens: sent }: { tokens: string[] }) => ({
      successCount: sent.length, failureCount: 0, responses: sent.map(() => ({ success: true })),
    }));
    for (const path of ['recurringAlarms', 'users/ana/fcmTokens', 'users/luis/fcmTokens']) {
      for (const doc of (await db.collection(path).get()).docs) await doc.ref.delete();
    }
  });

  it('guarda y retira el token solo del usuario de la sesión', async () => {
    await register(as('ana', T('uno')));
    await register(as('luis', T('dos')));
    await unregister(as('ana', T('dos')));
    expect([await tokens('ana'), await tokens('luis')]).toEqual([[T('uno')], [T('dos')]]);
    await unregister(as('luis', T('dos')));
    expect(await tokens('luis')).toEqual([]);
  });

  it('rechaza un token que cambiaría la ruta del documento', async () => {
    for (const bad of [`${'a'.repeat(30)}/otra/doc`, '..', '', 'x'.repeat(1_001)]) {
      await expect(register(as('ana', bad))).rejects.toMatchObject({ code: 'invalid-argument' });
    }
  });

  it('la alarma vencida se envía una vez y queda reprogramada', async () => {
    await register(as('ana', T('uno')));
    await db.doc('recurringAlarms/a').set(alarm({}));
    await db.doc('recurringAlarms/apagada').set(alarm({ active: false }));
    await env.wrap(processRecurringAlarms)({} as never);
    await env.wrap(processRecurringAlarms)({} as never);
    expect(send).toHaveBeenCalledTimes(1);
    const message = send.mock.calls[0]![0];
    expect(message.data).toEqual({ title: 'Alarma programada', body: 'Turno', route: '/alarms', tag: 'a' });
    expect(message).not.toHaveProperty('notification');
  });

  it('un fallo pasajero conserva el token y uno definitivo lo borra', async () => {
    for (const name of ['bueno', 'baja', 'pasajero']) await register(as('ana', T(name)));
    send.mockImplementation(async ({ tokens: sent }: { tokens: string[] }) => ({
      successCount: 1, failureCount: 2,
      responses: sent.map((token) => token.startsWith('bueno') ? { success: true } : {
        success: false,
        error: { code: token.startsWith('baja') ? 'messaging/registration-token-not-registered' : 'messaging/internal-error' },
      }),
    }));
    await db.doc('recurringAlarms/a').set(alarm({}));
    await env.wrap(processRecurringAlarms)({} as never);
    expect(await tokens('ana')).toEqual([T('bueno'), T('pasajero')]);
  });
});
