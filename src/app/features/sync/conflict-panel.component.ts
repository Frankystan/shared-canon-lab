// frontend/src/app/features/sync/conflict-panel.component.ts
import { Component, inject } from '@angular/core';
import { JsonPipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { ConflictResolverService } from '../../core/services/conflict-resolver.service';

@Component({
  selector: 'app-conflict-panel',
  standalone: true,
  imports: [JsonPipe, MatButtonModule, MatCardModule],
  template: `
    @if (resolver.hasConflicts()) {
      <section class="conflict-container">
        <h3>Conflictos de sincronización ({{ resolver.conflicts().length }})</h3>

        @if (resolver.error()) {
          <p class="error-banner">{{ resolver.error() }}</p>
        }

        @for (c of resolver.conflicts(); track c.id) {
          <mat-card class="conflict-card">
            <mat-card-header>
              <mat-card-title>{{ c.entityLabel }}</mat-card-title>
              <mat-card-subtitle>Versión en servidor: v{{ c.serverVersion }}</mat-card-subtitle>
            </mat-card-header>

            <mat-card-content class="diff-grid">
              <div>
                <h4>Tu cambio offline</h4>
                <pre>{{ c.localPayload | json }}</pre>
              </div>
              <div>
                <h4>Versión actual en servidor</h4>
                <pre>{{ c.serverSnapshot | json }}</pre>
              </div>
            </mat-card-content>

            <mat-card-actions align="end">
              <button
                mat-button
                [disabled]="resolver.resolvingId() === c.id"
                (click)="resolver.keepServerVersion(c.id)"
              >
                Mantener servidor
              </button>
              <button
                mat-flat-button
                color="primary"
                [disabled]="resolver.resolvingId() === c.id"
                (click)="resolver.forceClientVersion(c.id)"
              >
                Sobrescribir con mi cambio
              </button>
            </mat-card-actions>
          </mat-card>
        }
      </section>
    }
  `,
  styles: [`
    .diff-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
    pre { background: #f5f5f5; padding: 0.75rem; border-radius: 4px; overflow: auto; }
    .error-banner { color: #b71c1c; font-weight: 500; }
  `],
})
export class ConflictPanelComponent {
  protected readonly resolver = inject(ConflictResolverService);
}
