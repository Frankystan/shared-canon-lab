// Crea usuarios y datos ficticios. Se puede repetir: usa siempre los mismos ID.
// Uso: node scripts/sembrar.mjs --project shared-canon-lab-<sufijo>
import { randomBytes } from 'node:crypto';
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { opciones } from './comun.mjs';

const { project, emulador } = opciones();
initializeApp({ projectId: project, ...(emulador ? {} : { credential: applicationDefault() }) });
const db = getFirestore();

const password = emulador ? 'Laboratorio-1' : `Lab-${randomBytes(9).toString('base64url')}`;
const users = [
  { uid: 'lab-empleado', email: 'empleado@lab.example', claims: {} },
  { uid: 'lab-supervisor', email: 'supervisor@lab.example', claims: { role: 'supervisor' } },
];
for (const { uid, email, claims } of users) {
  await getAuth().updateUser(uid, { email, password }).catch(async (error) => {
    if (error.code !== 'auth/user-not-found') throw error;
    await getAuth().createUser({ uid, email, password });
  });
  await getAuth().setCustomUserClaims(uid, claims);
}

const START = Date.UTC(2026, 11, 22);
const batch = db.batch();
const CREATED = Timestamp.fromMillis(START);
for (let i = 0; i < 60; i += 1) {
  // Empates de 7 en 7 en las fechas, para comprobar el desempate por ID
  const at = Timestamp.fromMillis(START - Math.floor(i / 7) * 10_800_000);
  batch.set(db.doc(`orders/ord-${String(i).padStart(3, '0')}`), {
    userId: 'lab-empleado',
    title: `Pedido ${i}`,
    dueDate: at.toDate().toISOString().slice(0, 10),
    createdAt: at,
    updatedAt: Timestamp.fromMillis(at.toMillis() + 60_000),
    deletedAt: i % 4 === 0 ? Timestamp.fromMillis(at.toMillis() + 120_000) : null,
  });
}
for (let i = 0; i < 12; i += 1) {
  const date = `2027-01-${String(i + 1).padStart(2, '0')}`;
  batch.set(db.doc(`workShifts/semilla-${i}`), {
    employeeId: 'lab-empleado', localDate: date, startLocalTime: '09:00', endLocalTime: '17:00', timeZone: 'Europe/Madrid',
    startUtc: Timestamp.fromDate(new Date(`${date}T08:00:00Z`)), endUtc: Timestamp.fromDate(new Date(`${date}T16:00:00Z`)),
    version: 1, createdAt: CREATED, updatedAt: CREATED,
  });
  // Inactivas: no deben sonar
  batch.set(db.doc(`recurringAlarms/semilla-${i}`), {
    userId: 'lab-empleado', label: `Semilla ${i}`, localTime: '08:00', timeZone: 'Europe/Madrid', daysOfWeek: [1], disambiguation: 'compatible',
    active: false, nextExecutionAt: Timestamp.fromDate(new Date(Date.UTC(2030, 0, 7 * (i + 1), 7))), createdAt: CREATED, updatedAt: CREATED,
  });
}
for (let i = 0; i < 9; i += 1) {
  batch.set(db.doc(`conflictAudits/semilla-${i}`), {
    userId: 'lab-empleado', entityType: 'workShift', entityId: `semilla-${i}`, serverVersion: 2,
    strategy: ['keep_server', 'force_client', 'manual_merge'][i % 3], resolvedAt: Timestamp.fromMillis(Date.now() - i * 3_600_000),
  });
}
// Testigo de la exportación: todos los tipos que el documento guarda
batch.set(db.doc('testigos/tipos'), {
  microsegundos: new Timestamp(1_797_960_600, 123_456_000),
  fechaLocal: '2026-12-22', horaLocal: '02:30', zona: 'America/Santiago', nulo: null, texto: 'Año · señal ñ', decimal: 0.1, entero: 42,
  anidado: { lista: [new Timestamp(1, 1_000), 'x', { profundo: true }] },
});
await batch.commit();

console.log(`✔ Datos ficticios en ${project}.`);
console.log(`  Usuarios: ${users.map((user) => user.email).join(' · ')}`);
console.log(`  Contraseña de ambos (cambia en cada siembra): ${password}`);
