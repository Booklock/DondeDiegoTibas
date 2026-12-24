// Utilidades compartidas de encargos: orden por fecha/hora y avisos.

export const AVISO_MINUTOS = 60

export function hoyStr(d = new Date()) {
  const p = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

// "14:30:00" → "2:30 p. m."
export function fmtHora(hora) {
  if (!hora) return ''
  const [h, m] = hora.split(':').map(Number)
  const sufijo = h >= 12 ? 'p. m.' : 'a. m.'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}:${String(m).padStart(2, '0')} ${sufijo}`
}

// Date local de retiro, o null si falta fecha u hora.
export function momentoRetiro(enc) {
  if (!enc.fecha_entrega || !enc.hora_entrega) return null
  const [y, mo, d] = enc.fecha_entrega.split('-').map(Number)
  const [h, mi] = enc.hora_entrega.split(':').map(Number)
  return new Date(y, mo - 1, d, h, mi)
}

// Orden: por fecha de entrega y luego hora; sin fecha/hora al final.
export function compararEncargos(a, b) {
  const fa = a.fecha_entrega ?? '9999-99-99'
  const fb = b.fecha_entrega ?? '9999-99-99'
  if (fa !== fb) return fa < fb ? -1 : 1
  const ha = a.hora_entrega ?? '99:99'
  const hb = b.hora_entrega ?? '99:99'
  if (ha !== hb) return ha < hb ? -1 : 1
  return (a.created_at ?? '') < (b.created_at ?? '') ? -1 : 1
}

// Minutos que faltan para el retiro (negativo si ya pasó), o null.
export function minutosParaRetiro(enc, ahora = new Date()) {
  const m = momentoRetiro(enc)
  if (!m) return null
  return Math.round((m - ahora) / 60000)
}

// Encargos cuyo retiro cae dentro de la próxima hora.
export function encargosPorSalir(lista, ahora = new Date()) {
  return lista.filter(e => {
    const min = minutosParaRetiro(e, ahora)
    return min != null && min >= 0 && min <= AVISO_MINUTOS
  })
}
