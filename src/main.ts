import { bootstrapApplication } from '@angular/platform-browser';
import { captureErrors } from './app/core/lab/error-log';
import { environment } from './environments/environment';

captureErrors();

// Hosting responde index.html a lo que no existe: se comprueba el tipo, no solo el estado
const response = await fetch('/lab-config.json', { cache: 'no-store' }).catch(() => null);
if (response?.ok && response.headers.get('content-type')?.includes('json')) {
  Object.assign(environment.firebase, await response.json());
  environment.emulators = false;
}

const [{ AppComponent }, { appConfig }] = await Promise.all([import('./app/app.component'), import('./app/app.config')]);
await bootstrapApplication(AppComponent, appConfig);
