// Cálculos compartidos de efectivo y cuentas con proveedores
// (los usan Finanzas, Registro de pedidos y el Inicio).

export const PROVEEDORES_CUENTA = ['Diego', 'Tavo']

export function fechaLocal(d = new Date()) {
  const p = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

// Lunes (YYYY-MM-DD) de la semana lunes–domingo de una fecha
export function lunesDe(fechaStr) {
  const [y, m, d] = fechaStr.split('-').map(Number)
  const f = new Date(y, m - 1, d)
  const desde = (f.getDay() + 6) % 7 // 0 = lunes
  f.setDate(f.getDate() - desde)
  return fechaLocal(f)
}

export function etiquetaSemana(lunesStr) {
  const [y, m, d] = lunesStr.split('-').map(Number)
  const ini = new Date(y, m - 1, d)
  const fin = new Date(y, m - 1, d + 6)
  const f = x => x.toLocaleDateString('es-CR', { day: 'numeric', month: 'short' })
  const anio = fin.getFullYear() !== new Date().getFullYear() ? ` ${fin.getFullYear()}` : ''
  return `${f(ini)} – ${f(fin)}${anio}`
}

// ── Efectivo ─────────────────────────────────────────────────────────
export function resumenEfectivo(movs, hoy = fechaLocal()) {
  let retirado = 0, depositado = 0, sacadoHoy = 0
  for (const m of movs) {
    const monto = Number(m.monto) || 0
    if (m.tipo === 'retiro') {
      retirado += monto
      if (m.fecha === hoy) sacadoHoy += monto
    } else if (m.tipo === 'deposito') {
      depositado += monto
    }
  }
  return { retirado, depositado, sinDepositar: retirado - depositado, sacadoHoy }
}

// ── Cuentas con proveedores ──────────────────────────────────────────
// Devuelve las semanas de un proveedor, de la más nueva a la más vieja,
// con el total de pedidos, lo pagado y el saldo.
export function semanasProveedor(movs, proveedor) {
  const map = new Map()
  for (const m of movs) {
    if (m.proveedor !== proveedor) continue
    if (!map.has(m.semana)) map.set(m.semana, { semana: m.semana, pedidos: 0, pagado: 0, movimientos: [] })
    const s = map.get(m.semana)
    const monto = Number(m.monto) || 0
    if (m.tipo === 'pedido') s.pedidos += monto
    else s.pagado += monto
    s.movimientos.push(m)
  }
  return [...map.values()]
    .map(s => ({
      ...s,
      saldo: s.pedidos - s.pagado,
      movimientos: s.movimientos.sort((a, b) =>
        a.fecha === b.fecha ? (a.created_at ?? '').localeCompare(b.created_at ?? '') : a.fecha.localeCompare(b.fecha)),
    }))
    .sort((a, b) => b.semana.localeCompare(a.semana))
}
