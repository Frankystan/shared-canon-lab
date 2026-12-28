import type { ReceivedPush } from '../services/push.service';

/** Lee el historial que escribe el Service Worker. */
export function readPushHistory(): Promise<ReceivedPush[]> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('pwa_notifications_db', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('notifications', { keyPath: 'id' });
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const all = db.transaction('notifications').objectStore('notifications').getAll();
      all.onerror = () => reject(all.error);
      all.onsuccess = () => {
        db.close();
        resolve((all.result as ReceivedPush[]).sort((a, b) => b.receivedAtUtc.localeCompare(a.receivedAtUtc)));
      };
    };
  });
}
