// frontend/src/app/features/sync/dlq-panel.component.ts
import { Component, OnInit, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatListModule } from '@angular/material/list';
import { DeadLetterQueueService } from '../../core/services/dead-letter-queue.service';
import { OutboxService } from '../../core/services/outbox.service';

@Component({
  selector: 'app-dlq-panel',
  standalone: true,
  imports: [DatePipe, MatButtonModule, MatListModule],
  template: `
    @if (dlq.count() > 0) {
      <section class="dlq-panel">
        <h3>Operaciones con error ({{ dlq.count() }})</h3>
        <mat-list>
          @for (item of dlq.items(); track item.mutationId) {
            <mat-list-item>
              <span matListItemTitle>{{ item.functionName }} — {{ item.errorCode }}</span>
              <span matListItemLine>{{ item.errorMessage }} ({{ item.failedAtUtc | date:'short' }})</span>
              <div matListItemMeta>
                <button mat-button color="primary" (click)="retry(item.mutationId)">Reintentar</button>
                <button mat-button color="warn" (click)="dlq.discardItem(item.mutationId)">Descartar</button>
              </div>
            </mat-list-item>
          }
        </mat-list>
      </section>
    }
  `,
})
export class DlqPanelComponent implements OnInit {
  protected readonly dlq = inject(DeadLetterQueueService);
  private readonly outbox = inject(OutboxService);

  ngOnInit(): void {
    void this.dlq.loadAll();
  }

  async retry(mutationId: string): Promise<void> {
    await this.dlq.requeueItem(mutationId);
    await this.outbox.flush();
  }
}
