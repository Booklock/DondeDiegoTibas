// Notificaciones del navegador para avisar retiros de encargos.

export function soportaNotificaciones() {
  return typeof window !== 'undefined' && 'Notification' in window
}

export function permisoNotificaciones() {
  return soportaNotificaciones() ? Notification.permission : 'unsupported'
}

let registroPromesa = null
export function registrarServiceWorker() {
  if (typeof navigator === 'undefined' || !navigator.serviceWorker?.register) return Promise.resolve(null)
  if (!registroPromesa) {
    try {
      registroPromesa = navigator.serviceWorker.register('/sw.js').catch(() => null)
    } catch {
      registroPromesa = Promise.resolve(null)
    }
  }
  return registroPromesa
}

export async function pedirPermiso() {
  if (!soportaNotificaciones()) return 'unsupported'
  await registrarServiceWorker()
  return Notification.requestPermission()
}

export async function mostrarNotificacion(titulo, opciones = {}) {
  if (permisoNotificaciones() !== 'granted') return false
  const opts = { icon: '/logo.jpg', badge: '/logo.jpg', ...opciones }
  try {
    const reg = await registrarServiceWorker()
    if (reg?.showNotification) {
      await reg.showNotification(titulo, opts)
      return true
    }
  } catch { /* cae al constructor */ }
  try {
    new Notification(titulo, opts)
    return true
  } catch {
    return false
  }
}
