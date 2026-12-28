// Cambia, borra y crea un documento de prueba, para comprobar después qué hace una importación.
// Uso: node scripts/cambiar-datos.mjs --project shared-canon-lab-<sufijo>
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { opciones, salir } from './comun.mjs';

const { project, emulador } = opciones();
initializeApp({ projectId: project, ...(emulador ? {} : { credential: applicationDefault() }) });
const db = getFirestore();
const [changed, removed, added] = ['testigos/tipos', 'conflictAudits/semilla-0', 'testigos/nuevo'].map((path) => db.doc(path));
if (!(await changed.get()).exists || !(await removed.get()).exists) salir('Faltan los datos de la siembra: no se ha cambiado nada.');

const batch = db.batch();
batch.update(changed, { cambiado: true });
batch.delete(removed);
batch.set(added, { creado: 'después de exportar' });
await batch.commit();
console.log(`✔ Cambiado ${changed.path} · borrado ${removed.path} · creado ${added.path}`);
