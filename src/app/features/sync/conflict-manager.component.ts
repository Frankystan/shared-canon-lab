// frontend/src/app/features/sync/conflict-manager.component.ts
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatTableModule } from '@angular/material/table';
import { getLocalDateAtInstant, getSystemTimeZone, nowUtcInstant } from 'shared-canon';
import { ConflictAuditRow, exportConflictAuditsToCsv } from '../../core/utils/csv-export.util';
import { ConflictAuditService } from '../../core/services/conflict-audit.service';

@Component({
  selector: 'app-conflict-manager',
  standalone: true,
  imports: [FormsModule, DatePipe, MatButtonModule, MatTableModule],
  template: `
    <section class="manager-header">
      <h2>Gestión y auditoría de conflictos</h2>
      <div class="filters">
        <input type="date" [(ngModel)]="fromDate" />
        <input type="date" [(ngModel)]="toDate" />
        <button mat-stroked-button (click)="search()">Filtrar</button>
        <button mat-flat-button color="primary" (click)="exportCsv()" [disabled]="audits().length === 0">
          Exportar CSV
        </button>
      </div>
    </section>

    <div class="metrics-bars">
      @for (stat of strategyStats(); track stat.label) {
        <div class="bar-row">
          <span>{{ stat.label }} ({{ stat.value }})</span>
          <div class="bar-track">
            <div class="bar-fill" [style.width.%]="stat.pct"></div>
          </div>
        </div>
      }
    </div>

    <table mat-table [dataSource]="audits()">
      <ng-container matColumnDef="entityType">
        <th mat-header-cell *matHeaderCellDef>Entidad</th>
        <td mat-cell *matCellDef="let r">{{ r.entityType }}</td>
      </ng-container>
      <ng-container matColumnDef="strategy">
        <th mat-header-cell *matHeaderCellDef>Estrategia</th>
        <td mat-cell *matCellDef="let r">{{ r.strategy }}</td>
      </ng-container>
      <ng-container matColumnDef="resolvedAtUtc">
        <th mat-header-cell *matHeaderCellDef>Fecha</th>
        <td mat-cell *matCellDef="let r">{{ r.resolvedAtUtc | date:'short' }}</td>
      </ng-container>

      <tr mat-header-row *matHeaderRowDef="columns"></tr>
      <tr mat-row *matRowDef="let row; columns: columns;"></tr>
    </table>
  `,
  styles: [`
    .filters { display: flex; gap: 0.75rem; align-items: center; margin-bottom: 1rem; }
    .bar-track { background: #e0e0e0; height: 8px; border-radius: 4px; overflow: hidden; }
    .bar-fill { background: #3f51b5; height: 100%; transition: width 0.3s ease; }
  `],
})
export class ConflictManagerComponent implements OnInit {
  private readonly auditService = inject(ConflictAuditService);

  private readonly timeZone = getSystemTimeZone();

  // Hoy en la zona del usuario; toISOString() daría el día en UTC
  fromDate = getLocalDateAtInstant(nowUtcInstant(), this.timeZone);
  toDate = this.fromDate;
  readonly columns = ['entityType', 'strategy', 'resolvedAtUtc'];
  readonly audits = signal<ConflictAuditRow[]>([]);

  readonly strategyStats = computed(() => {
    const rows = this.audits();
    const total = rows.length || 1;
    const count = (s: string) => rows.filter((r) => r.strategy === s).length;
    return [
      { label: 'Servidor', value: count('keep_server'), pct: (count('keep_server') / total) * 100 },
      { label: 'Cliente', value: count('force_client'), pct: (count('force_client') / total) * 100 },
      { label: 'Fusión', value: count('manual_merge'), pct: (count('manual_merge') / total) * 100 },
    ];
  });

  ngOnInit(): void {
    void this.search();
  }

  async search(): Promise<void> {
    const rows = await this.auditService.loadByDateRange(this.fromDate, this.toDate, this.timeZone);
    this.audits.set(rows);
  }

  exportCsv(): void {
    exportConflictAuditsToCsv(this.audits());
  }
}
