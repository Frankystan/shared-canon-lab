// Lanza todas las consultas que necesitan índice compuesto y recorre sus páginas.
// Uso: node scripts/probar-indices.mjs --project shared-canon-lab-<sufijo>
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { FieldPath, getFirestore, Timestamp } from 'firebase-admin/firestore';
import { opciones } from './comun.mjs';

const { project, emulador } = opciones();
initializeApp({ projectId: project, ...(emulador ? {} : { credential: applicationDefault() }) });
const db = getFirestore();
const orders = db.collection('orders').where('userId', '==', 'lab-empleado');
const longAgo = Timestamp.fromMillis(0);
const ID = FieldPath.documentId();

const cases = [];
for (const [name, base] of [['sin eliminados', orders.where('deletedAt', '==', null)], ['con eliminados', orders]]) {
  for (const field of ['createdAt', 'updatedAt', 'dueDate']) {
    for (const direction of ['desc', 'asc']) cases.push([`orders · ${name} · ${field} ${direction}`, base.orderBy(field, direction).orderBy(ID, direction), name === 'con eliminados' ? 60 : 45]);
  }
}
for (const direction of ['desc', 'asc']) {
  cases.push([`orders · rango deletedAt ${direction}`, orders.where('deletedAt', '>=', longAgo).orderBy('deletedAt', direction).orderBy(ID, direction), 15]);
}
cases.push(
  ['recurringAlarms · vencidas', db.collection('recurringAlarms').where('active', '==', false).where('nextExecutionAt', '>', longAgo).orderBy('nextExecutionAt').orderBy(ID), 12],
  ['recurringAlarms · recálculo de zona', db.collection('recurringAlarms').where('timeZone', '==', 'Europe/Madrid').where('nextExecutionAt', '>', longAgo).orderBy('nextExecutionAt').orderBy(ID), 12],
  ['workShifts · solapes', db.collection('workShifts').where('employeeId', '==', 'lab-empleado').where('startUtc', '>', longAgo).orderBy('startUtc').orderBy(ID), 12],
  ['workShifts · recálculo de zona', db.collection('workShifts').where('timeZone', '==', 'Europe/Madrid').where('startUtc', '>', longAgo).orderBy('startUtc').orderBy(ID), 12],
);

let failed = 0;
for (const [name, query, minimum] of cases) {
  try {
    const seen = [];
    let page = await query.limit(7).get();
    while (!page.empty) {
      seen.push(...page.docs.map((doc) => doc.id));
      page = await query.startAfter(page.docs.at(-1)).limit(7).get();
    }
    const repeated = seen.length - new Set(seen).size;
    // «Al menos»: durante las pruebas se añaden pedidos y turnos
    if (repeated || seen.length < minimum) throw new Error(`${seen.length} documentos (mínimo ${minimum}), ${repeated} repetidos`);
    console.log(`✔ ${name} (${seen.length})`);
  } catch (error) {
    failed += 1;
    console.log(`✖ ${name}: ${error.code === 9 ? 'FAILED_PRECONDITION, falta el índice o aún se está creando' : error.message}`);
  }
}
console.log(`\n${cases.length - failed} de ${cases.length} consultas correctas.`);
process.exitCode = failed ? 1 : 0;
