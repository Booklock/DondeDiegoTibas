// Dibuja el comprobante de pago de aguinaldo de un empleado (tamaño A4)
// en un canvas, para exportarlo a PDF.

import { cargarLogo, roundRect } from '../../../lib/exportarCanvas'

const W   = 1240   // A4 a 150 dpi
const H   = 1754
const PAD = 90

const font = (peso, px) => `${peso} ${px}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`
const fmt  = n => new Intl.NumberFormat('es-CR', { style: 'currency', currency: 'CRC', maximumFractionDigits: 0 }).format(n ?? 0)
const fmtFecha = d => d ? new Date(d + 'T00:00:00').toLocaleDateString('es-CR', { day: 'numeric', month: 'long', year: 'numeric' }) : '—'
const fmtCorta = d => new Date(d + 'T00:00:00').toLocaleDateString('es-CR', { day: 'numeric', month: 'short', year: 'numeric' })

/**
 * @param {object} c
 * @param {number} c.anio               Año del aguinaldo (período que cierra el 30 nov de ese año)
 * @param {{nombre:string,tipo_pago:string,fecha_ingreso?:string}} c.empleado
 * @param {string} c.desde              Inicio del período (1 dic)
 * @param {string} c.hasta              Fin del período (30 nov)
 * @param {string} c.inicio             Desde cuándo cuenta para este empleado
 * @param {Array<{label:string, bruto:number|null}>} c.meses  12 meses; null = no laborado
 * @param {number} c.salarios           Total de salarios brutos
 * @param {number} c.aguinaldo          Monto a pagar
 * @param {string} c.fechaPago
 * @returns {Promise<HTMLCanvasElement>}
 */
export async function renderComprobanteAguinaldo(c) {
  const canvas = document.createElement('canvas')
  canvas.width  = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H)

  // Encabezado
  ctx.fillStyle = '#1e0505'
  ctx.fillRect(0, 0, W, 220)
  const logo = await cargarLogo()
  let x = PAD
  if (logo) {
    const lh = 130
    const lw = Math.min(220, (logo.width / logo.height) * lh)
    ctx.save()
    roundRect(ctx, PAD, 45, lw, lh, 16)
    ctx.clip()
    ctx.drawImage(logo, PAD, 45, lw, lh)
    ctx.restore()
    x = PAD + lw + 30
  }
  ctx.fillStyle = '#ffffff'
  ctx.font = font(800, 44)
  ctx.fillText('Donde Diego Tibás', x, 112)
  ctx.fillStyle = '#fca5a5'
  ctx.font = font(500, 26)
  ctx.fillText('Chicharronera', x, 152)

  ctx.textAlign = 'right'
  ctx.fillStyle = '#ffffff'
  ctx.font = font(800, 32)
  ctx.fillText('COMPROBANTE DE PAGO', W - PAD, 100)
  ctx.fillStyle = '#fecaca'
  ctx.font = font(600, 28)
  ctx.fillText(`Aguinaldo ${c.anio}`, W - PAD, 142)
  ctx.textAlign = 'left'

  // Datos del empleado
  let y = 290
  const dato = (etiqueta, valor, col) => {
    const cx = col === 0 ? PAD : W / 2 + 20
    ctx.fillStyle = '#6b7280'
    ctx.font = font(500, 20)
    ctx.fillText(etiqueta.toUpperCase(), cx, y)
    ctx.fillStyle = '#111827'
    ctx.font = font(600, 28)
    ctx.fillText(valor, cx, y + 38, W / 2 - PAD - 20)
  }
  dato('Empleado', c.empleado.nombre, 0)
  dato('Fecha de pago', fmtFecha(c.fechaPago), 1)
  y += 95
  dato('Fecha de ingreso', fmtFecha(c.empleado.fecha_ingreso), 0)
  dato('Tipo de pago', c.empleado.tipo_pago === 'quincenal' ? 'Quincenal' : 'Semanal (por horas)', 1)
  y += 95
  dato('Período del aguinaldo', `${fmtCorta(c.desde)} al ${fmtCorta(c.hasta)}`, 0)
  dato('Cuenta desde', fmtFecha(c.inicio), 1)

  // Tabla de salarios por mes
  y += 90
  ctx.fillStyle = '#fef2f2'
  ctx.fillRect(PAD, y, W - PAD * 2, 56)
  ctx.fillStyle = '#7f1d1d'
  ctx.font = font(700, 22)
  ctx.fillText('MES', PAD + 24, y + 36)
  ctx.textAlign = 'right'
  ctx.fillText('SALARIO BRUTO', W - PAD - 24, y + 36)
  ctx.textAlign = 'left'
  y += 56

  const filaH = 52
  c.meses.forEach((m, i) => {
    if (i % 2 === 1) {
      ctx.fillStyle = '#fafafa'
      ctx.fillRect(PAD, y, W - PAD * 2, filaH)
    }
    ctx.fillStyle = m.bruto == null ? '#9ca3af' : '#1f2937'
    ctx.font = font(500, 24)
    ctx.fillText(m.label, PAD + 24, y + 34)
    ctx.textAlign = 'right'
    ctx.fillText(m.bruto == null ? 'No laborado' : fmt(m.bruto), W - PAD - 24, y + 34)
    ctx.textAlign = 'left'
    y += filaH
  })
  ctx.fillStyle = '#e5e7eb'
  ctx.fillRect(PAD, y, W - PAD * 2, 2)

  // Totales
  y += 50
  const total = (etiqueta, valor, grande) => {
    ctx.fillStyle = grande ? '#111827' : '#4b5563'
    ctx.font = font(grande ? 800 : 500, grande ? 32 : 26)
    ctx.fillText(etiqueta, PAD + 24, y)
    ctx.textAlign = 'right'
    ctx.fillStyle = grande ? '#7f1d1d' : '#1f2937'
    ctx.font = font(grande ? 800 : 600, grande ? 40 : 26)
    ctx.fillText(valor, W - PAD - 24, y)
    ctx.textAlign = 'left'
  }
  total('Total de salarios brutos', fmt(c.salarios))
  y += 44
  total('Dividido entre 12 meses', '÷ 12')
  y += 70
  roundRect(ctx, PAD, y - 50, W - PAD * 2, 76, 14)
  ctx.fillStyle = '#fef2f2'
  ctx.fill()
  total('AGUINALDO A PAGAR', fmt(c.aguinaldo), true)

  y += 60
  ctx.fillStyle = '#6b7280'
  ctx.font = font(400, 20)
  ctx.fillText('El aguinaldo no lleva rebajos de CCSS ni de impuesto sobre la renta.', PAD + 24, y)

  // Firmas
  const yFirma = H - 210
  ctx.fillStyle = '#9ca3af'
  ctx.fillRect(PAD, yFirma, 440, 2)
  ctx.fillRect(W - PAD - 440, yFirma, 440, 2)
  ctx.fillStyle = '#374151'
  ctx.font = font(600, 22)
  ctx.textAlign = 'center'
  ctx.fillText('Firma del patrono', PAD + 220, yFirma + 34)
  ctx.fillText('Recibido conforme', W - PAD - 220, yFirma + 34)
  ctx.fillStyle = '#6b7280'
  ctx.font = font(400, 20)
  ctx.fillText(c.empleado.nombre, W - PAD - 220, yFirma + 64, 420)
  ctx.fillText('Cédula: ____________________', W - PAD - 220, yFirma + 94)
  ctx.textAlign = 'left'

  return canvas
}
