// Escribe public/lab-config.json con la configuración web del proyecto real.
// Uso: node scripts/configurar.mjs --project shared-canon-lab-<sufijo> [--vapid <clave pública>]
import fs from 'node:fs';
import { firebase, opciones, salir } from './comun.mjs';

const { project, vapid, emulador } = opciones({ vapid: { type: 'string' } });
const file = new URL('../public/lab-config.json', import.meta.url);
if (emulador) {
  fs.rmSync(file, { force: true });
  console.log('✔ Vuelve a los emuladores.');
} else {
  const output = firebase(['apps:sdkconfig', 'WEB', '--project', project, '--json']);
  const config = JSON.parse(output.slice(output.indexOf('{'))).result?.sdkConfig;
  if (config?.projectId !== project) salir('Firebase no ha devuelto la configuración de este proyecto.');
  const previous = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const vapidKey = vapid ?? previous.vapidKey ?? '';
  if (vapidKey && !/^[\w-]{80,100}$/.test(vapidKey)) salir('La clave VAPID pública no tiene el formato esperado.');
  fs.writeFileSync(file, `${JSON.stringify({ ...config, vapidKey }, null, 2)}\n`);
  console.log(`✔ public/lab-config.json → ${project}${vapidKey ? '' : ' (falta la clave VAPID: --vapid)'}`);
}
