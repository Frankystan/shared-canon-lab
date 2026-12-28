// frontend/src/app/core/services/dead-letter-queue.service.ts
import { Injectable, computed, signal } from '@angular/core';
import { openAppDb } from '../storage/idb-client';
import { OutboxMutation } from './outbox.service';

export interface DeadLetterItem extends OutboxMutation {
  failedAtUtc: string;
  errorCode: string;
  errorMessage: string;
}

@Injectable({ providedIn: 'root' })
export class DeadLetterQueueService {
  private readonly MAX_ITEMS = 100;
  private readonly DEFAULT_TTL_DAYS = 14;

  readonly items = signal<DeadLetterItem[]>([]);
  readonly count = computed(() => this.items().length);

  async loadAll(): Promise<void> {
    const db = await openAppDb();
    const list = await new Promise<DeadLetterItem[]>((resolve, reject) => {
      const req = db
        .transaction('dead_letter_outbox', 'readonly')
        .objectStore('dead_letter_outbox')
        .getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

    // Ordena del fallo más reciente al más antiguo para mostrar en UI
    list.sort((a, b) => b.failedAtUtc.localeCompare(a.failedAtUtc));
    this.items.set(list);
  }

  async moveToDeadLetter(
    mutation: OutboxMutation,
    errorCode: string,
    errorMessage: string
  ): Promise<void> {
    const db = await openAppDb();
    const dlqItem: DeadLetterItem = {
      ...mutation,
      failedAtUtc: new Date().toISOString(),
      errorCode,
      errorMessage,
    };

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['outbox', 'dead_letter_outbox'], 'readwrite');
      tx.objectStore('outbox').delete(mutation.mutationId);
      tx.objectStore('dead_letter_outbox').put(dlqItem);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    await this.enforceMaxItems(this.MAX_ITEMS);
    await this.loadAll();
  }

  async requeueItem(mutationId: string): Promise<void> {
    const db = await openAppDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['outbox', 'dead_letter_outbox'], 'readwrite');
      const dlqStore = tx.objectStore('dead_letter_outbox');
      const getReq = dlqStore.get(mutationId);

      getReq.onsuccess = () => {
        const item = getReq.result as DeadLetterItem | undefined;
        if (!item) return;

        const { failedAtUtc, errorCode, errorMessage, ...cleanMutation } = item;
        tx.objectStore('outbox').put({ ...cleanMutation, retries: 0 });
        dlqStore.delete(mutationId);
      };

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    await this.loadAll();
  }

  async discardItem(mutationId: string): Promise<void> {
    const db = await openAppDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('dead_letter_outbox', 'readwrite');
      tx.objectStore('dead_letter_outbox').delete(mutationId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    await this.loadAll();
  }

  async purgeExpired(maxAgeDays = this.DEFAULT_TTL_DAYS): Promise<void> {
    const cutoffIso = new Date(Date.now() - maxAgeDays * 86_400_000).toISOString();
    const db = await openAppDb();

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('dead_letter_outbox', 'readwrite');
      const index = tx.objectStore('dead_letter_outbox').index('by_failedAt');
      const range = IDBKeyRange.upperBound(cutoffIso);

      index.openCursor(range).onsuccess = (event) => {
        const cursor = (event.target as IDBRequest<IDBCursorWithValue>).result;
        if (cursor) {
          cursor.delete();
          cursor.continue();
        }
      };

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    await this.loadAll();
  }

  async enforceMaxItems(maxItems = this.MAX_ITEMS): Promise<void> {
    const db = await openAppDb();

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('dead_letter_outbox', 'readwrite');
      const store = tx.objectStore('dead_letter_outbox');
      const countReq = store.count();

      countReq.onsuccess = () => {
        let excess = countReq.result - maxItems;
        if (excess <= 0) return;

        const index = store.index('by_failedAt');
        index.openCursor(null, 'next').onsuccess = (event) => {
          const cursor = (event.target as IDBRequest<IDBCursorWithValue>).result;
          if (cursor && excess > 0) {
            cursor.delete();
            excess -= 1;
            cursor.continue();
          }
        };
      };

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async clearAllOfflineStores(): Promise<void> {
    const db = await openAppDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['outbox', 'dead_letter_outbox', 'sync_conflicts'], 'readwrite');
      tx.objectStore('outbox').clear();
      tx.objectStore('dead_letter_outbox').clear();
      tx.objectStore('sync_conflicts').clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    this.items.set([]);
  }
}
