// frontend/src/app/core/storage/idb-client.ts
const DB_NAME = 'app_offline_db';
const DB_VERSION = 4;

let dbPromise: Promise<IDBDatabase> | null = null;

export function openAppDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (event) => {
      const db = req.result;
      const tx = req.transaction!;
      const oldVersion = event.oldVersion;

      // v1: almacén inicial de mutaciones pendientes
      if (oldVersion < 1) {
        const outbox = db.createObjectStore('outbox', { keyPath: 'mutationId' });
        outbox.createIndex('by_createdAt', 'createdAtUtc', { unique: false });
      }

      // v2: almacén de cuarentena (Dead Letter Queue)
      if (oldVersion < 2) {
        const dlq = db.createObjectStore('dead_letter_outbox', { keyPath: 'mutationId' });
        dlq.createIndex('by_failedAt', 'failedAtUtc', { unique: false });
      }

      // v3: añade índice por estado y rellena valor por defecto en registros previos
      if (oldVersion < 3) {
        const outbox = tx.objectStore('outbox');
        if (!outbox.indexNames.contains('by_status')) {
          outbox.createIndex('by_status', 'status', { unique: false });
        }
        outbox.openCursor().onsuccess = (cursorEvent) => {
          const cursor = (cursorEvent.target as IDBRequest<IDBCursorWithValue>).result;
          if (cursor) {
            if (!cursor.value.status) {
              cursor.update({ ...cursor.value, status: 'pending' });
            }
            cursor.continue();
          }
        };
      }

      // v4: conflictos pendientes de decisión
      if (oldVersion < 4) {
        db.createObjectStore('sync_conflicts', { keyPath: 'id' });
      }
    };

    req.onblocked = () => {
      console.warn('Actualización de IndexedDB bloqueada por otra pestaña abierta.');
    };

    req.onsuccess = () => {
      const db = req.result;
      // Cierra la conexión limpiamente si otra pestaña solicita subir de versión
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });

  return dbPromise;
}
