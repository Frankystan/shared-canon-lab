// public/firebase-messaging-sw.js
self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('push', (event) => {
  let message = {};
  try {
    message = event.data?.json() ?? {};
  } catch {
    // Mensaje ilegible: se muestra igualmente un aviso genérico
  }
  const data = message.data ?? {};
  const push = {
    id: message.fcmMessageId ?? crypto.randomUUID(),
    title: data.title ?? 'Alarma',
    body: data.body ?? '',
    route: data.route ?? '/alarms',
    receivedAtUtc: new Date().toISOString(),
  };

  // Mostrar no espera a nada más: si falla el historial, el aviso ya ha salido
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(push.title, {
        body: push.body,
        icon: '/icons/icon-192x192.png',
        badge: '/icons/badge-72x72.png',
        tag: data.tag, // Un aviso nuevo de la misma alarma sustituye al anterior
        renotify: Boolean(data.tag),
        requireInteraction: true, // Lo ignoran Safari y los móviles
        data: { route: push.route },
      }),
      savePush(push).catch((error) => console.error('Historial de avisos', error)),
      tellOpenPages(push),
    ])
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.route ?? '/alarms', self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (pages) => {
      const page = pages.find((candidate) => candidate.url === url);
      return page ? page.focus() : self.clients.openWindow(url);
    })
  );
});

async function tellOpenPages(push) {
  const pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const page of pages) page.postMessage({ type: 'push-received', push });
}

// IndexedDB: un Service Worker no tiene acceso a localStorage
function savePush(push) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('pwa_notifications_db', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('notifications', { keyPath: 'id' });
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('notifications', 'readwrite');
      tx.objectStore('notifications').put({ ...push, read: false });
      tx.oncomplete = () => (db.close(), resolve());
      tx.onabort = () => (db.close(), reject(tx.error));
    };
  });
}
