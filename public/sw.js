// Service worker mínimo: permite mostrar notificaciones en Android/Chrome
// y abrir la app al tocar el aviso. No guarda nada en caché.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()))

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const url = event.notification.data?.url || '/encargos'
  event.waitUntil((async () => {
    const lista = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const c of lista) {
      if ('focus' in c) {
        await c.focus()
        if ('navigate' in c) c.navigate(url)
        return
      }
    }
    if (self.clients.openWindow) await self.clients.openWindow(url)
  })())
})
