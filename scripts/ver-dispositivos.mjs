// Muestra los dispositivos registrados para avisos. Solo lee: no envía avisos ni borra nada.
// Uso: node scripts/ver-dispositivos.mjs --project shared-canon-lab-<sufijo>
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { opciones } from './comun.mjs';

const { project, emulador } = opciones();
initializeApp({ projectId: project, ...(emulador ? {} : { credential: applicationDefault() }) });

const device = (agent) =>
  /iPhone|iPad/.test(agent) ? 'iPhone' : /Edg\//.test(agent) ? 'Edge' : /Firefox\//.test(agent) ? 'Firefox' : /Chrome\//.test(agent) ? 'Chrome' : 'Otro';
const time = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', timeStyle: 'medium' });

for (const uid of ['lab-empleado', 'lab-supervisor']) {
  const { docs } = await getFirestore().collection(`users/${uid}/fcmTokens`).orderBy('refreshedAt').get();
  console.log(`\n${uid}: ${docs.length} registros`);
  for (const doc of docs) {
    // El segundo argumento pide a FCM que valide el envío sin entregarlo
    const state = emulador ? 'sin validar' : await getMessaging().send({ token: doc.id, data: { prueba: '1' } }, true).then(() => 'válido', (error) => error.code);
    console.log(`  …${doc.id.slice(-8)} · ${device(doc.get('userAgent') ?? '')} · creado ${time.format(doc.createTime.toDate())} · visto ${time.format(doc.get('refreshedAt').toDate())} · ${state}`);
  }
}
