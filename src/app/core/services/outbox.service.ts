// frontend/src/app/core/services/outbox.service.ts
import { Injectable, inject, signal } from '@angular/core';
import { Auth } from '@angular/fire/auth';
import { Functions, httpsCallable } from '@angular/fire/functions';
import { defer, firstValueFrom } from 'rxjs';
import { openAppDb } from '../storage/idb-client';
import { toCallableError } from '../utils/callable-error';
import { exponentialBackoffRetry } from '../utils/exponential-backoff-retry';
import { ConflictResolverService, SyncEntityRef } from './conflict-resolver.service';
import { DeadLetterQueueService } from './dead-letter-queue.service';
import { SyncMetricsTracker } from './sync-metrics.tracker';

export interface OutboxMutation {
  mutationId: string;         // Clave de idempotencia (crypto.randomUUID())
  functionName: string;       // ej. "createWorkShift"
  payload: Record<string, unknown>;
  expectedVersion?: number;   // Para control de concurrencia optimista
  entity?: SyncEntityRef;     // Obligatoria si hay expectedVersion: identifica el conflicto
  createdAtUtc: string;       // Solo ordena la cola local
  retries: number;
  status?: 'pending';
}

/** Una operación con versión puede dar conflicto: debe decir sobre qué entidad actúa. */
export interface VersionedOperation {
  expectedVersion: number;
  entity: SyncEntityRef;
}

const LOCK_NAME = 'app_offline_outbox_flush';

@Injectable({ providedIn: 'root' })
export class OutboxService {
  private readonly auth = inject(Auth);
  private readonly functions = inject(Functions);
  private readonly dlq = inject(DeadLetterQueueService);
  private readonly conflictResolver = inject(ConflictResolverService);
  private readonly metricsTracker = inject(SyncMetricsTracker);

  readonly pendingCount = signal(0);
  readonly authRequired = signal(false);

  private syncing = false;
  private flushRequested = false;
  private lastCreatedMs = 0;

  constructor() {
    void this.refreshPendingCount();
    window.addEventListener('online', () => void this.flush());
  }

  /** Se resuelve cuando la operación ya está guardada; el envío continúa aparte. */
  async enqueue(
    functionName: string,
    payload: Record<string, unknown>,
    versioned?: VersionedOperation
  ): Promise<string> {
    // Estrictamente creciente en esta pestaña: conserva el orden dentro del mismo milisegundo
    this.lastCreatedMs = Math.max(Date.now(), this.lastCreatedMs + 1);
    const mutation: OutboxMutation = {
      mutationId: crypto.randomUUID(),
      functionName,
      payload,
      ...versioned,
      createdAtUtc: new Date(this.lastCreatedMs).toISOString(),
      retries: 0,
      status: 'pending',
    };

    await this.write((store) => store.add(mutation));
    await this.refreshPendingCount();
    void this.flush();
    return mutation.mutationId;
  }

  async flush(): Promise<void> {
    if (!navigator.onLine) return;
    if (this.syncing) {
      this.flushRequested = true; // Llegó trabajo durante un envío: se repasa al terminar
      return;
    }

    this.syncing = true;
    try {
      do {
        this.flushRequested = false;
        await this.withLock(() => this.drain());
      } while (this.flushRequested && navigator.onLine && !this.authRequired());
    } finally {
      this.syncing = false;
      await this.refreshPendingCount();
    }
  }

  private async drain(): Promise<void> {
    let item = await this.nextMutation();
    if (!item || !(await this.ensureFreshAuthToken())) return;

    const tracker = this.metricsTracker.startFlushTimer();
    try {
      while (item && navigator.onLine) {
        const current: OutboxMutation = item;
        try {
          await this.send(current);
          await this.remove(current.mutationId);
          tracker.incSynced();
        } catch (err) {
          const error = toCallableError(err);

          if (error.code === 'functions/failed-precondition' && current.entity) {
            await this.conflictResolver.registerConflict({
              id: current.mutationId,
              functionName: current.functionName,
              ...current.entity,
              localPayload: current.payload,
              serverVersion: error.details?.serverVersion ?? 1,
              serverSnapshot: error.details?.serverSnapshot ?? {},
            });
            tracker.incConflict();
          } else if (error.code === 'functions/unauthenticated') {
            this.authRequired.set(true);
            return; // Conserva la cola hasta que se inicie sesión
          } else if (!navigator.onLine) {
            return; // Se perdió la red: no cuenta como fallo de la operación
          } else {
            await this.dlq.moveToDeadLetter(current, error.code, error.message);
            tracker.incFailed();
          }
        }
        await this.refreshPendingCount();
        item = await this.nextMutation();
      }
    } finally {
      tracker.finish();
    }
  }

  private async send(item: OutboxMutation): Promise<void> {
    const fn = httpsCallable(this.functions, item.functionName);
    const data = {
      ...item.payload,
      mutationId: item.mutationId,
      ...(item.expectedVersion === undefined ? {} : { expectedVersion: item.expectedVersion }),
    };
    // defer() repite la llamada en cada reintento; una promesa ya creada no se repetiría
    await firstValueFrom(defer(() => fn(data)).pipe(exponentialBackoffRetry()));
  }

  private async ensureFreshAuthToken(): Promise<boolean> {
    const user = this.auth.currentUser;
    if (!user) return false;

    try {
      await user.getIdToken(true);
      this.authRequired.set(false);
      return true;
    } catch (err) {
      const { code } = toCallableError(err);
      if (code === 'auth/user-token-expired' || code === 'auth/requires-recent-login') {
        this.authRequired.set(true); // No borra la cola: la interfaz pide iniciar sesión
      }
      return false;
    }
  }

  /** Una sola pestaña envía a la vez. Si otra tiene el turno, no espera. */
  private async withLock(task: () => Promise<void>): Promise<void> {
    if (!('locks' in navigator)) return task();
    await navigator.locks.request(LOCK_NAME, { ifAvailable: true }, async (lock) => {
      if (lock) await task();
    });
  }

  private async nextMutation(): Promise<OutboxMutation | undefined> {
    return this.read(
      (store) => store.index('by_createdAt').openCursor(),
      (cursor) => cursor?.value as OutboxMutation | undefined
    );
  }

  async refreshPendingCount(): Promise<void> {
    this.pendingCount.set(await this.read((store) => store.count(), (count) => count));
  }

  private remove(mutationId: string): Promise<void> {
    return this.write((store) => store.delete(mutationId));
  }

  private async read<T, R>(
    query: (store: IDBObjectStore) => IDBRequest<T>,
    project: (result: T) => R
  ): Promise<R> {
    const db = await openAppDb();
    return new Promise<R>((resolve, reject) => {
      const req = query(db.transaction('outbox', 'readonly').objectStore('outbox'));
      req.onsuccess = () => resolve(project(req.result));
      req.onerror = () => reject(req.error);
    });
  }

  private async write(change: (store: IDBObjectStore) => IDBRequest): Promise<void> {
    const db = await openAppDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('outbox', 'readwrite');
      change(tx.objectStore('outbox'));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }
}
