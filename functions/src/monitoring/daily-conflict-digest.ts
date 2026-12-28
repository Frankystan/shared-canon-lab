// functions/src/monitoring/daily-conflict-digest.ts
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { Timestamp, getFirestore } from 'firebase-admin/firestore';

export const dailyConflictDigest = onSchedule(
  { schedule: '0 8 * * *', timeZone: 'Europe/Madrid', region: 'europe-west1' },
  async () => {
    const db = getFirestore();
    const since = Timestamp.fromDate(new Date(Date.now() - 24 * 60 * 60_000));

    const snap = await db
      .collection('conflictAudits')
      .where('resolvedAt', '>=', since)
      .get();

    const total = snap.size;
    const byStrategy = snap.docs.reduce<Record<string, number>>((acc, d) => {
      const s = d.data()['strategy'] ?? 'unknown';
      acc[s] = (acc[s] ?? 0) + 1;
      return acc;
    }, {});

    await db.collection('mail').add({
      to: ['supervisores@tuempresa.com'],
      message: {
        subject: `Resumen diario de conflictos: ${total} resueltos`,
        html: `
          <h3>Conflictos en las últimas 24h: ${total}</h3>
          <ul>
            <li>Mantener servidor: ${byStrategy['keep_server'] ?? 0}</li>
            <li>Forzar cliente: ${byStrategy['force_client'] ?? 0}</li>
            <li>Fusión manual: ${byStrategy['manual_merge'] ?? 0}</li>
          </ul>
        `,
      },
    });
  }
);
