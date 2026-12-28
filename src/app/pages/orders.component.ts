import { Component, inject, signal } from '@angular/core';
import { form, FormField, required } from '@angular/forms/signals';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { formatLocalDate, formatUtcInstant, getSystemTimeZone, type LocalDate, LocalDateSchema, type UtcInstant } from 'shared-canon';
import type { OrderSortField, SortDirection } from 'shared-canon/schemas/order.schema';
import { SessionService } from '../core/lab/session.service';
import { OrdersService } from '../core/services/orders.service';

@Component({
  selector: 'app-orders',
  imports: [FormField, MatDatepickerModule],
  template: `
    <h1>Pedidos · calendario</h1>
    @if (!session.user()) {
      <p>Inicia sesión primero.</p>
    } @else {
      <form (submit)="create($event)">
        <label>Título <input [formField]="draft.title" /></label>
        <label>
          Fecha de entrega
          <span class="row">
            <input [matDatepicker]="picker" [value]="dueDate()" (dateChange)="dueDate.set($event.value)" placeholder="dd/mm/aaaa" />
            <button type="button" class="action secondary" (click)="picker.open()">Calendario</button>
          </span>
          <mat-datepicker #picker />
        </label>
        <button class="action" [disabled]="orders.saving() || draft().invalid() || !dueDate()">Guardar</button>
      </form>
      <p class="muted">Se enviará: <code data-test="due">{{ dueDate() ?? '—' }}</code></p>
      @if (orders.error()) { <p class="notice error" role="alert">{{ orders.error() }}</p> }

      <h2>Listado</h2>
      <div class="row">
        <label>
          Orden
          <select #sort (change)="sortBy(sort.value)">
            @for (option of sorts; track option.value) { <option [value]="option.value">{{ option.label }}</option> }
          </select>
        </label>
        <label class="row"><input type="checkbox" #deleted (change)="orders.toggleIncludeDeleted(deleted.checked)" /> Incluir eliminados</label>
        <button type="button" class="action secondary" (click)="orders.loadFirstPage()">Cargar</button>
      </div>
      <ul class="list" data-test="orders">
        @for (order of orders.items(); track order.id) {
          <li>
            <strong>{{ order.title }}</strong> · entrega {{ date(order.dueDate) }} · creado {{ instant(order.createdAt) }}
            @if (order.deletedAt) {
              <button type="button" class="action secondary" (click)="orders.restoreOrder(order.id)">Restaurar</button>
            } @else {
              <button type="button" class="action secondary" (click)="orders.softDeleteOrder(order.id)">Eliminar</button>
            }
          </li>
        } @empty { <li>Sin pedidos cargados.</li> }
      </ul>
      @if (orders.hasMore()) { <button type="button" class="action" (click)="orders.loadNextPage()">Cargar más</button> }
    }
  `,
})
export class OrdersComponent {
  protected readonly session = inject(SessionService);
  protected readonly orders = inject(OrdersService);
  protected readonly dueDate = signal<LocalDate | null>(null);
  private readonly model = signal({ title: '' });
  protected readonly draft = form(this.model, (path) => required(path.title));
  protected readonly sorts = (['createdAt', 'updatedAt', 'dueDate'] as const).flatMap((field) =>
    (['desc', 'asc'] as const).map((direction) => ({
      value: `${field}:${direction}`,
      label: `${{ createdAt: 'Creación', updatedAt: 'Cambio', dueDate: 'Entrega' }[field]} ${direction === 'asc' ? '↑' : '↓'}`,
    })),
  );

  protected date = (value: LocalDate) => formatLocalDate(value, 'es-ES');
  protected instant = (value: UtcInstant) => formatUtcInstant(value, 'es-ES', getSystemTimeZone());

  protected sortBy(value: string): void {
    const [field, direction] = value.split(':') as [OrderSortField, SortDirection];
    void this.orders.setSorting(field, direction);
  }

  protected async create(event: Event): Promise<void> {
    event.preventDefault();
    const due = LocalDateSchema.safeParse(this.dueDate());
    if (!due.success) return;
    await this.orders.createOrder({ title: this.model().title, dueDate: due.data });
    this.model.set({ title: '' });
  }
}
