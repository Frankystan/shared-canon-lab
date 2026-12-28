// Recorre la aplicación compilada contra los emuladores. Uso: npm run test:navegador
// NAVEGADORES=chromium,firefox,webkit (por defecto, chromium) · CHROME=<ruta de un Chrome instalado>
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import * as playwright from 'playwright';

const ROOT = path.resolve('dist/shared-canon-lab/browser');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
http.createServer((request, response) => {
  const wanted = path.join(ROOT, path.normalize(new URL(request.url, 'http://x').pathname));
  // Como Hosting: lo que no existe devuelve index.html. lab-config.json se omite para usar los emuladores
  const file = wanted.startsWith(ROOT) && !wanted.endsWith('lab-config.json') && fs.existsSync(wanted) && fs.statSync(wanted).isFile() ? wanted : path.join(ROOT, 'index.html');
  response.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' }).end(fs.readFileSync(file));
}).listen(4200, '127.0.0.1');
const URL_BASE = 'http://127.0.0.1:4200';

let good = 0, bad = 0;
const check = (name, ok, detail = '') => { ok ? good++ : bad++; console.log(`${ok ? '✔' : '✖'} ${name}${ok ? '' : ` ${JSON.stringify(detail)}`}`); };

async function enter(page, email) {
  await page.goto(URL_BASE);
  await page.getByLabel('Correo').fill(email);
  await page.getByLabel('Contraseña').fill('Laboratorio-1');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.locator('[data-test=user]').waitFor();
}
const go = (page, name) => page.getByRole('navigation').getByRole('link', { name }).click();
const queue = (page) => page.locator('[data-test=queue]');
const shifts = (page) => page.locator('[data-test=shifts] li');

for (const name of (process.env.NAVEGADORES ?? 'chromium').split(',')) {
  execFileSync(process.execPath, ['scripts/sembrar.mjs', '--emulador'], { stdio: 'ignore' });
  // Chromium completo: la versión reducida que Playwright usa por defecto no muestra notificaciones
  const chrome = process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chromium' };
  const browser = await playwright[name].launch(name === 'chromium' ? { ...chrome, args: ['--no-sandbox'] } : {});
  console.log(`\n${name} ${browser.version()}`);
  const day = { chromium: 1, firefox: 8, webkit: 15 }[name];
  const date = (offset) => `2027-03-${String(day + offset).padStart(2, '0')}`;

  // Fechas en la zona más adversa: Santiago, UTC-3
  const context = await browser.newContext({ timezoneId: 'America/Santiago', locale: 'es-ES' });
  const page = await context.newPage();
  page.on('pageerror', (error) => check('sin errores de página', false, error.message));
  await enter(page, 'empleado@lab.example');
  check('zona del dispositivo', (await page.locator('[data-test=device]').innerText()).includes('America/Santiago'));

  await go(page, 'Pedidos');
  await page.getByRole('button', { name: 'Calendario' }).click();
  await page.locator('.mat-calendar-body-cell').filter({ hasText: /^\s*28\s*$/ }).click();
  await page.locator('[data-test=due]').filter({ hasText: /\d{4}-\d{2}-28/ }).waitFor();
  const due = await page.locator('[data-test=due]').innerText();
  const label = `Prueba ${name}`;
  await page.getByLabel('Título').fill(label);
  await page.getByRole('button', { name: 'Guardar' }).click();
  const row = page.locator('[data-test=orders] li').filter({ hasText: label });
  await row.waitFor();
  const long = new Date(`${due}T12:00:00Z`).toLocaleDateString('es-ES', { dateStyle: 'long', timeZone: 'UTC' });
  check('el día elegido no cambia', (await row.innerText()).includes(long), [due, await row.innerText()]);
  await page.getByLabel('Orden').selectOption('dueDate:asc');
  await page.getByRole('button', { name: 'Cargar más' }).click();
  await page.waitForFunction(() => document.querySelectorAll('[data-test=orders] li').length > 20);
  check('paginación', await page.locator('[data-test=orders] li').count() > 20);

  await go(page, 'Turnos');
  await shifts(page).nth(11).waitFor();
  const before = await shifts(page).count();
  await context.setOffline(true);
  for (const offset of [0, 1, 2]) {
    await page.getByLabel('Día').fill(date(offset));
    await page.getByRole('button', { name: 'Añadir' }).click();
    await queue(page).filter({ hasText: `${offset + 1} operaciones` }).waitFor();
  }
  check('sin red quedan en cola', await shifts(page).count() === before);
  await page.close();
  await context.setOffline(false);
  const again = await context.newPage();
  await again.goto(`${URL_BASE}/shifts`);
  await queue(again).filter({ hasText: '0 operaciones' }).waitFor({ timeout: 20_000 });
  await shifts(again).nth(before + 2).waitFor({ timeout: 20_000 });
  check('al volver a abrir se envían, sin duplicados', await shifts(again).count() === before + 3, await shifts(again).count());

  // Conflicto: otro dispositivo cambia el turno mientras este está sin red
  const other = await browser.newContext({ timezoneId: 'Europe/Madrid', locale: 'es-ES' });
  const second = await other.newPage();
  await enter(second, 'empleado@lab.example');
  await go(second, 'Turnos');
  const target = (p) => shifts(p).filter({ hasText: date(0) });
  await target(second).waitFor();
  await context.setOffline(true);
  await target(again).getByRole('button').click();
  await queue(again).filter({ hasText: '1 operaciones' }).waitFor();
  await target(second).getByRole('button').click();
  await target(second).filter({ hasText: 'v2' }).waitFor({ timeout: 20_000 });
  await context.setOffline(false);
  await again.getByRole('button', { name: 'Sobrescribir con mi cambio' }).click({ timeout: 30_000 });
  await again.getByText('Requiere rol de supervisor').waitFor({ timeout: 20_000 });
  check('un empleado no puede imponer su versión', true);
  await again.getByRole('button', { name: 'Mantener servidor' }).click();
  await again.getByRole('heading', { name: /Conflictos de sincronización/ }).waitFor({ state: 'detached', timeout: 20_000 });
  check('conflicto entre dos dispositivos, resuelto', (await target(again).innerText()).includes('v2'));
  await other.close();

  const boss = await browser.newContext({ locale: 'es-ES' });
  const audit = await boss.newPage();
  await enter(audit, 'supervisor@lab.example');
  await go(audit, 'Auditoría');
  await audit.locator('tr[mat-row]').first().waitFor({ timeout: 20_000 });
  const [download] = await Promise.all([audit.waitForEvent('download'), audit.getByRole('button', { name: 'Exportar CSV' }).click()]);
  const csv = fs.readFileSync(await download.path(), 'utf8');
  check('auditoría y CSV', csv.startsWith('\uFEFFID,Usuario') && csv.split('\n').length > 9, csv.slice(0, 80));
  await boss.close();

  await go(again, 'Alarmas');
  await again.getByRole('heading', { name: 'Alarmas y avisos' }).waitFor();
  await again.getByLabel('Hora').fill('08:15');
  await again.getByLabel('Zona').fill('Europe/Madrid');
  await again.getByRole('button', { name: 'Crear' }).click();
  await again.locator('[data-test=message]').filter({ hasText: 'Próxima alarma' }).waitFor({ timeout: 20_000 });
  const text = await again.locator('[data-test=message]').innerText();
  check('la alarma se ve en la hora del dispositivo', / 0?[345]:15:00/.test(text), text);
  await again.getByRole('button', { name: 'Parar todas' }).click();
  await again.locator('[data-test=message]').filter({ hasText: 'Alarmas paradas' }).waitFor({ timeout: 20_000 });

  // iPhone con la web sin instalar: Safari no ofrece Notification ni PushManager
  const safari = await browser.newContext({ locale: 'es-ES' });
  await safari.addInitScript(() => { delete window.Notification; delete window.PushManager; });
  const plain = await safari.newPage();
  plain.on('pageerror', (error) => check('sin instalar: sin errores', false, error.message));
  await enter(plain, 'empleado@lab.example');
  await go(plain, 'Alarmas');
  await plain.getByRole('button', { name: 'Activar avisos' }).click();
  await plain.locator('[data-test=message]').filter({ hasText: 'pantalla de inicio' }).waitFor();
  check('sin instalar en iOS: funciona y explica cómo activarlos', true);
  await safari.close();

  if (name === 'chromium') {
    await push(browser);
    await release(browser);
  }
  await browser.close();
}

/** Simula lo que entrega FCM al Service Worker; el envío real solo se prueba en un proyecto real. */
async function push(browser) {
  const context = await browser.newContext();
  await context.grantPermissions(['notifications'], { origin: URL_BASE });
  const page = await context.newPage();
  const client = await context.newCDPSession(page);
  let registrationId;
  client.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => { registrationId ??= registrations[0]?.registrationId; });
  await client.send('ServiceWorker.enable');
  await page.goto(URL_BASE);
  const SCOPE = '/firebase-cloud-messaging-push-scope';
  await page.evaluate(async (scope) => {
    const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js', { scope });
    while (!registration.active) await new Promise((resolve) => setTimeout(resolve, 50));
  }, SCOPE);
  const deliver = async (data) => {
    await client.send('ServiceWorker.deliverPushMessage', { origin: URL_BASE, registrationId, data });
    await new Promise((resolve) => setTimeout(resolve, 700));
  };
  const shown = () => page.evaluate(async (scope) => (await (await navigator.serviceWorker.getRegistration(scope)).getNotifications()).map((n) => `${n.title}|${n.body}`), SCOPE);
  const message = (id, body, tag) => JSON.stringify({ from: '1', fcmMessageId: id, data: { title: 'Alarma programada', body, tag, route: '/alarms' } });

  await deliver(message('m1', 'visible', 'a1'));
  check('con la aplicación visible: un aviso del sistema', (await shown()).join() === 'Alarma programada|visible', await shown());
  check('y también dentro de la aplicación', (await page.locator('[data-test=push]').innerText()).includes('visible'));

  await page.goto('about:blank');
  await deliver(message('m2', 'cerrada', 'a2'));
  await deliver('esto no es JSON');
  await page.goto(URL_BASE);
  const all = await shown();
  check('cerrada o con un mensaje ilegible: siempre se muestra', all.length === 3 && all.includes('Alarma programada|cerrada') && all.includes('Alarma|'), all);

  await page.evaluate(() => new Promise((resolve) => { const r = indexedDB.deleteDatabase('pwa_notifications_db'); r.onsuccess = r.onblocked = resolve; }));
  await page.evaluate(() => new Promise((resolve) => { const r = indexedDB.open('pwa_notifications_db', 9); r.onsuccess = () => { r.result.close(); resolve(); }; }));
  await deliver(message('m4', 'sin historial', 'a4'));
  check('si falla el historial, el aviso sale igual', (await shown()).includes('Alarma programada|sin historial'), await shown());
  await context.close();
}

/** Cerrar sesión da de baja el dispositivo. Se imitan la suscripción del navegador y los servidores de FCM. */
async function release(browser) {
  const FIRESTORE = 'http://127.0.0.1:8080/v1/projects/demo-lab/databases/(default)/documents/users/lab-empleado/fcmTokens';
  const tokens = async () => {
    const { documents = [] } = await (await fetch(FIRESTORE, { headers: { authorization: 'Bearer owner' } })).json();
    return documents.map((doc) => doc.name.split('/').at(-1));
  };
  for (const [name, online, delay] of [['con red', true, 0], ['con la función parada', true, 7_000], ['sin red', false, 0]]) {
    const token = `simulado_${online}_${delay}_${'x'.repeat(30)}`;
    const context = await browser.newContext();
    await context.grantPermissions(['notifications'], { origin: URL_BASE });
    await context.addInitScript(() => {
      const key = new Uint8Array(65).buffer;
      let active = true;
      window.cancelled = () => !active;
      PushManager.prototype.getSubscription = async () => active
        ? { endpoint: 'https://push.example/1', options: { applicationServerKey: key }, getKey: () => key, unsubscribe: async () => { active = false; return true; } }
        : null;
    });
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    await context.route('https://firebaseinstallations.googleapis.com/**', (route) => route.fulfill({
      headers, json: { fid: 'c'.repeat(22), refreshToken: 'r', authToken: { token: 't', expiresIn: '604800s' } },
    }));
    await context.route('https://fcmregistrations.googleapis.com/**', (route) => route.fulfill({ headers, json: { token } }));
    if (delay) await context.route('**/unregisterPushToken', async (route) => {
      if (route.request().method() === 'POST') await new Promise((resolve) => setTimeout(resolve, delay));
      await route.continue();
    });
    const page = await context.newPage();
    await enter(page, 'empleado@lab.example');
    await go(page, 'Alarmas');
    await page.getByRole('button', { name: 'Activar avisos' }).click();
    await page.locator('[data-test=token]').filter({ hasText: 'Dispositivo registrado' }).waitFor({ timeout: 20_000 });
    const registered = (await tokens()).includes(token);
    await go(page, 'Inicio');
    await context.setOffline(!online);
    await page.getByRole('button', { name: 'Cerrar sesión' }).click();
    await page.getByLabel('Correo').waitFor({ timeout: 20_000 });
    const left = (await tokens()).includes(token);
    const cancelled = await page.evaluate(() => window.cancelled());
    // Sin red el servidor conserva el token, pero ya no sirve: lo retira el siguiente envío
    check(`cerrar sesión ${name} da de baja el dispositivo`, registered && left === !online && cancelled, { registered, left, cancelled });
    await context.close();
  }
}

console.log(`\n${good} correctas · ${bad} fallos`);
process.exit(bad ? 1 : 0);
