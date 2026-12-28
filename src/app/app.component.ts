import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { environment } from '../environments/environment';
import { errorLog } from './core/lab/error-log';
import { SessionService } from './core/lab/session.service';
import { NetworkStatusService } from './core/services/network-status.service';
import { OutboxService } from './core/services/outbox.service';
import { PushService } from './core/services/push.service';

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <header>
      <nav aria-label="Principal">
        @for (link of links; track link.path) {
          <a [routerLink]="link.path" routerLinkActive="active" ariaCurrentWhenActive="page" [routerLinkActiveOptions]="{ exact: true }">{{ link.label }}</a>
        }
      </nav>
      <p class="status" role="status">
        {{ project }} · {{ network() }} · {{ pending() }} en cola
      </p>
    </header>
    <main>
      @if (push.lastPush(); as last) {
        <p class="notice" role="alert" data-test="push">
          <strong>{{ last.title }}</strong>: {{ last.body }}
          <button type="button" class="action secondary" (click)="push.lastPush.set(null)">Cerrar</button>
        </p>
      }
      @if (session.ready()) {
        <router-outlet />
      } @else {
        <p>Cargando la sesión…</p>
      }
      @if (errors().length) {
        <details>
          <summary>Errores registrados ({{ errors().length }})</summary>
          <pre data-test="errors">{{ errors().join('\\n') }}</pre>
        </details>
      }
    </main>
  `,
  styles: `
    header { background: #1e3a8a; color: #fff; padding: calc(.5rem + env(safe-area-inset-top)) 1rem .5rem; }
    nav { display: flex; flex-wrap: wrap; gap: .25rem; }
    nav a { color: #fff; padding: .6rem .75rem; border-radius: .4rem; text-decoration: none; }
    nav a.active { background: #fff; color: #1e3a8a; }
    .status { margin: .25rem .75rem; font-size: .8rem; }
    details { margin-top: 2rem; }
  `,
})
export class AppComponent {
  protected readonly session = inject(SessionService);
  protected readonly push = inject(PushService);
  protected readonly pending = inject(OutboxService).pendingCount;
  protected readonly errors = errorLog.asReadonly();
  protected readonly project = environment.emulators ? 'Emuladores' : environment.firebase.projectId;
  private readonly status = inject(NetworkStatusService).status;
  protected readonly network = computed(() => ({ online: 'Con red', unstable: 'Red inestable', offline: 'Sin red' })[this.status()]);
  protected readonly links = [
    { path: '/', label: 'Inicio' },
    { path: '/orders', label: 'Pedidos' },
    { path: '/shifts', label: 'Turnos' },
    { path: '/alarms', label: 'Alarmas' },
    { path: '/audit', label: 'Auditoría' },
  ];
}
