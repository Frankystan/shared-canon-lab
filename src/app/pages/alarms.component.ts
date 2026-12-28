import { Component, effect, inject, signal } from '@angular/core';
import { Functions, httpsCallable } from '@angular/fire/functions';
import { form, FormField, required } from '@angular/forms/signals';
import { formatUtcInstant, getSystemTimeZone, UtcInstantSchema } from 'shared-canon';
import { SessionService } from '../core/lab/session.service';
import { readPushHistory } from '../core/lab/push-history';
import { PushService, ReceivedPush } from '../core/services/push.service';

@Component({
  selector: 'app-alarms',
  imports: [FormField],
  template: `
    <h1>Alarmas y avisos</h1>
    @if (!session.user()) {
      <p>Inicia sesión primero.</p>
    } @else {
      <h2>1 · Activar en este dispositivo</h2>
      <div class="row">
        <button type="button" class="action" (click)="enable()" [disabled]="busy()">Activar avisos</button>
        <button type="button" class="action secondary" (click)="disable()" [disabled]="busy() || !token()">Desactivar</button>
      </div>
      <p class="muted" data-test="token">{{ token() ? 'Dispositivo registrado (…' + token()!.slice(-8) + ')' : 'Sin registrar' }}</p>

      <h2>2 · Avisos de prueba</h2>
      <div class="row">
        <button type="button" class="action" (click)="test(0, 1)" [disabled]="busy()">Enviar ahora</button>
        <button type="button" class="action secondary" (click)="test(15, 1)" [disabled]="busy()">Enviar en 15 s</button>
        <button type="button" class="action secondary" (click)="test(15, 10)" [disabled]="busy()">Diez seguidos en 15 s</button>
      </div>
      <p class="muted">Los de 15 segundos dan tiempo a cerrar la aplicación o bloquear el móvil.</p>

      <h2>3 · Alarma diaria</h2>
      <form (submit)="create($event)">
        <label>Hora <input type="time" [formField]="alarm.localTime" /></label>
        <label>Zona <input [formField]="alarm.timeZone" autocapitalize="off" autocorrect="off" /></label>
        <label>Texto <input [formField]="alarm.label" /></label>
        <button class="action" [disabled]="busy() || alarm().invalid()">Crear</button>
        <button type="button" class="action secondary" (click)="stop()" [disabled]="busy()">Parar todas</button>
      </form>
      @if (message()) { <p class="notice" role="status" data-test="message">{{ message() }}</p> }

      <h2>Historial en este dispositivo ({{ history().length }})</h2>
      <button type="button" class="action secondary" (click)="loadHistory()">Actualizar</button>
      <ul class="list" data-test="history">
        @for (item of history(); track item.id) { <li>{{ time(item.receivedAtUtc) }} · {{ item.title }}: {{ item.body }}</li> }
      </ul>
    }
  `,
})
export class AlarmsComponent {
  protected readonly session = inject(SessionService);
  private readonly push = inject(PushService);
  private readonly functions = inject(Functions);
  protected readonly token = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly message = signal('');
  protected readonly history = signal<ReceivedPush[]>([]);
  private readonly model = signal({ localTime: '08:00', timeZone: getSystemTimeZone() as string, label: 'Alarma de prueba' });
  protected readonly alarm = form(this.model, (path) => {
    required(path.localTime);
    required(path.timeZone);
    required(path.label);
  });

  constructor() {
    effect(() => {
      this.push.lastPush();
      void this.loadHistory();
    });
    if (this.session.user()) void this.run(async () => this.token.set(await this.push.refreshToken()));
  }

  protected time = (value: string) => formatUtcInstant(UtcInstantSchema.parse(value), 'es-ES', getSystemTimeZone(), { dateStyle: 'short', timeStyle: 'medium' });

  protected enable = () =>
    this.run(async () => {
      this.token.set(await this.push.enable());
      if (!('Notification' in window)) return 'Aquí no hay avisos. En el iPhone: Compartir → Añadir a pantalla de inicio, y abre la aplicación desde el icono.';
      return this.token() ? 'Avisos activados.' : 'El permiso no está concedido.';
    });

  protected disable = () =>
    this.run(async () => {
      await this.push.disable(this.token()!);
      this.token.set(null);
      return 'Avisos desactivados.';
    });

  protected test = (delaySeconds: number, times: number) =>
    this.run(async () => {
      if (delaySeconds) this.message.set(`Cierra la aplicación: el aviso sale en ${delaySeconds} s.`);
      const { data } = await httpsCallable<unknown, { results: { sent: number; failed: number }[] }>(this.functions, 'labSendTestPush')({ delaySeconds, times });
      const total = (key: 'sent' | 'failed') => data.results.reduce((sum, item) => sum + item[key], 0);
      return `Aceptados por FCM: ${total('sent')}. Rechazados: ${total('failed')}.`;
    });

  protected create = (event: Event) => {
    event.preventDefault();
    return this.run(async () => {
      const { data } = await httpsCallable<unknown, { nextExecutionAt: string }>(this.functions, 'labCreateAlarm')(this.model());
      return `Próxima alarma: ${this.time(data.nextExecutionAt)} (hora de este dispositivo).`;
    });
  };

  protected stop = () =>
    this.run(async () => {
      await httpsCallable(this.functions, 'labStopAlarms')();
      return 'Alarmas paradas.';
    });

  protected async loadHistory(): Promise<void> {
    this.history.set(await readPushHistory());
  }

  private async run(action: () => Promise<string | void>): Promise<void> {
    this.busy.set(true);
    try {
      const result = await action();
      if (result) this.message.set(result);
    } catch (cause) {
      console.error('Avisos', cause);
      this.message.set(`Error: ${cause instanceof Error ? cause.message : String(cause)}`);
    } finally {
      this.busy.set(false);
    }
  }
}
