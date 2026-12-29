import { useState, useMemo, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import EfectivoTab from './components/EfectivoTab'
import { useCierresDiarios, useGastosOperativos, fetchGastosCaja } from './hooks/useCierresDiarios'
import { PageHeader } from '../../components/ui/PageHeader'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Modal } from '../../components/ui/Modal'
import { FormField, Input, Textarea } from '../../components/ui/FormField'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts'
import {
  Plus, CheckCircle, AlertTriangle, TrendingDown, TrendingUp, DollarSign,
  ClipboardList, LayoutDashboard, ShoppingBag, ChevronDown, ChevronUp, Trash2, Pencil, Search, Wallet
} from 'lucide-react'

const fmt = n => new Intl.NumberFormat('es-CR', { style: 'currency', currency: 'CRC', maximumFractionDigits: 0 }).format(n ?? 0)
const fmtDate = d => d ? new Date(d + 'T00:00:00').toLocaleDateString('es-CR', { weekday: 'long', day: 'numeric', month: 'short' }) : '—'
const fmtShort = d => d ? new Date(d + 'T00:00:00').toLocaleDateString('es-CR', { day: 'numeric', month: 'short' }) : '—'
function localDateStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
}

// Royalty: 6% hasta el 16 ago 2026, 3% desde el 17 ago 2026
const ROYALTY_CUTOFF = '2026-08-17'
function getRoyaltyPct(fechaStr) { return fechaStr >= ROYALTY_CUTOFF ? 0.03 : 0.06 }

const HORAS_SEMANA = 54

// ── Helpers de semana (Lun → Dom) ─────────────────────────────
function getSemanaKey(fechaStr) {
  const d = new Date(fechaStr + 'T00:00:00')
  const dia = d.getDay() // 0=Dom, 1=Lun, …, 6=Sáb
  const desde = dia === 0 ? 6 : dia - 1  // días desde el lunes
  const lunes = new Date(d)
  lunes.setDate(d.getDate() - desde)
  return lunes.toISOString().slice(0, 10)
}

function agruparPorSemana(cierres) {
  const grupos = {}
  cierres.forEach(c => {
    const key = getSemanaKey(c.fecha)
    if (!grupos[key]) grupos[key] = []
    grupos[key].push(c)
  })
  return Object.entries(grupos).sort((a, b) => b[0].localeCompare(a[0]))
}

function fmtSemana(inicioStr) {
  const fin = new Date(inicioStr + 'T00:00:00')
  fin.setDate(fin.getDate() + 6)
  const opts = { day: 'numeric', month: 'short' }
  return `${new Date(inicioStr + 'T00:00:00').toLocaleDateString('es-CR', opts)} — ${fin.toLocaleDateString('es-CR', opts)}`
}

const DENOMINACIONES = [
  { valor: 20000, label: '₡20.000', tipo: 'billete' },
  { valor: 10000, label: '₡10.000', tipo: 'billete' },
  { valor:  5000, label: '₡5.000',  tipo: 'billete' },
  { valor:  2000, label: '₡2.000',  tipo: 'billete' },
  { valor:  1000, label: '₡1.000',  tipo: 'billete' },
  { valor:   500, label: '₡500',    tipo: 'moneda'  },
  { valor:   100, label: '₡100',    tipo: 'moneda'  },
  { valor:    50, label: '₡50',     tipo: 'moneda'  },
  { valor:    25, label: '₡25',     tipo: 'moneda'  },
]

// ── Formulario cierre diario ───────────────────────────────────
function CierreDiarioForm({ inicial, onSubmit, onCancel }) {
  const hoy = localDateStr(new Date())
  const [form, setForm] = useState({
    fecha: hoy, romana: '', facturacion: '', inicio_caja: '', efectivo: '',
    datafono: '', datafono2: '',
    uber: '', sinpe: '', notas: '',
    gastos_caja: 0,
    ...inicial,
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [gastosCajaAuto, setGastosCajaAuto] = useState(0)
  const [showConteo, setShowConteo] = useState(false)
  const [conteo, setConteo] = useState(() => Object.fromEntries(DENOMINACIONES.map(d => [d.valor, ''])))

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const n = k => Number(form[k]) || 0

  const totalConteo = DENOMINACIONES.reduce((s, d) => s + (Number(conteo[d.valor]) || 0) * d.valor, 0)

  function setConteoVal(valor, cantidad) {
    const next = { ...conteo, [valor]: cantidad }
    setConteo(next)
    const total = DENOMINACIONES.reduce((s, d) => s + (Number(next[d.valor]) || 0) * d.valor, 0)
    if (total > 0) setForm(f => ({ ...f, efectivo: String(total) }))
  }

  useEffect(() => {
    let cancelled = false
    fetchGastosCaja(form.fecha).then(total => {
      if (cancelled) return
      setGastosCajaAuto(total)
      if (!inicial?.gastos_caja) setForm(f => ({ ...f, gastos_caja: total }))
    })
    return () => { cancelled = true }
  }, [form.fecha])

  const gastosCaja     = n('gastos_caja')
  const efectivoVentas = n('efectivo') - n('inicio_caja') + gastosCaja
  const totalDatafono  = n('datafono') + n('datafono2')
  const totalCanales   = efectivoVentas + totalDatafono + n('uber') + n('sinpe')
  const diferencia     = n('romana') - totalCanales

  async function handleSubmit(e) {
    e.preventDefault()
    if (!form.romana && !form.efectivo) { setError('Ingresá al menos la romana o un canal.'); return }
    setLoading(true)
    const { error } = await onSubmit({
      fecha: form.fecha,
      romana:      n('romana'),
      facturacion: n('facturacion'),
      inicio_caja: n('inicio_caja'),
      efectivo:    n('efectivo'),
      datafono:    totalDatafono,
      uber:        n('uber'),
      sinpe:       n('sinpe'),
      gastos_caja: gastosCaja,
      notas: form.notas || null,
    })
    setLoading(false)
    if (error) setError(error.message)
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="Fecha">
          <Input type="date" value={form.fecha} onChange={e => set('fecha', e.target.value)} />
        </FormField>
        <FormField label="Romana (₡)">
          <Input type="number" min="0" step="0.01" placeholder="Total romana" value={form.romana} onChange={e => set('romana', e.target.value)} />
        </FormField>
      </div>

      <FormField label="Facturación del sistema (₡)">
        <Input type="number" min="0" step="0.01" placeholder="Lo que dice el sistema de facturación" value={form.facturacion} onChange={e => set('facturacion', e.target.value)} />
      </FormField>

      <div>
        <p className="text-sm font-semibold text-gray-700 mb-2">Canales de pago</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField label="Inicio de caja (₡)">
            <Input type="number" min="0" step="0.01" placeholder="Fondo inicial del día" value={form.inicio_caja} onChange={e => set('inicio_caja', e.target.value)} />
          </FormField>
          <FormField label="Efectivo total en caja (₡)">
            <Input type="number" min="0" step="0.01" placeholder="Conteo final del efectivo" value={form.efectivo} onChange={e => { set('efectivo', e.target.value); setConteo(Object.fromEntries(DENOMINACIONES.map(d => [d.valor, '']))) }} />
            <button type="button" onClick={() => setShowConteo(x => !x)}
              className="mt-1.5 text-xs text-brand-600 hover:text-brand-700 font-medium flex items-center gap-1">
              {showConteo ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
              {showConteo ? 'Ocultar conteo de billetes' : 'Contar billetes y monedas'}
            </button>
            {showConteo && (
              <div className="mt-2 border border-gray-200 rounded-xl overflow-hidden">
                <div className="bg-gray-50 px-3 py-2 border-b border-gray-200">
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Billetes</p>
                </div>
                <div className="p-3 grid grid-cols-1 gap-1.5">
                  {DENOMINACIONES.filter(d => d.tipo === 'billete').map(d => (
                    <div key={d.valor} className="flex items-center gap-2">
                      <span className="w-20 text-sm font-medium text-gray-700 shrink-0">{d.label}</span>
                      <input type="number" min="0" step="1" placeholder="0"
                        value={conteo[d.valor]}
                        onChange={e => setConteoVal(d.valor, e.target.value)}
                        className="w-20 text-sm border border-gray-200 rounded-lg px-2 py-1 text-center focus:outline-none focus:ring-2 focus:ring-brand-400" />
                      <span className="text-xs text-gray-400 min-w-[70px]">
                        {Number(conteo[d.valor]) > 0 ? fmt(Number(conteo[d.valor]) * d.valor) : ''}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="bg-gray-50 px-3 py-2 border-t border-b border-gray-200">
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Monedas</p>
                </div>
                <div className="p-3 grid grid-cols-1 gap-1.5">
                  {DENOMINACIONES.filter(d => d.tipo === 'moneda').map(d => (
                    <div key={d.valor} className="flex items-center gap-2">
                      <span className="w-20 text-sm font-medium text-gray-700 shrink-0">{d.label}</span>
                      <input type="number" min="0" step="1" placeholder="0"
                        value={conteo[d.valor]}
                        onChange={e => setConteoVal(d.valor, e.target.value)}
                        className="w-20 text-sm border border-gray-200 rounded-lg px-2 py-1 text-center focus:outline-none focus:ring-2 focus:ring-brand-400" />
                      <span className="text-xs text-gray-400 min-w-[70px]">
                        {Number(conteo[d.valor]) > 0 ? fmt(Number(conteo[d.valor]) * d.valor) : ''}
                      </span>
                    </div>
                  ))}
                </div>
                {totalConteo > 0 && (
                  <div className="px-3 py-2.5 bg-brand-50 border-t border-brand-100 flex items-center justify-between">
                    <span className="text-sm font-semibold text-brand-700">Total contado</span>
                    <span className="text-base font-bold text-brand-700">{fmt(totalConteo)}</span>
                  </div>
                )}
              </div>
            )}
          </FormField>
          <FormField label="Datafono 1 (₡)">
            <Input type="number" min="0" step="0.01" placeholder="0" value={form.datafono} onChange={e => set('datafono', e.target.value)} />
          </FormField>
          <FormField label={`Datafono 2 (₡)${totalDatafono > 0 ? ` — Total: ${fmt(totalDatafono)}` : ''}`}>
            <Input type="number" min="0" step="0.01" placeholder="0" value={form.datafono2} onChange={e => set('datafono2', e.target.value)} />
          </FormField>
          <FormField label="Uber (₡)">
            <Input type="number" min="0" step="0.01" placeholder="0" value={form.uber} onChange={e => set('uber', e.target.value)} />
          </FormField>
          <FormField label="Sinpe Móvil (₡)">
            <Input type="number" min="0" step="0.01" placeholder="0" value={form.sinpe} onChange={e => set('sinpe', e.target.value)} />
          </FormField>
        </div>

        {gastosCajaAuto > 0 && (
          <div className="flex items-center justify-between bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 text-sm">
            <span className="text-amber-700">
              Gastos pagados en caja hoy (auto): <strong>{fmt(gastosCajaAuto)}</strong>
            </span>
            <span className="text-xs text-amber-600">Se suma al efectivo de ventas</span>
          </div>
        )}

        {(totalCanales > 0 || n('romana') > 0) && (
          <div className={`mt-3 rounded-xl px-4 py-3 space-y-2 ${
            diferencia === 0 ? 'bg-green-50 border border-green-200' :
            diferencia < 0  ? 'bg-green-50 border border-green-200' :
            diferencia < 1000 ? 'bg-yellow-50 border border-yellow-200' :
            'bg-red-50 border border-red-200'
          }`}>
            {(n('inicio_caja') > 0 || gastosCaja > 0) && (
              <p className="text-xs text-gray-500">
                Efectivo ventas: <strong className="text-gray-700">{fmt(efectivoVentas)}</strong>
                <span className="ml-1 text-gray-400">
                  ({fmt(n('efectivo'))} total
                  {n('inicio_caja') > 0 ? ` − ${fmt(n('inicio_caja'))} inicio` : ''}
                  {gastosCaja > 0 ? ` + ${fmt(gastosCaja)} gastos caja` : ''})
                </span>
              </p>
            )}
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-gray-700">
                Total canales: <strong>{fmt(totalCanales)}</strong> · Romana: <strong>{fmt(n('romana'))}</strong>
              </span>
              {diferencia === 0
                ? <span className="flex items-center gap-1 text-green-700 font-semibold text-sm"><CheckCircle size={15} /> Cuadra</span>
                : diferencia < 0
                  ? <span className="flex items-center gap-1 text-green-700 font-semibold text-sm"><CheckCircle size={15} /> Sobrante {fmt(-diferencia)}</span>
                  : <span className="flex items-center gap-1 text-red-700 font-semibold text-sm">
                      <AlertTriangle size={15} /> Faltante {fmt(diferencia)}
                    </span>
              }
            </div>
          </div>
        )}
      </div>

      <FormField label="Notas (opcional)">
        <Textarea value={form.notas} onChange={e => set('notas', e.target.value)} placeholder="Observaciones del día..." />
      </FormField>

      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex justify-end gap-3 pt-1">
        <Button type="button" variant="secondary" onClick={onCancel}>Cancelar</Button>
        <Button type="submit" loading={loading}>Guardar cierre</Button>
      </div>
    </form>
  )
}

// ── Card de un cierre ─────────────────────────────────────────────
function CierreCard({ cierre, onEdit, onDelete }) {
  const [expanded, setExpanded] = useState(false)
  const inicioCaja = Number(cierre.inicio_caja ?? 0)
  const gastosCaja = Number(cierre.gastos_caja ?? 0)
  const efectivoVentas = Number(cierre.efectivo) - inicioCaja + gastosCaja
  const totalCanales = efectivoVentas + Number(cierre.datafono) + Number(cierre.uber) + Number(cierre.sinpe)
  const diferencia = Number(cierre.romana) - totalCanales
  const cuadra = Math.abs(diferencia) < 0.01

  return (
    <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
      <button
        className="w-full flex items-center justify-between px-5 py-3.5 text-left hover:bg-gray-50 transition-colors"
        onClick={() => setExpanded(x => !x)}
      >
        <div className="flex items-center gap-3 flex-wrap">
          <span className="font-semibold text-gray-800 capitalize">{fmtDate(cierre.fecha)}</span>
          <span className="text-sm font-bold text-gray-900">{fmt(cierre.romana)}</span>
          {cuadra
            ? <Badge color="green"><CheckCircle size={11} className="inline mr-1" />Cuadra</Badge>
            : diferencia < 0
              ? <Badge color="green"><CheckCircle size={11} className="inline mr-1" />Sobrante {fmt(-diferencia)}</Badge>
              : <Badge color={diferencia < 5000 ? 'yellow' : 'red'}>
                  <AlertTriangle size={11} className="inline mr-1" />Faltante {fmt(diferencia)}
                </Badge>
          }
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button type="button" onClick={e => { e.stopPropagation(); onEdit(cierre) }} className="p-1.5 hover:bg-gray-100 rounded-lg">
            <Pencil size={13} className="text-gray-400" />
          </button>
          <button type="button" onClick={e => { e.stopPropagation(); onDelete(cierre.id) }} className="p-1.5 hover:bg-red-50 rounded-lg">
            <Trash2 size={13} className="text-red-400" />
          </button>
          {expanded ? <ChevronUp size={15} className="text-gray-400" /> : <ChevronDown size={15} className="text-gray-400" />}
        </div>
      </button>

      {expanded && (
        <div className="border-t border-gray-100 px-5 py-4 bg-gray-50">
          <div className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-500">Romana</span>
              <span className="font-semibold text-gray-800">{fmt(cierre.romana)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Facturación</span>
              <span className="font-semibold text-gray-800">{fmt(cierre.facturacion)}</span>
            </div>
            <div className="col-span-2 border-t border-gray-200 pt-2 mt-1">
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">Canales de pago</p>
            </div>
            {inicioCaja > 0 && (
              <div className="flex justify-between">
                <span className="text-gray-500">Inicio de caja</span>
                <span className="font-medium text-gray-500">{fmt(inicioCaja)}</span>
              </div>
            )}
            {gastosCaja > 0 && (
              <div className="flex justify-between">
                <span className="text-amber-600">Gastos pagados en caja</span>
                <span className="font-medium text-amber-700">+ {fmt(gastosCaja)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-gray-500">Efectivo {inicioCaja > 0 ? '(ventas)' : ''}</span>
              <span className={`font-medium ${efectivoVentas > 0 ? 'text-gray-800' : 'text-gray-300'}`}>
                {inicioCaja > 0 ? `${fmt(efectivoVentas)}` : fmt(cierre.efectivo)}
              </span>
            </div>
            {[['Datafono', cierre.datafono], ['Uber', cierre.uber], ['Sinpe Móvil', cierre.sinpe]].map(([label, val]) => (
              <div key={label} className="flex justify-between">
                <span className="text-gray-500">{label}</span>
                <span className={`font-medium ${Number(val) > 0 ? 'text-gray-800' : 'text-gray-300'}`}>{fmt(val)}</span>
              </div>
            ))}
            <div className="col-span-2 border-t border-gray-200 pt-2 mt-1 flex justify-between">
              <span className="text-gray-600 font-medium">Total canales</span>
              <span className="font-bold text-gray-900">{fmt(totalCanales)}</span>
            </div>
            {!cuadra && (
              <div className="col-span-2 flex justify-between">
                <span className={diferencia > 0 ? 'text-red-600' : 'text-green-600'}>
                  {diferencia > 0 ? 'Faltante' : 'Sobrante'}
                </span>
                <span className={`font-bold ${diferencia > 0 ? 'text-red-700' : 'text-green-700'}`}>{fmt(Math.abs(diferencia))}</span>
              </div>
            )}
          </div>
          {cierre.notas && <p className="text-xs text-gray-400 italic mt-3">{cierre.notas}</p>}
        </div>
      )}
    </div>
  )
}

// ── Tab: Cierres diarios ─────────────────────────────────────────
function CierresTab() {
  const { cierres, loading, guardarCierre, eliminarCierre } = useCierresDiarios()
  const [showForm, setShowForm] = useState(false)
  const [editando, setEditando] = useState(null)

  const grupos = useMemo(() => agruparPorSemana(cierres), [cierres])

  async function handleGuardar(data) {
    const { error } = await guardarCierre(data)
    if (!error) { setShowForm(false); setEditando(null) }
    return { error }
  }

  async function handleDelete(id) {
    if (!confirm('¿Eliminar este cierre?')) return
    await eliminarCierre(id)
  }

  return (
    <>
      <div className="flex justify-end mb-4">
        <Button onClick={() => setShowForm(true)}><Plus size={15} /> Registrar cierre del día</Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><div className="w-8 h-8 border-4 border-brand-600 border-t-transparent rounded-full animate-spin" /></div>
      ) : cierres.length === 0 ? (
        <div className="text-center py-16 text-gray-400 border border-dashed border-gray-200 rounded-xl">
          No hay cierres registrados. Comenzá agregando el cierre de hoy.
        </div>
      ) : (
        <div className="space-y-6">
          {grupos.map(([semana, dias]) => {
            const totalRomana = dias.reduce((s, c) => s + Number(c.romana), 0)
            const royalty = dias.reduce((s, c) => s + Number(c.romana) * getRoyaltyPct(c.fecha), 0)
            return (
              <div key={semana}>
                <div className="flex items-center justify-between mb-2 px-1">
                  <p className="text-sm font-semibold text-gray-600">{fmtSemana(semana)}</p>
                  <div className="flex items-center gap-4 text-sm">
                    <span className="text-gray-500">Romana semanal: <strong className="text-gray-800">{fmt(totalRomana)}</strong></span>
                    <span className="text-orange-600 font-semibold">Royalty: {fmt(royalty)}</span>
                  </div>
                </div>
                <div className="space-y-2">
                  {dias.map(c => (
                    <CierreCard
                      key={c.id}
                      cierre={c}
                      onEdit={setEditando}
                      onDelete={handleDelete}
                    />
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      )}

      <Modal open={showForm} onClose={() => setShowForm(false)} title="Registrar cierre del día" size="lg">
        <CierreDiarioForm onSubmit={handleGuardar} onCancel={() => setShowForm(false)} />
      </Modal>

      {editando && (
        <Modal open onClose={() => setEditando(null)} title={`Editar cierre — ${fmtShort(editando.fecha)}`} size="lg">
          <CierreDiarioForm
            inicial={editando}
            onSubmit={handleGuardar}
            onCancel={() => setEditando(null)}
          />
        </Modal>
      )}
    </>
  )
}

// ── Tab: Gastos ──────────────────────────────────────────────────
function GastoForm({ onSubmit, onCancel }) {
  const hoy = localDateStr(new Date())
  const [form, setForm] = useState({ fecha: hoy, proveedor: '', descripcion: '', monto: '', numero_factura: '', pagado_desde_caja: false })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    if (!form.descripcion.trim()) { setError('La descripción es requerida.'); return }
    if (!form.monto || Number(form.monto) <= 0) { setError('Ingresá un monto válido.'); return }
    setLoading(true)
    const { error } = await onSubmit({
      fecha: form.fecha,
      proveedor: form.proveedor.trim() || null,
      descripcion: form.descripcion.trim(),
      monto: Number(form.monto),
      numero_factura: form.numero_factura.trim() || null,
      pagado_desde_caja: form.pagado_desde_caja,
    })
    setLoading(false)
    if (error) setError(error.message)
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="Fecha">
          <Input type="date" value={form.fecha} onChange={e => setForm(f => ({ ...f, fecha: e.target.value }))} />
        </FormField>
        <FormField label="Monto (₡)">
          <Input type="number" min="0" step="0.01" placeholder="0" value={form.monto}
            onChange={e => setForm(f => ({ ...f, monto: e.target.value }))} />
        </FormField>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="Proveedor (opcional)">
          <Input value={form.proveedor} onChange={e => setForm(f => ({ ...f, proveedor: e.target.value }))} placeholder="A quién se le pagó" />
        </FormField>
        <FormField label="N° Factura (opcional)">
          <Input value={form.numero_factura} onChange={e => setForm(f => ({ ...f, numero_factura: e.target.value }))} placeholder="Número de factura" />
        </FormField>
      </div>
      <FormField label="Descripción">
        <Input value={form.descripcion} onChange={e => setForm(f => ({ ...f, descripcion: e.target.value }))} placeholder="Qué se compró o pagó" />
      </FormField>
      <div className="flex items-center gap-2 pt-1">
        <input
          type="checkbox"
          id="pagado_caja"
          checked={form.pagado_desde_caja}
          onChange={e => setForm(f => ({ ...f, pagado_desde_caja: e.target.checked }))}
          className="w-4 h-4 rounded border-gray-300 text-brand-600 cursor-pointer"
        />
        <label htmlFor="pagado_caja" className="text-sm text-gray-700 cursor-pointer select-none">
          Se pagó desde la caja del local
        </label>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex justify-end gap-3 pt-1">
        <Button type="button" variant="secondary" onClick={onCancel}>Cancelar</Button>
        <Button type="submit" loading={loading}>Registrar gasto</Button>
      </div>
    </form>
  )
}

function GastosTab() {
  const { gastos, loading, crearGasto, eliminarGasto } = useGastosOperativos()
  const [showForm, setShowForm]   = useState(false)
  const [busqueda, setBusqueda]   = useState('')

  const gastosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    if (!q) return gastos
    return gastos.filter(g =>
      g.proveedor?.toLowerCase().includes(q) ||
      g.descripcion?.toLowerCase().includes(q) ||
      g.numero_factura?.toLowerCase().includes(q) ||
      g.fecha?.includes(q)
    )
  }, [gastos, busqueda])

  const totalFiltrado = useMemo(() => gastosFiltrados.reduce((s, g) => s + Number(g.monto), 0), [gastosFiltrados])
  const totalGeneral  = useMemo(() => gastos.reduce((s, g) => s + Number(g.monto), 0), [gastos])

  async function handleDelete(id) {
    if (!confirm('¿Eliminar este gasto?')) return
    await eliminarGasto(id)
  }

  return (
    <>
      <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={busqueda}
            onChange={e => setBusqueda(e.target.value)}
            placeholder="Buscar por proveedor, descripción, factura o fecha..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-gray-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-brand-400 placeholder:text-gray-400"
          />
          {busqueda && (
            <button onClick={() => setBusqueda('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs font-medium">
              ×
            </button>
          )}
        </div>
        <Button onClick={() => setShowForm(true)}><Plus size={15} /> Registrar gasto</Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><div className="w-8 h-8 border-4 border-brand-600 border-t-transparent rounded-full animate-spin" /></div>
      ) : gastos.length === 0 ? (
        <div className="text-center py-16 text-gray-400 border border-dashed border-gray-200 rounded-xl">
          No hay gastos registrados.
        </div>
      ) : (
        <>
          {busqueda && (
            <p className="text-xs text-gray-400 mb-2">
              {gastosFiltrados.length} resultado{gastosFiltrados.length !== 1 ? 's' : ''} para "{busqueda}"
            </p>
          )}
          <div className="bg-white border border-gray-200 rounded-xl overflow-hidden mb-4">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold text-gray-500">Fecha</th>
                  <th className="text-left px-4 py-3 font-semibold text-gray-500">Proveedor</th>
                  <th className="text-left px-4 py-3 font-semibold text-gray-500">Descripción</th>
                  <th className="text-left px-4 py-3 font-semibold text-gray-500">N° Factura</th>
                  <th className="text-right px-4 py-3 font-semibold text-gray-500">Monto</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {gastosFiltrados.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-gray-400">
                      Ningún gasto coincide con "{busqueda}"
                    </td>
                  </tr>
                ) : gastosFiltrados.map(g => (
                  <tr key={g.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{fmtShort(g.fecha)}</td>
                    <td className="px-4 py-3 text-gray-600">{g.proveedor || <span className="text-gray-300">—</span>}</td>
                    <td className="px-4 py-3 text-gray-800">
                      {g.descripcion}
                      {g.pagado_desde_caja && (
                        <span className="ml-2 inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-amber-100 text-amber-700">caja</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-500">{g.numero_factura || <span className="text-gray-300">—</span>}</td>
                    <td className="px-4 py-3 text-right font-semibold text-red-600">{fmt(g.monto)}</td>
                    <td className="px-4 py-3">
                      <button onClick={() => handleDelete(g.id)} className="p-1.5 hover:bg-red-50 rounded-lg transition-colors">
                        <Trash2 size={14} className="text-red-400" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-gray-200 bg-gray-50">
                <tr>
                  <td colSpan={4} className="px-4 py-3 text-sm font-semibold text-gray-600">
                    {busqueda ? `Total filtrado` : 'Total gastos'}
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-red-700">{fmt(totalFiltrado)}</td>
                  <td />
                </tr>
                {busqueda && totalFiltrado !== totalGeneral && (
                  <tr>
                    <td colSpan={4} className="px-4 py-1.5 text-xs text-gray-400">Total general (todos los gastos)</td>
                    <td className="px-4 py-1.5 text-right text-xs text-gray-400">{fmt(totalGeneral)}</td>
                    <td />
                  </tr>
                )}
              </tfoot>
            </table>
          </div>
        </>
      )}

      <Modal open={showForm} onClose={() => setShowForm(false)} title="Registrar gasto">
        <GastoForm
          onSubmit={async data => {
            const { error } = await crearGasto(data)
            if (!error) setShowForm(false)
            return { error }
          }}
          onCancel={() => setShowForm(false)}
        />
      </Modal>
    </>
  )
}

// ── Tab: Dashboard ──────────────────────────────────────────────────
function DashboardTab() {
  const [periodo, setPeriodo] = useState('semana')
  const hoy = new Date()
  const [desdeCustom, setDesdeCustom] = useState(localDateStr(new Date(hoy.getFullYear(), hoy.getMonth(), 1)))
  const [hastaCustom, setHastaCustom] = useState(localDateStr(hoy))

  const { desde, hasta } = useMemo(() => {
    if (periodo === 'personalizado') return { desde: desdeCustom, hasta: hastaCustom }
    const hasta = localDateStr(hoy)
    let d = new Date(hoy)
    if (periodo === 'semana') d.setDate(d.getDate() - 6)
    else if (periodo === 'mes') d = new Date(hoy.getFullYear(), hoy.getMonth(), 1)
    else d = new Date(hoy.getFullYear(), 0, 1)
    return { desde: localDateStr(d), hasta }
  }, [periodo, desdeCustom, hastaCustom])

  const { cierres, loading: loadCierres } = useCierresDiarios({ desde, hasta })
  const { gastos, loading: loadGastos }   = useGastosOperativos({ desde, hasta })
  const { cierres: todosCierres, loading: loadRoyalty } = useCierresDiarios()

  const totalRomana  = useMemo(() => cierres.reduce((s, c) => s + Number(c.romana), 0), [cierres])
  const totalCanales = useMemo(() => cierres.reduce((s, c) => {
    const efVentas = Number(c.efectivo) - Number(c.inicio_caja ?? 0) + Number(c.gastos_caja ?? 0)
    return s + efVentas + Number(c.datafono) + Number(c.uber) + Number(c.sinpe)
  }, 0), [cierres])
  const totalGastos  = useMemo(() => gastos.reduce((s, g) => s + Number(g.monto), 0), [gastos])
  const royalty      = useMemo(() => cierres.reduce((s, c) => s + Number(c.romana) * getRoyaltyPct(c.fecha), 0), [cierres])
  const neto         = totalCanales - royalty - totalGastos

  const gruposRoyalty = useMemo(() => agruparPorSemana(todosCierres), [todosCierres])

  const chartData = useMemo(() => {
    const byDay = {}
    cierres.forEach(c => {
      const efVentas = Number(c.efectivo) - Number(c.inicio_caja ?? 0) + Number(c.gastos_caja ?? 0)
      byDay[c.fecha] = { fecha: fmtShort(c.fecha), Ingresos: efVentas + Number(c.datafono) + Number(c.uber) + Number(c.sinpe) }
    })
    gastos.forEach(g => {
      if (!byDay[g.fecha]) byDay[g.fecha] = { fecha: fmtShort(g.fecha), Ingresos: 0 }
      byDay[g.fecha].Gastos = (byDay[g.fecha].Gastos ?? 0) + Number(g.monto)
    })
    return Object.entries(byDay).sort(([a], [b]) => a.localeCompare(b)).map(([, v]) => v)
  }, [cierres, gastos])

  const loading = loadCierres || loadGastos

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 mb-6">
        {[['semana', 'Últimos 7 días'], ['mes', 'Este mes'], ['año', 'Este año'], ['personalizado', 'Rango personalizado']].map(([id, label]) => (
          <button key={id} onClick={() => setPeriodo(id)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${periodo === id ? 'bg-brand-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
            {label}
          </button>
        ))}
        {periodo === 'personalizado' && (
          <div className="flex items-center gap-2 ml-1">
            <input type="date" value={desdeCustom} onChange={e => setDesdeCustom(e.target.value)}
              className="text-sm border border-gray-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-brand-400" />
            <span className="text-sm text-gray-400">→</span>
            <input type="date" value={hastaCustom} onChange={e => setHastaCustom(e.target.value)}
              className="text-sm border border-gray-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-brand-400" />
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><div className="w-8 h-8 border-4 border-brand-600 border-t-transparent rounded-full animate-spin" /></div>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            {[
              { label: 'Ingresos reales', value: fmt(totalCanales), icon: TrendingUp, color: 'green',
                subtitle: 'Suma de canales de pago' },
              { label: 'Royalty franquiciador', value: fmt(royalty), icon: ShoppingBag, color: 'orange',
                subtitle: `Sobre romana ${fmt(totalRomana)}` },
              { label: 'Gastos operativos', value: fmt(totalGastos), icon: TrendingDown, color: 'red' },
              { label: 'Ganancia neta', value: fmt(neto), icon: DollarSign, color: neto >= 0 ? 'blue' : 'orange',
                subtitle: 'Canales − royalty − gastos' },
            ].map(({ label, value, icon: Icon, color, subtitle }) => {
              const cls = { green: 'bg-green-50 border-green-100 text-green-700', red: 'bg-red-50 border-red-100 text-red-700', blue: 'bg-blue-50 border-blue-100 text-blue-700', orange: 'bg-orange-50 border-orange-100 text-orange-700' }[color]
              return (
                <div key={label} className={`rounded-xl border p-4 ${cls}`}>
                  <div className="flex items-center gap-2 mb-2 opacity-70">
                    <Icon size={15} />
                    <span className="text-xs font-semibold uppercase tracking-wide">{label}</span>
                  </div>
                  <p className="text-xl font-bold">{value}</p>
                  {subtitle && <p className="text-xs opacity-60 mt-1">{subtitle}</p>}
                </div>
              )
            })}
          </div>

          {chartData.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 p-5 mb-6">
              <p className="text-sm font-semibold text-gray-700 mb-4">Ingresos reales vs Gastos por día</p>
              <ResponsiveContainer width="100%" height={230}>
                <BarChart data={chartData} barSize={16}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="fecha" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={v => `₡${(v / 1000).toFixed(0)}k`} />
                  <Tooltip formatter={v => fmt(v)} />
                  <Legend />
                  <Bar dataKey="Ingresos" fill="#22c55e" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Gastos" fill="#ef4444" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </>
      )}

      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <p className="text-sm font-semibold text-gray-700 mb-1">Royalty semanal por romana</p>
        <p className="text-xs text-gray-400 mb-3">Todas las semanas · Lunes a domingo · 6% hasta 16 ago, 3% desde 17 ago 2026</p>
        {loadRoyalty ? (
          <div className="flex justify-center py-6"><div className="w-6 h-6 border-4 border-brand-600 border-t-transparent rounded-full animate-spin" /></div>
        ) : gruposRoyalty.length === 0 ? (
          <p className="text-sm text-gray-400 text-center py-4">Sin cierres registrados.</p>
        ) : (
          <div className="space-y-0 divide-y divide-gray-100">
            {gruposRoyalty.map(([semana, dias]) => {
              const romana = dias.reduce((s, c) => s + Number(c.romana), 0)
              const royaltyRow = dias.reduce((s, c) => s + Number(c.romana) * getRoyaltyPct(c.fecha), 0)
              return (
                <div key={semana} className="flex justify-between items-center py-2.5">
                  <span className="text-sm text-gray-600">{fmtSemana(semana)}</span>
                  <div className="flex gap-6 text-sm shrink-0">
                    <span className="text-gray-500">Romana: <strong className="text-gray-800">{fmt(romana)}</strong></span>
                    <span className="text-orange-700 font-semibold w-28 text-right">Royalty: {fmt(royaltyRow)}</span>
                  </div>
                </div>
              )
            })}
            <div className="flex justify-between items-center pt-3">
              <span className="text-sm font-semibold text-gray-700">Total</span>
              <span className="text-sm font-bold text-orange-700">
                {fmt(gruposRoyalty.reduce((s, [, dias]) => s + dias.reduce((ss, c) => ss + Number(c.romana) * getRoyaltyPct(c.fecha), 0), 0))}
              </span>
            </div>
          </div>
        )}
      </div>
    </>
  )
}

// ── Página principal ──────────────────────────────────────────────────
const TABS = [
  { id: 'dashboard', label: 'Dashboard',      icon: LayoutDashboard },
  { id: 'cierres',   label: 'Cierres diarios', icon: ClipboardList },
  { id: 'gastos',    label: 'Gastos',           icon: TrendingDown },
  { id: 'efectivo',  label: 'Efectivo',         icon: Wallet },
]

export default function FinanzasPage() {
  const [params, setParams] = useSearchParams()
  const tab = TABS.some(t => t.id === params.get('tab')) ? params.get('tab') : 'dashboard'
  const setTab = id => setParams(id === 'dashboard' ? {} : { tab: id }, { replace: true })
  return (
    <div className="p-4 sm:p-6">
      <PageHeader title="Finanzas" subtitle="Cierres diarios, romana, canales y gastos" />
      <div className="flex gap-1 mb-6 bg-gray-100 p-1 rounded-xl overflow-x-auto">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button key={id} onClick={() => setTab(id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${tab === id ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>
            <Icon size={15} />{label}
          </button>
        ))}
      </div>
      {tab === 'dashboard' && <DashboardTab />}
      {tab === 'cierres'   && <CierresTab />}
      {tab === 'gastos'    && <GastosTab />}
      {tab === 'efectivo'  && <EfectivoTab />}
    </div>
  )
}
