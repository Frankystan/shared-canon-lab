// frontend/src/app/features/sync/alert-status-banner.component.ts
import { Component, inject } from '@angular/core';
import { AsyncPipe, DatePipe } from '@angular/common';
import { Firestore, doc, docData } from '@angular/fire/firestore';
import { Observable } from 'rxjs';

interface ConflictAlertDoc {
  lastCount: number;
  lastSentAt: { toDate: () => Date };
}

@Component({
  selector: 'app-alert-status-banner',
  standalone: true,
  imports: [AsyncPipe, DatePipe],
  template: `
    @if (alert$ | async; as alert) {
      <div class="alert-card" [class.critical]="alert.lastCount > 50">
        <strong>Último pico de conflictos:</strong> {{ alert.lastCount }} eventos
        <span>({{ alert.lastSentAt.toDate() | date:'short' }})</span>
      </div>
    }
  `,
  styles: [`
    .alert-card { padding: 0.75rem 1rem; border-radius: 6px; background: #fff3cd; border-left: 4px solid #ff9800; }
    .alert-card.critical { background: #fdecea; border-left-color: #d32f2f; }
  `],
})
export class AlertStatusBannerComponent {
  private readonly firestore = inject(Firestore);
  readonly alert$ = docData(doc(this.firestore, 'systemAlerts/conflictVolume')) as Observable<ConflictAlertDoc | undefined>;
}
