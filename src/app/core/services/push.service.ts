// frontend/src/app/core/services/push.service.ts
import { Injectable, Injector, inject, signal } from '@angular/core';
import { Functions, httpsCallable } from '@angular/fire/functions';
import { Messaging, deleteToken, getToken } from '@angular/fire/messaging';
import { environment } from '../../../environments/environment';

export interface ReceivedPush {
  id: string;
  title: string;
  body: string;
  route: string;
  receivedAtUtc: string;
}

// Propio, para convivir con el Service Worker de Angular
const PUSH_SCOPE = '/firebase-cloud-messaging-push-scope';

@Injectable({ providedIn: 'root' })
export class PushService {
  private readonly injector = inject(Injector);
  private readonly functions = inject(Functions);

  /** Último aviso recibido con la aplicación abierta. */
  readonly lastPush = signal<ReceivedPush | null>(null);

  constructor() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.addEventListener('message', (event: MessageEvent) => {
      if (event.data?.type === 'push-received') this.lastPush.set(event.data.push);
    });
  }

  /** Se pide al usarla: donde no hay push (Safari en iOS sin instalar), crearla lanza un error. */
  private messaging(): Messaging {
    return this.injector.get(Messaging);
  }

  /** En iOS debe llamarse desde un clic y con la aplicación instalada. */
  async enable(): Promise<string | null> {
    if (!('Notification' in window)) return null; // iOS sin instalar
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') return null;
    return this.refreshToken();
  }

  /** Llamar también al arrancar si el permiso ya está concedido: el token puede cambiar. */
  async refreshToken(): Promise<string | null> {
    if (!('Notification' in window) || Notification.permission !== 'granted') return null;
    const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js', { scope: PUSH_SCOPE });
    const token = await this.readToken(registration);
    await httpsCallable(this.functions, 'registerPushToken')({ token });
    return token;
  }

  /** 15 segundos: la función puede estar parada y tarda en arrancar. */
  async disable(token: string): Promise<void> {
    await httpsCallable(this.functions, 'unregisterPushToken', { timeout: 15_000 })({ token });
    await deleteToken(this.messaging());
  }

  /**
   * Llamar siempre al cerrar sesión, antes de `signOut`: el siguiente usuario del dispositivo
   * no debe recibir estos avisos. Nunca lanza un error, para no impedir la salida.
   */
  async release(): Promise<void> {
    if (!('serviceWorker' in navigator)) return;
    let subscription: PushSubscription | null | undefined;
    try {
      const registration = await navigator.serviceWorker.getRegistration(PUSH_SCOPE);
      subscription = await registration?.pushManager?.getSubscription();
      if (registration && subscription) await this.disable(await this.readToken(registration));
    } catch (error) {
      console.error('Baja de avisos', error);
      // Sin red: se anula la suscripción del navegador. FCM rechazará el token y el siguiente envío lo borrará
      await subscription?.unsubscribe().catch(() => false);
    }
  }

  private readToken(serviceWorkerRegistration: ServiceWorkerRegistration): Promise<string> {
    return getToken(this.messaging(), { vapidKey: environment.firebase.vapidKey, serviceWorkerRegistration });
  }
}
