import { Component, effect, inject, signal } from '@angular/core';
import { collection, Firestore, onSnapshot, orderBy, query, where } from '@angular/fire/firestore';
import { form, FormField, required } from '@angular/forms/signals';
import { type WorkShiftDoc, WorkShiftDocSchema } from 'shared-canon/schemas/work-shift.schema';
import { logError } from '../core/lab/error-log';
import { SessionService } from '../core/lab/session.service';
import { OutboxService } from '../core/services/outbox.service';
import { ConflictPanelComponent } from '../features/sync/conflict-panel.component';
import { DlqPanelComponent } from '../features/sync/dlq-panel.component';

@Component({
  selector: 'app-shifts',
  imports: [ConflictPanelComponent, DlqPanelComponent, FormField],
  template: `
    <h1>Turnos · trabajo sin conexión</h1>
    @if (!session.user()) {
      <p>Inicia sesión primero.</p>
    } @else {
      <form (submit)="create($event)">
        <label>Día <input type="date" [formField]="shift.localDate" /></label>
        <label>Entrada <input type="time" [formField]="shift.start" /></label>
        <label>Salida <input type="time" [formField]="shift.end" /></label>
        <label>Zona <input [formField]="shift.timeZone" autocapitalize="off" autocorrect="off" /></label>
        <button class="action" [disabled]="shift().invalid()">Añadir</button>
      </form>
      <p class="notice" role="status" data-test="queue">
        {{ outbox.pendingCount() }} operaciones en cola
        @if (outbox.pendingCount()) { <button type="button" class="action secondary" (click)="outbox.flush()">Enviar ahora</button> }
      </p>
      @if (outbox.authRequired()) { <p class="notice error" role="alert">La sesión ha caducado: vuelve a entrar.</p> }
      <app-conflict-panel />
      <app-dlq-panel />
      <h2>Guardados ({{ shifts().length }}{{ fromCache() ? ', copia local' : '' }})</h2>
      <ul class="list" data-test="shifts">
        @for (item of shifts(); track item.id) {
          <li>
            {{ item.localDate }} · {{ item.startLocalTime }}–{{ item.endLocalTime }} · {{ item.timeZone }} · v{{ item.version }}
            <button type="button" class="action secondary" (click)="extend(item)">Salir 30 min más tarde</button>
          </li>
        } @empty { <li>Sin turnos.</li> }
      </ul>
    }
  `,
})
export class ShiftsComponent {
  protected readonly session = inject(SessionService);
  protected readonly outbox = inject(OutboxService);
  private readonly firestore = inject(Firestore);
  protected readonly shifts = signal<WorkShiftDoc[]>([]);
  protected readonly fromCache = signal(false);
  private readonly model = signal({ localDate: '', start: '09:00', end: '17:00', timeZone: 'Europe/Madrid' });
  protected readonly shift = form(this.model, (path) => {
    required(path.localDate);
    required(path.start);
    required(path.end);
    required(path.timeZone);
  });

  constructor() {
    effect((onCleanup) => {
      const uid = this.session.uid();
      if (!uid) return;
      const own = query(collection(this.firestore, 'workShifts'), where('employeeId', '==', uid), orderBy('startUtc'));
      onCleanup(
        onSnapshot(own, { includeMetadataChanges: true }, (snapshot) => {
          this.fromCache.set(snapshot.metadata.fromCache);
          this.shifts.set(
            snapshot.docs.flatMap((doc) => {
              const parsed = WorkShiftDocSchema.safeParse({ id: doc.id, ...doc.data() });
              if (!parsed.success) logError('Turno no válido', doc.id, parsed.error.issues);
              return parsed.success ? [parsed.data] : [];
            }),
          );
        }, (error) => logError('Lectura de turnos', error)),
      );
    });
  }

  protected async create(event: Event): Promise<void> {
    event.preventDefault();
    const { localDate, start, end, timeZone } = this.model();
    await this.outbox.enqueue('createWorkShift', {
      employeeId: this.session.uid(), localDate, startLocalTime: start, endLocalTime: end, timeZone,
    });
  }

  /** Usa la versión que se ve en pantalla: con dos dispositivos provoca un conflicto. */
  protected async extend(item: WorkShiftDoc): Promise<void> {
    const [hour, minute] = item.endLocalTime.split(':').map(Number) as [number, number];
    const total = (hour * 60 + minute + 30) % 1_440;
    const endLocalTime = `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
    await this.outbox.enqueue(
      'updateWorkShift',
      { shiftId: item.id, patch: { endLocalTime } },
      {
        expectedVersion: item.version,
        entity: { entityType: 'workShift', entityId: item.id, entityLabel: `Turno del ${item.localDate}` },
      },
    );
  }
}
