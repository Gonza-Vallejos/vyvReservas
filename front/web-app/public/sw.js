/*
 * Service worker de V&V Reservas: solo notificaciones push.
 * No guarda nada en caché (la web siempre se carga desde el servidor).
 */

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

/** Solo rutas de esta misma web (nunca un link externo que venga en el mensaje). */
const urlSegura = (valor) => {
  try {
    const url = new URL(valor || '/', self.location.origin);
    return url.origin === self.location.origin ? url.href : self.location.origin + '/';
  } catch {
    return self.location.origin + '/';
  }
};

self.addEventListener('push', (event) => {
  let datos = {};
  try {
    datos = event.data ? event.data.json() : {};
  } catch {
    datos = { body: event.data ? event.data.text() : '' };
  }

  const titulo = datos.title || 'V&V Reservas';
  const opciones = {
    body: datos.body || '',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-96.png',
    tag: datos.tag || undefined,
    data: { url: urlSegura(datos.url), notificacionId: datos.notificacionId },
  };

  event.waitUntil((async () => {
    await self.registration.showNotification(titulo, opciones);
    // Avisa a las pestañas abiertas para que la campanita se actualice.
    const pestanas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    pestanas.forEach((c) => c.postMessage({ tipo: 'vyv:notificacion' }));
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const destino = urlSegura(event.notification.data?.url);

  event.waitUntil((async () => {
    const pestanas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    // Si la web ya está abierta, se usa esa pestaña.
    for (const pestana of pestanas) {
      if (new URL(pestana.url).origin === self.location.origin && 'focus' in pestana) {
        await pestana.focus();
        pestana.postMessage({ tipo: 'vyv:abrir', url: new URL(destino).pathname, notificacionId: event.notification.data?.notificacionId });
        return;
      }
    }
    await self.clients.openWindow(destino);
  })());
});
