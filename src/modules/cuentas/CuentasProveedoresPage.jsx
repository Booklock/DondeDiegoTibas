import { useEffect, useMemo, useState } from 'react'
import { supabase, fetchAll } from '../../lib/supabase'
import {
  PROVEEDORES_CUENTA, etiquetaSemana, fechaLocal, lunesDe, semanasProveedor,
} from '../../lib/saldos'
import { PageHeader } from '../../components/ui/PageHeader'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { FormField, Input } from '../../components/ui/FormField'
import { Plus, ChevronDown, ChevronUp, Trash2, CheckCircle, HandCoins } from 'lucide-react'

const fmt = n => new Intl.NumberFormat('es-CR', { style: 'currency', currency: 'CRC', maximumFractionDigits: 0 }).format(n ?? 0)
const fmtDia = d => mayus(new Date(d + 'T00:00:00').toLocaleDateString('es-CR', { weekday: 'short', day: 'numeric', month: 'short' }))
function mayus(t) { return t.charAt(0).toUpperCase() + t.slice(1) }

function PedidoForm({ proveedorInicial, onGuardar, onCancelar }) {
  const [proveedor, setProveedor] = useState(proveedorInicial)
  const [fecha, setFecha] = useState(fechaLocal())
  const [monto, setMonto] = useState('')
  const [notas, setNotas] = useState('')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  async function enviar(e) {
    e.preventDefault()
    const n = Number(monto)
    if (!n || n <= 0) { setError('Ingresá el costo del pedido.'); return }
    if (!fecha) { setError('Elegí la fecha.'); return }
    setGuardando(true)
    const err = await onGuardar({ proveedor, fecha, semana: lunesDe(fecha), tipo: 'pedido', monto: n, notas: notas.trim() || null })
    setGuardando(false)
    if (err) setError(err)
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <FormField label="Proveedor">
        <div className="flex gap-2">
          {PROVEEDORES_CUENTA.map(p => (
            <button key={p} type="button" onClick={() => setProveedor(p)}
              className={`flex-1 py-2 rounded-lg text-sm font-medium border ${proveedor === p ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-700 border-gray-300'}`}>
              {p}
            </button>
          ))}
        </div>
      </FormField>
      <FormField label="Costo del pedido (₡)">
        <Input type="number" min="0" step="1" inputMode="numeric" autoFocus value={monto} onChange={e => setMonto(e.target.value)} placeholder="0" />
      </FormField>
      <FormField label="Fecha">
        <Input type="date" value={fecha} onChange={e => setFecha(e.target.value)} />
      </FormField>
      {fecha && <p className="text-xs text-gray-500 -mt-2">Semana: {etiquetaSemana(lunesDe(fecha))}</p>}
      <FormField label="Notas">
        <Input value={notas} onChange={e => setNotas(e.target.value)} placeholder="Ej: 40 kg posta, factura 123" />
      </FormField>
      {error && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onCancelar}>Cancelar</Button>
        <Button type="submit" loading={guardando}>Guardar pedido</Button>
      </div>
    </form>
  )
}

function PagoForm({ proveedor, semana, onGuardar, onCancelar }) {
  const [monto, setMonto] = useState(String(Math.round(semana.saldo)))
  const [fecha, setFecha] = useState(fechaLocal())
  const [notas, setNotas] = useState('')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  async function enviar(e) {
    e.preventDefault()
    const n = Number(monto)
    if (!n || n <= 0) { setError('Ingresá el monto pagado.'); return }
    if (n > semana.saldo + 0.5) { setError(`El pago no puede ser mayor al saldo de la semana (${fmt(semana.saldo)}).`); return }
    setGuardando(true)
    const err = await onGuardar({ proveedor, fecha, semana: semana.semana, tipo: 'pago', monto: n, notas: notas.trim() || null })
    setGuardando(false)
    if (err) setError(err)
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <div className="bg-gray-50 rounded-xl p-3 text-sm space-y-0.5">
        <p className="text-gray-600">{proveedor} · semana {etiquetaSemana(semana.semana)}</p>
        <p>Pedidos {fmt(semana.pedidos)} · Pagado {fmt(semana.pagado)}</p>
        <p className="font-semibold text-gray-900">Saldo {fmt(semana.saldo)}</p>
      </div>
      <FormField label="Monto pagado (₡)">
        <Input type="number" min="0" step="1" inputMode="numeric" value={monto} onChange={e => setMonto(e.target.value)} />
      </FormField>
      <button type="button" onClick={() => setMonto(String(Math.round(semana.saldo)))}
        className="text-xs px-2.5 py-1 rounded-full border border-gray-200 hover:bg-gray-50 -mt-2">Pagar todo ({fmt(semana.saldo)})</button>
      <FormField label="Fecha de pago">
        <Input type="date" value={fecha} onChange={e => setFecha(e.target.value)} />
      </FormField>
      <FormField label="Notas">
        <Input value={notas} onChange={e => setNotas(e.target.value)} placeholder="Ej: SINPE, transferencia" />
      </FormField>
      {error && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onCancelar}>Cancelar</Button>
        <Button type="submit" loading={guardando}>Registrar pago</Button>
      </div>
    </form>
  )
}

function SemanaCard({ semana, actual, onPagar, onEliminar }) {
  const [abierta, setAbierta] = useState(actual)
  const pagada = semana.saldo <= 0.5
  const parcial = !pagada && semana.pagado > 0
  return (
    <div className={`bg-white border rounded-xl ${pagada ? 'border-gray-100' : 'border-gray-200'}`}>
      <div className="flex items-center gap-3 px-4 py-3">
        <button onClick={() => setAbierta(a => !a)} className="flex-1 min-w-0 text-left">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="font-medium text-gray-900">{etiquetaSemana(semana.semana)}</p>
            {actual && <span className="text-xs bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full">Semana actual</span>}
            {pagada
              ? <span className="text-xs bg-green-50 text-green-700 px-2 py-0.5 rounded-full inline-flex items-center gap-1"><CheckCircle size={11} /> Pagada</span>
              : parcial
                ? <span className="text-xs bg-amber-50 text-amber-700 px-2 py-0.5 rounded-full">Pago parcial</span>
                : <span className="text-xs bg-red-50 text-red-600 px-2 py-0.5 rounded-full">Pendiente</span>}
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            Pedidos {fmt(semana.pedidos)}{semana.pagado > 0 && <> · Pagado {fmt(semana.pagado)}</>}
          </p>
        </button>
        <div className="text-right shrink-0">
          <p className={`font-bold ${pagada ? 'text-gray-400' : 'text-gray-900'}`}>{fmt(Math.max(0, semana.saldo))}</p>
          <p className="text-[11px] text-gray-400">saldo</p>
        </div>
        {!pagada && (
          <Button size="sm" variant="secondary" onClick={() => onPagar(semana)}><HandCoins size={14} /> Pagar</Button>
        )}
        <button onClick={() => setAbierta(a => !a)} className="p-1 text-gray-400" aria-label="Ver detalle">
          {abierta ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
      </div>
      {abierta && (
        <ul className="border-t border-gray-100 px-4 py-2 space-y-1">
          {semana.movimientos.map(m => (
            <li key={m.id} className="flex items-center gap-2 text-sm">
              <span className="text-gray-500 w-24 shrink-0">{fmtDia(m.fecha)}</span>
              <span className={`w-14 shrink-0 text-xs ${m.tipo === 'pago' ? 'text-green-700' : 'text-gray-500'}`}>{m.tipo === 'pago' ? 'Pago' : 'Pedido'}</span>
              <span className={`font-semibold ${m.tipo === 'pago' ? 'text-green-700' : 'text-gray-900'}`}>{m.tipo === 'pago' ? '−' : ''}{fmt(m.monto)}</span>
              {m.notas && <span className="text-xs text-gray-400 truncate">{m.notas}</span>}
              <button onClick={() => onEliminar(m)} className="ml-auto p-1 text-gray-300 hover:text-red-600 rounded" aria-label="Eliminar">
                <Trash2 size={13} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default function CuentasProveedoresPage() {
  const [movs, setMovs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [proveedor, setProveedor] = useState(PROVEEDORES_CUENTA[0])
  const [verPagadas, setVerPagadas] = useState(false)
  const [modalPedido, setModalPedido] = useState(false)
  const [pagoSemana, setPagoSemana] = useState(null)

  async function cargar() {
    const { data, error: err } = await fetchAll(() =>
      supabase.from('cuenta_proveedor_movimientos').select('*').order('fecha').order('created_at').order('id'))
    setError(err ? `No se pudieron cargar las cuentas: ${err.message}` : '')
    setMovs(data ?? [])
    setLoading(false)
  }
  useEffect(() => { cargar() }, [])

  const porProveedor = useMemo(() => Object.fromEntries(PROVEEDORES_CUENTA.map(p => {
    const semanas = semanasProveedor(movs, p)
    return [p, { semanas, saldo: semanas.reduce((s, w) => s + Math.max(0, w.saldo), 0) }]
  })), [movs])

  const lunesActual = lunesDe(fechaLocal())
  const { semanas } = porProveedor[proveedor]
  const visibles = semanas.filter(w => verPagadas || w.saldo > 0.5 || w.semana === lunesActual)
  const ocultas = semanas.length - visibles.length

  async function guardar(mov) {
    const { error: err } = await supabase.from('cuenta_proveedor_movimientos').insert(mov)
    if (err) return `No se pudo guardar: ${err.message}`
    setModalPedido(false)
    setPagoSemana(null)
    setProveedor(mov.proveedor)
    cargar()
    return null
  }

  async function eliminar(m) {
    if (!confirm(`¿Eliminar este ${m.tipo} de ${fmt(m.monto)}?`)) return
    const { error: err } = await supabase.from('cuenta_proveedor_movimientos').delete().eq('id', m.id)
    if (err) setError(`No se pudo eliminar: ${err.message}`)
    cargar()
  }

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto">
      <PageHeader title="Registro de pedidos" subtitle="Costo diario de pedidos y cuenta semanal con Diego y Tavo"
        action={<Button onClick={() => setModalPedido(true)}><Plus size={15} /> Registrar pedido</Button>} />

      <div className="grid grid-cols-2 gap-3 mb-5">
        {PROVEEDORES_CUENTA.map(p => (
          <button key={p} onClick={() => setProveedor(p)}
            className={`text-left bg-white border rounded-xl p-4 transition-colors ${proveedor === p ? 'border-brand-500 ring-1 ring-brand-500' : 'border-gray-200 hover:border-gray-300'}`}>
            <p className="text-sm text-gray-500">Cuenta con {p}</p>
            <p className={`text-2xl font-bold mt-0.5 ${porProveedor[p].saldo > 0 ? 'text-red-600' : 'text-gray-900'}`}>{fmt(porProveedor[p].saldo)}</p>
            <p className="text-xs text-gray-400 mt-0.5">
              {porProveedor[p].semanas.filter(w => w.saldo > 0.5).length} semana(s) pendiente(s)
            </p>
          </button>
        ))}
      </div>

      {error && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-4">{error}</p>}

      <div className="flex items-center justify-between mb-2">
        <h2 className="text-sm font-semibold text-gray-700">Semanas de {proveedor}</h2>
        {(ocultas > 0 || verPagadas) && (
          <button onClick={() => setVerPagadas(v => !v)} className="text-xs text-brand-700 font-medium hover:underline">
            {verPagadas ? 'Ocultar pagadas' : `Ver pagadas (${ocultas})`}
          </button>
        )}
      </div>

      {loading ? (
        <p className="text-sm text-gray-400 py-8 text-center">Cargando…</p>
      ) : visibles.length === 0 ? (
        <p className="text-sm text-gray-400 py-8 text-center">No hay pedidos registrados con {proveedor}.</p>
      ) : (
        <div className="space-y-2">
          {visibles.map(w => (
            <SemanaCard key={`${proveedor}-${w.semana}`} semana={w} actual={w.semana === lunesActual}
              onPagar={setPagoSemana} onEliminar={eliminar} />
          ))}
        </div>
      )}

      <Modal open={modalPedido} onClose={() => setModalPedido(false)} size="sm" title="Registrar pedido">
        {modalPedido && <PedidoForm proveedorInicial={proveedor} onGuardar={guardar} onCancelar={() => setModalPedido(false)} />}
      </Modal>
      <Modal open={!!pagoSemana} onClose={() => setPagoSemana(null)} size="sm" title={`Pago a ${proveedor}`}>
        {pagoSemana && <PagoForm proveedor={proveedor} semana={pagoSemana} onGuardar={guardar} onCancelar={() => setPagoSemana(null)} />}
      </Modal>
    </div>
  )
}
