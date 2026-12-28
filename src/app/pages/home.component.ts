import { Component, computed, inject, signal } from '@angular/core';
import { form, FormField, required } from '@angular/forms/signals';
import { getSystemTimeZone } from 'shared-canon';
import { SessionService } from '../core/lab/session.service';

@Component({
  selector: 'app-home',
  imports: [FormField],
  template: `
    <h1>Laboratorio de shared-canon</h1>
    @if (session.user(); as user) {
      <p>Sesión: <strong data-test="user">{{ user.email }}</strong></p>
      <button type="button" class="action secondary" [disabled]="busy()" (click)="logout()">{{ busy() ? 'Cerrando…' : 'Cerrar sesión' }}</button>
    } @else {
      <form (submit)="login($event)">
        <label>Correo <input type="email" autocomplete="username" [formField]="credentials.email" /></label>
        <label>Contraseña <input type="password" autocomplete="current-password" [formField]="credentials.password" /></label>
        <button class="action" [disabled]="busy() || credentials().invalid()">Entrar</button>
      </form>
      @if (error()) { <p class="notice error" role="alert">{{ error() }}</p> }
    }
    <h2>Este dispositivo</h2>
    <ul class="list" data-test="device">
      @for (row of device(); track row.name) { <li><strong>{{ row.name }}:</strong> {{ row.value }}</li> }
    </ul>
  `,
})
export class HomeComponent {
  protected readonly session = inject(SessionService);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  private readonly model = signal({ email: '', password: '' });
  protected readonly credentials = form(this.model, (path) => {
    required(path.email);
    required(path.password);
  });

  protected readonly device = computed(() => [
    { name: 'Zona horaria', value: getSystemTimeZone() },
    { name: 'Instalada', value: matchMedia('(display-mode: standalone)').matches ? 'Sí' : 'No' },
    { name: 'Avisos', value: 'Notification' in window ? Notification.permission : 'no disponibles aquí' },
    { name: 'Navegador', value: navigator.userAgent },
  ]);

  protected async logout(): Promise<void> {
    this.busy.set(true);
    try {
      await this.session.logout();
    } finally {
      this.busy.set(false);
    }
  }

  protected async login(event: Event): Promise<void> {
    event.preventDefault();
    this.busy.set(true);
    this.error.set('');
    try {
      await this.session.login(this.model().email, this.model().password);
      this.model.set({ email: '', password: '' });
    } catch (cause) {
      this.error.set(`No se pudo entrar: ${(cause as { code?: string }).code ?? 'error desconocido'}`);
    } finally {
      this.busy.set(false);
    }
  }
}
