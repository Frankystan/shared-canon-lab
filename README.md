# shared-canon-lab

Banco de pruebas de `shared-canon`: fechas, turnos sin conexión, alarmas y avisos push con Angular 22 y Firebase. Solo contiene datos ficticios.

## En local, con emuladores

Requiere Node.js 24 y Java 27.

```powershell
npm install
npm --prefix functions install
npm run emuladores          # terminal 1
npm run sembrar:emulador    # terminal 2, la primera vez
npm start                   # terminal 2 → http://localhost:4200
```

Usuarios: `empleado@lab.example` y `supervisor@lab.example`. Contraseña en los emuladores: `Laboratorio-1`.

## Pruebas

| Orden | Qué comprueba |
| --- | --- |
| `npm test` | El paquete `shared-canon` |
| `npm run test:functions` | Funciones contra el emulador de Firestore |
| `npm run test:navegador` | La aplicación compilada, en Chrome |

`npm run test:navegador` necesita `npx playwright install chromium`, o la variable `CHROME` con la ruta de un Chrome instalado.

## En un proyecto real

Los scripts solo aceptan proyectos cuyo ID empiece por `shared-canon-lab-`.

| Orden | Para qué |
| --- | --- |
| `node scripts/configurar.mjs --project <id> --vapid <clave>` | Escribe `public/lab-config.json`, que no se versiona |
| `node scripts/configurar.mjs --emulador` | Vuelve a los emuladores |
| `node scripts/sembrar.mjs --project <id>` | Crea usuarios y datos, y muestra la contraseña |
| `node scripts/probar-indices.mjs --project <id>` | Lanza las 18 consultas con índice compuesto |
| `node scripts/comparar-exportacion.mjs --project <id>` | Compara la base de datos con su copia en el emulador |
| `node scripts/cambiar-datos.mjs --project <id>` | Cambia, borra y crea un documento, para probar una importación |
| `node scripts/ver-dispositivos.mjs --project <id>` | Lista los dispositivos registrados para avisos, sin enviar nada |

El código procede del documento canónico de `shared-canon`. `src/app/core/lab`, `src/app/pages` y `functions/src/lab.ts` son propios del laboratorio.
