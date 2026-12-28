import { Component, inject } from '@angular/core';
import { SessionService } from '../core/lab/session.service';
import { AlertStatusBannerComponent } from '../features/sync/alert-status-banner.component';
import { ConflictManagerComponent } from '../features/sync/conflict-manager.component';

@Component({
  selector: 'app-audit',
  imports: [AlertStatusBannerComponent, ConflictManagerComponent],
  template: `
    <h1>Auditoría de conflictos</h1>
    <p class="muted">Solo la cuenta de supervisor puede leerla.</p>
    @if (session.user()) {
      <app-alert-status-banner />
      <app-conflict-manager />
    } @else {
      <p>Inicia sesión primero.</p>
    }
  `,
})
export class AuditComponent {
  protected readonly session = inject(SessionService);
}
