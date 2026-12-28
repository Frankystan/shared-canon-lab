// Compara la base de datos real con la copia importada en el emulador (127.0.0.1:8080, o la variable COPIA).
// Uso: node scripts/comparar-exportacion.mjs --project shared-canon-lab-<sufijo>
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { opciones, salir } from './comun.mjs';

// Las escriben las funciones programadas mientras se exporta
const EXCLUDED = new Set(['systemAlerts', 'mail', 'processedMutations']);
const { project, emulador, volcar } = opciones({ volcar: { type: 'boolean', default: false } });

const plain = (value) => {
  if (value instanceof Timestamp) return `Timestamp(${value.seconds}.${String(value.nanoseconds).padStart(9, '0')})`;
  if (Array.isArray(value)) return value.map(plain);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map((key) => [key, plain(value[key])]));
  return value;
};

async function dump() {
  initializeApp({ projectId: project, ...(emulador ? {} : { credential: applicationDefault() }) });
  const result = {};
  const visit = async (collections) => {
    for (const collection of collections) {
      if (EXCLUDED.has(collection.id)) continue;
      for (const doc of (await collection.get()).docs) {
        result[doc.ref.path] = JSON.stringify(plain(doc.data()));
        await visit(await doc.ref.listCollections());
      }
    }
  };
  await visit(await getFirestore().listCollections());
  return result;
}

if (volcar) {
  process.stdout.write(JSON.stringify(await dump()));
} else {
  const child = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--emulador', '--volcar', '--project', project], {
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    env: { ...process.env, FIRESTORE_EMULATOR_HOST: process.env.COPIA ?? '127.0.0.1:8080' },
  });
  if (child.status !== 0) salir(`No se pudo leer el emulador:\n${child.stderr}`);
  const copy = JSON.parse(child.stdout);
  const real = await dump();
  const paths = [...new Set([...Object.keys(real), ...Object.keys(copy)])].sort();
  const different = paths.filter((path) => real[path] !== copy[path]);
  for (const path of different.slice(0, 20)) console.log(`✖ ${path}\n    real:  ${real[path] ?? 'no existe'}\n    copia: ${copy[path] ?? 'no existe'}`);
  if (!paths.length) salir('No hay documentos que comparar.');
  console.log(`\n${paths.length - different.length} de ${paths.length} documentos idénticos.`);
  process.exitCode = different.length ? 1 : 0;
}
