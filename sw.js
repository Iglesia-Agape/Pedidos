// Service worker de Ágape Coffee.
// Recibe los avisos push y los muestra como notificación del celular.
// No guarda el menú en caché: solo maneja los avisos.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let d = {};
  try {
    d = event.data ? event.data.json() : {};
  } catch (e) {
    d = { body: event.data ? event.data.text() : '' };
  }
  const opciones = {
    body: d.body || 'Hay novedades en Ágape Coffee.',
    tag: 'agape-aviso',
    renotify: true,
    lang: 'es',
    data: { url: d.url || './index.html' }
  };
  event.waitUntil(self.registration.showNotification(d.title || 'Ágape Coffee', opciones));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const destino = (event.notification.data && event.notification.data.url) || './index.html';
  const url = new URL(destino, self.location.origin).href;
  event.waitUntil((async () => {
    const abiertas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of abiertas) {
      if (c.url === url && 'focus' in c) return c.focus();
    }
    for (const c of abiertas) {
      if (c.url.startsWith(self.location.origin) && 'focus' in c) {
        if ('navigate' in c) { try { await c.navigate(url); } catch (e) {} }
        return c.focus();
      }
    }
    if (self.clients.openWindow) return self.clients.openWindow(url);
  })());
});
