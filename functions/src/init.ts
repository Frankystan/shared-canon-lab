import { initializeApp } from 'firebase-admin/app';
import { setGlobalOptions } from 'firebase-functions/v2';

initializeApp();
// Laboratorio: tope de instancias para que un bucle o un abuso no dispare el gasto
setGlobalOptions({ maxInstances: 2, region: 'europe-west1' });
