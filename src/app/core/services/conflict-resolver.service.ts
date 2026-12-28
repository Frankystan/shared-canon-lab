// frontend/src/app/core/services/conflict-resolver.service.ts
import { Injectable, computed, inject, signal } from '@angular/core';
import { Functions, httpsCallable } from '@angular/fire/functions';
import { openAppDb } from '../storage/idb-client';
import { toCallableError } from '../utils/callable-error';

export interface SyncEntityRef {
  entityType: 'workShift' | 'order' | 'recurringAlarm';
  entityId: string;
  entityLabel: string; // ej. "Turno del 2026-03-29"
}

export interface SyncConflict extends SyncEntityRef {
  id: string; // mutationId de la operación que provocó el conflicto
  functionName: string;
  localPayload: Record<string, unknown>;
  serverSnapshot: Record<string, unknown>;
  serverVersion: number;
  detectedAtUtc: string;
}

type SentStrategy = 'force_client' | 'manual_merge';

@Injectable({ providedIn: 'root' })
export class ConflictResolverService {
  private readonly functions = inject(Functions);

  readonly conflicts = signal<SyncConflict[]>([]);
  readonly resolvingId = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly hasConflicts = computed(() => this.conflicts().length > 0);
  readonly groupedConflicts = computed(() => {
    const groups = new Map<SyncConflict['entityType'], SyncConflict[]>();
    for (const conflict of this.conflicts()) {
      groups.set(conflict.entityType, [...(groups.get(conflict.entityType) ?? []), conflict]);
    }
    return Array.from(groups, ([entityType, items]) => ({ entityType, items }));
  });

  constructor() {
    void this.loadAll();
  }

  /** Los conflictos se guardan en IndexedDB: recargar la página no pierde el cambio local. */
  async loadAll(): Promise<void> {
    const db = await openAppDb();
    const list = await new Promise<SyncConflict[]>((resolve, reject) => {
      const req = db.transaction('sync_conflicts', 'readonly').objectStore('sync_conflicts').getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    this.conflicts.set(list.sort((a, b) => a.detectedAtUtc.localeCompare(b.detectedAtUtc)));
  }

  /** Pasa la operación de `outbox` a `sync_conflicts` en una sola transacción. */
  async registerConflict(conflict: Omit<SyncConflict, 'detectedAtUtc'>): Promise<void> {
    await this.write(['outbox', 'sync_conflicts'], (tx) => {
      tx.objectStore('outbox').delete(conflict.id);
      tx.objectStore('sync_conflicts').put({ ...conflict, detectedAtUtc: new Date().toISOString() });
    });
  }

  /** Descarta el cambio local. Se retira solo cuando el servidor ha registrado la decisión. */
  async keepServerVersion(conflictId: string): Promise<void> {
    await this.resolve(conflictId, async (conflict) => {
      await httpsCallable(this.functions, 'logKeepServer')({
        mutationId: conflict.id,
        entityType: conflict.entityType,
        entityId: conflict.entityId,
        serverVersion: conflict.serverVersion,
      });
    });
  }

  async forceClientVersion(conflictId: string): Promise<void> {
    await this.resolve(conflictId, (c) => this.send(c, c.localPayload, 'force_client'));
  }

  async mergeAndSave(conflictId: string, mergedPayload: Record<string, unknown>): Promise<void> {
    await this.resolve(conflictId, (c) => this.send(c, mergedPayload, 'manual_merge'));
  }

  private async send(
    conflict: SyncConflict,
    payload: Record<string, unknown>,
    conflictStrategy: SentStrategy
  ): Promise<void> {
    await httpsCallable(this.functions, conflict.functionName)({
      ...payload,
      mutationId: crypto.randomUUID(),
      expectedVersion: conflict.serverVersion,
      conflictStrategy,
    });
  }

  private async resolve(
    conflictId: string,
    action: (conflict: SyncConflict) => Promise<void>
  ): Promise<void> {
    const conflict = this.conflicts().find((c) => c.id === conflictId);
    if (!conflict || this.resolvingId()) return;

    this.resolvingId.set(conflictId);
    this.error.set(null);
    try {
      await action(conflict);
      await this.write(['sync_conflicts'], (tx) => {
        tx.objectStore('sync_conflicts').delete(conflictId);
      });
    } catch (err) {
      const error = toCallableError(err);
      if (error.code === 'functions/failed-precondition') {
        // El documento volvió a cambiar en el servidor mientras el usuario decidía
        await this.registerConflict({
          ...conflict,
          serverVersion: error.details?.serverVersion ?? conflict.serverVersion + 1,
          serverSnapshot: error.details?.serverSnapshot ?? conflict.serverSnapshot,
        });
        this.error.set('El servidor recibió otro cambio más reciente. Revisa de nuevo.');
      } else {
        this.error.set(error.message);
      }
    } finally {
      this.resolvingId.set(null);
    }
  }

  private async write(stores: string[], change: (tx: IDBTransaction) => void): Promise<void> {
    const db = await openAppDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(stores, 'readwrite');
      change(tx);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    await this.loadAll();
  }
}
