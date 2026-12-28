import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';

/** Solo acepta el laboratorio: ningún script puede tocar otro proyecto. */
export function opciones(extra = {}) {
  const { values } = parseArgs({
    options: { project: { type: 'string' }, emulador: { type: 'boolean', default: false }, ...extra },
  });
  if (values.emulador) {
    process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';
    process.env.FIREBASE_AUTH_EMULATOR_HOST ??= '127.0.0.1:9099';
    return { ...values, project: values.project ?? 'demo-lab' };
  }
  if (process.env.FIRESTORE_EMULATOR_HOST) salir('FIRESTORE_EMULATOR_HOST está definida: quítala o usa --emulador.');
  if (!/^shared-canon-lab-[a-z0-9-]+$/.test(values.project ?? '')) {
    salir('Indica --project shared-canon-lab-<sufijo>, o --emulador. No se admite ningún otro proyecto.');
  }
  return values;
}

export function salir(mensaje) {
  console.error(`✖ ${mensaje}`);
  process.exit(1);
}

/** Ejecuta firebase-tools del proyecto con el mismo Node, sin depender de la shell. */
export function firebase(args) {
  const cli = new URL('../node_modules/firebase-tools/lib/bin/firebase.js', import.meta.url);
  const result = spawnSync(process.execPath, [cli.pathname.replace(/^\/([A-Za-z]:)/, '$1'), ...args], {
    encoding: 'utf8',
    stdio: ['inherit', 'pipe', 'inherit'],
  });
  if (result.status !== 0) salir(`firebase ${args[0]} ha fallado.\n${result.stdout}`);
  return result.stdout;
}
