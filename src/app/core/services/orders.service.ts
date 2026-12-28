import { Injectable, computed, inject, signal } from '@angular/core';
import { Functions, httpsCallable } from '@angular/fire/functions';
import {
  CreateOrderInput,
  CreateOrderSchema,
  Order,
  OrderCursor,
  OrderDateField,
  OrderQuery,
  OrderQuerySchema,
  OrderSchema,
  OrderSortField,
  PaginatedOrdersResponse,
  PaginatedOrdersResponseSchema,
  SortDirection,
  UpdateOrderInput,
  UpdateOrderSchema,
} from 'shared-canon/schemas/order.schema';

export interface OrderFilterState {
  dateField: OrderDateField;
  startUtc?: string;
  endUtc?: string;
  sortBy: OrderSortField;
  sortDirection: SortDirection;
  includeDeleted: boolean;
  pageSize: number;
}

const DEFAULT_FILTERS: OrderFilterState = {
  dateField: 'createdAt',
  sortBy: 'createdAt',
  sortDirection: 'desc',
  includeDeleted: false,
  pageSize: 20,
};

@Injectable({ providedIn: 'root' })
export class OrdersService {
  private readonly functions = inject(Functions);

  // Referencias a Cloud Functions (v2 onCall)
  private readonly listOrdersFn = httpsCallable<OrderQuery, unknown>(
    this.functions,
    'listOrders'
  );
  private readonly createOrderFn = httpsCallable<CreateOrderInput, unknown>(
    this.functions,
    'createOrder'
  );
  private readonly updateOrderFn = httpsCallable<
    { id: string; data: UpdateOrderInput },
    unknown
  >(this.functions, 'updateOrder');
  private readonly softDeleteOrderFn = httpsCallable<{ id: string }, unknown>(
    this.functions,
    'softDeleteOrder'
  );
  private readonly restoreOrderFn = httpsCallable<{ id: string }, unknown>(
    this.functions,
    'restoreOrder'
  );
  private readonly hardDeleteOrderFn = httpsCallable<{ id: string }, unknown>(
    this.functions,
    'hardDeleteOrder'
  );

  // Estado reactivo interno
  private readonly _items = signal<Order[]>([]);
  private readonly _filters = signal<OrderFilterState>({ ...DEFAULT_FILTERS });
  private readonly _nextCursor = signal<OrderCursor | null>(null);
  private readonly _hasMore = signal(false);
  private readonly _loading = signal(false);
  private readonly _saving = signal(false);
  private readonly _error = signal<string | null>(null);

  // Señales públicas de solo lectura
  readonly items = this._items.asReadonly();
  readonly filters = this._filters.asReadonly();
  readonly hasMore = this._hasMore.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly saving = this._saving.asReadonly();
  readonly error = this._error.asReadonly();
  readonly isEmpty = computed(() => !this._loading() && this._items().length === 0);

  // ============================================================================
  // FILTROS DINÁMICOS, ORDENACIÓN Y PAGINACIÓN
  // ============================================================================

  /**
   * Actualiza cualquier combinación de rango de fechas, ordenación o tamaño de página
   * y recarga automáticamente desde la primera página.
   */
  async setFilters(partial: Partial<OrderFilterState>): Promise<void> {
    this._filters.update((current) => ({ ...current, ...partial }));
    await this.loadFirstPage();
  }

  async setDateRange(
    startUtc?: string,
    endUtc?: string,
    dateField?: OrderDateField
  ): Promise<void> {
    await this.setFilters({
      startUtc,
      endUtc,
      ...(dateField ? { dateField } : {}),
    });
  }

  async setSorting(sortBy: OrderSortField, sortDirection: SortDirection): Promise<void> {
    await this.setFilters({ sortBy, sortDirection });
  }

  async toggleIncludeDeleted(includeDeleted: boolean): Promise<void> {
    await this.setFilters({ includeDeleted });
  }

  async loadFirstPage(): Promise<void> {
    this._items.set([]);
    this._nextCursor.set(null);
    this._hasMore.set(false);
    await this.fetchPage();
  }

  async loadNextPage(): Promise<void> {
    if (!this._hasMore() || this._loading()) return;
    await this.fetchPage();
  }

  reset(): void {
    this._items.set([]);
    this._filters.set({ ...DEFAULT_FILTERS });
    this._nextCursor.set(null);
    this._hasMore.set(false);
    this._error.set(null);
  }

  private async fetchPage(): Promise<void> {
    this._loading.set(true);
    this._error.set(null);

    try {
      const f = this._filters();
      const cursor = this._nextCursor();
      const payload = OrderQuerySchema.parse({
        // httpsCallable convierte undefined en null y el esquema lo rechazaría: se omite la clave
        ...(f.startUtc ? { startUtc: f.startUtc } : {}),
        ...(f.endUtc ? { endUtc: f.endUtc } : {}),
        ...(cursor ? { cursor } : {}),
        dateField: f.dateField,
        sortBy: f.sortBy,
        sortDirection: f.sortDirection,
        includeDeleted: f.includeDeleted,
        pageSize: f.pageSize,
      });

      const response = await this.listOrdersFn(payload);
      const parsed: PaginatedOrdersResponse = PaginatedOrdersResponseSchema.parse(
        response.data
      );

      this._items.update((prev) => [...prev, ...parsed.items]);
      this._nextCursor.set(parsed.nextCursor);
      this._hasMore.set(parsed.hasMore);
    } catch (err) {
      this._error.set(this.extractErrorMessage(err, 'Error al cargar los pedidos'));
    } finally {
      this._loading.set(false);
    }
  }

  // ============================================================================
  // OPERACIONES CRUD (createdAt, updatedAt, deletedAt gestionados en servidor)
  // ============================================================================

  async createOrder(rawInput: CreateOrderInput): Promise<Order> {
    this._saving.set(true);
    this._error.set(null);

    try {
      const validated = CreateOrderSchema.parse(rawInput);
      const response = await this.createOrderFn(validated);
      const created = OrderSchema.parse(response.data);

      this._items.update((prev) => [created, ...prev]);
      return created;
    } catch (err) {
      const message = this.extractErrorMessage(err, 'Error al crear el pedido');
      this._error.set(message);
      throw err;
    } finally {
      this._saving.set(false);
    }
  }

  async updateOrder(id: string, rawInput: UpdateOrderInput): Promise<Order> {
    this._saving.set(true);
    this._error.set(null);

    try {
      const validated = UpdateOrderSchema.parse(rawInput);
      const response = await this.updateOrderFn({ id, data: validated });
      const updated = OrderSchema.parse(response.data);

      this._items.update((prev) =>
        prev.map((item) => (item.id === id ? updated : item))
      );
      return updated;
    } catch (err) {
      const message = this.extractErrorMessage(err, 'Error al actualizar el pedido');
      this._error.set(message);
      throw err;
    } finally {
      this._saving.set(false);
    }
  }

  /**
   * Borrado lógico: el servidor asigna deletedAt = serverTimestamp() y updatedAt = serverTimestamp().
   */
  async softDeleteOrder(id: string): Promise<Order> {
    this._saving.set(true);
    this._error.set(null);

    try {
      const response = await this.softDeleteOrderFn({ id });
      const deleted = OrderSchema.parse(response.data);

      if (this._filters().includeDeleted) {
        this._items.update((prev) =>
          prev.map((item) => (item.id === id ? deleted : item))
        );
      } else {
        this._items.update((prev) => prev.filter((item) => item.id !== id));
      }
      return deleted;
    } catch (err) {
      const message = this.extractErrorMessage(err, 'Error al eliminar el pedido');
      this._error.set(message);
      throw err;
    } finally {
      this._saving.set(false);
    }
  }

  /**
   * Restaura un pedido eliminado lógicamente: el servidor asigna deletedAt = null.
   */
  async restoreOrder(id: string): Promise<Order> {
    this._saving.set(true);
    this._error.set(null);

    try {
      const response = await this.restoreOrderFn({ id });
      const restored = OrderSchema.parse(response.data);

      this._items.update((prev) =>
        prev.map((item) => (item.id === id ? restored : item))
      );
      return restored;
    } catch (err) {
      const message = this.extractErrorMessage(err, 'Error al restaurar el pedido');
      this._error.set(message);
      throw err;
    } finally {
      this._saving.set(false);
    }
  }

  /**
   * Borrado físico definitivo en Firestore.
   */
  async hardDeleteOrder(id: string): Promise<void> {
    this._saving.set(true);
    this._error.set(null);

    try {
      await this.hardDeleteOrderFn({ id });
      this._items.update((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      const message = this.extractErrorMessage(
        err,
        'Error al eliminar definitivamente el pedido'
      );
      this._error.set(message);
      throw err;
    } finally {
      this._saving.set(false);
    }
  }

  private extractErrorMessage(err: unknown, fallback: string): string {
    return err instanceof Error && err.message ? err.message : fallback;
  }
}
