import { useEffect, useMemo, useState } from 'react'
import { supabase, fetchAll } from '../../../lib/supabase'
import { fechaLocal, resumenEfectivo } from '../../../lib/saldos'
import { Button } from '../../../components/ui/Button'
import { Modal } from '../../../components/ui/Modal'
import { FormField, Input } from '../../../components/ui/FormField'
import { Banknote, Landmark, ArrowDownCircle, ArrowUpCircle, Trash2, Wallet } from 'lucide-react'

const fmt = n => new Intl.NumberFormat('es-CR', { style: 'currency', currency: 'CRC', maximumFractionDigits: 0 }).format(n ?? 0)
const fmtDia = d => mayus(new Date(d + 'T00:00:00').toLocaleDateString('es-CR', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' }))
function mayus(t) { return t.charAt(0).toUpperCase() + t.slice(1) }

function MovimientoForm({ tipo, saldo, onGuardar, onCancelar }) {
  const esDeposito = tipo === 'deposito'
  const [fecha, setFecha] = useState(fechaLocal())
  const [monto, setMonto] = useState(esDeposito && saldo > 0 ? String(Math.round(saldo)) : '')
  const [notas, setNotas] = useState('')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  async function enviar(e) {
    e.preventDefault()
    const n = Number(monto)
    if (!n || n <= 0) { setError('Ingresá un monto mayor a cero.'); return }
    if (esDeposito && n > saldo + 0.5) { setError(`No podés depositar más de lo que hay sin depositar (${fmt(saldo)}).`); return }
    if (!fecha) { setError('Elegí la fecha.'); return }
    setGuardando(true)
    const err = await onGuardar({ tipo, fecha, monto: n, notas: notas.trim() || null })
    setGuardando(false)
    if (err) setError(err)
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      {esDeposito && (
        <div className="bg-gray-50 rounded-xl p-3 text-sm text-gray-600">
          Sin depositar: <span className="font-semibold text-gray-900">{fmt(saldo)}</span>
        </div>
      )}
      <FormField label="Monto (₡)">
        <Input type="number" min="0" step="1" inputMode="numeric" autoFocus value={monto}
          onChange={e => setMonto(e.target.value)} placeholder="0" />
      </FormField>
      {esDeposito && saldo > 0 && (
        <div className="flex gap-2 -mt-2">
          <button type="button" onClick={() => setMonto(String(Math.round(saldo)))}
            className="text-xs px-2.5 py-1 rounded-full border border-gray-200 hover:bg-gray-50">Todo ({fmt(saldo)})</button>
          <button type="button" onClick={() => setMonto(String(Math.round(saldo / 2)))}
            className="text-xs px-2.5 py-1 rounded-full border border-gray-200 hover:bg-gray-50">La mitad</button>
        </div>
      )}
      <FormField label="Fecha">
        <Input type="date" value={fecha} onChange={e => setFecha(e.target.value)} />
      </FormField>
      <FormField label="Notas">
        <Input value={notas} onChange={e => setNotas(e.target.value)}
          placeholder={esDeposito ? 'Ej: Depósito BN, comprobante 12345' : 'Ej: Retiro al cierre'} />
      </FormField>
      {error && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onCancelar}>Cancelar</Button>
        <Button type="submit" loading={guardando}>{esDeposito ? 'Registrar depósito' : 'Registrar retiro'}</Button>
      </div>
    </form>
  )
}

export default function EfectivoTab() {
  const [movs, setMovs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [modal, setModal] = useState(null) // 'retiro' | 'deposito' | null

  async function cargar() {
    const { data, error: err } = await fetchAll(() =>
      supabase.from('efectivo_movimientos').select('*').order('fecha', { ascending: false }).order('created_at', { ascending: false }).order('id'))
    setError(err ? `No se pudo cargar el efectivo: ${err.message}` : '')
    setMovs(data ?? [])
    setLoading(false)
  }
  useEffect(() => { cargar() }, [])

  const resumen = useMemo(() => resumenEfectivo(movs), [movs])

  const dias = useMemo(() => {
    const map = new Map()
    for (const m of movs) {
      if (!map.has(m.fecha)) map.set(m.fecha, { fecha: m.fecha, retiros: 0, depositos: 0, items: [] })
      const d = map.get(m.fecha)
      if (m.tipo === 'retiro') d.retiros += Number(m.monto)
      else d.depositos += Number(m.monto)
      d.items.push(m)
    }
    return [...map.values()]
  }, [movs])

  async function guardar(mov) {
    const { error: err } = await supabase.from('efectivo_movimientos').insert(mov)
    if (err) return `No se pudo guardar: ${err.message}`
    setModal(null)
    cargar()
    return null
  }

  async function eliminar(m) {
    if (!confirm(`¿Eliminar este ${m.tipo === 'retiro' ? 'retiro' : 'depósito'} de ${fmt(m.monto)}?`)) return
    const { error: err } = await supabase.from('efectivo_movimientos').delete().eq('id', m.id)
    if (err) setError(`No se pudo eliminar: ${err.message}`)
    cargar()
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2 bg-white border border-gray-200 rounded-xl p-5">
          <div className="flex items-center gap-2 text-sm text-gray-500"><Wallet size={16} /> Efectivo sacado sin depositar</div>
          <p className={`text-3xl font-bold mt-1 ${resumen.sinDepositar > 0 ? 'text-amber-600' : 'text-gray-900'}`}>{fmt(resumen.sinDepositar)}</p>
          <p className="text-xs text-gray-400 mt-1">Total sacado {fmt(resumen.retirado)} · Total depositado {fmt(resumen.depositado)}</p>
          <div className="flex flex-wrap gap-2 mt-4">
            <Button onClick={() => setModal('retiro')}><Banknote size={15} /> Registrar retiro</Button>
            <Button variant="secondary" onClick={() => setModal('deposito')} disabled={resumen.sinDepositar <= 0}>
              <Landmark size={15} /> Depositado
            </Button>
          </div>
        </div>
        <div className="bg-white border border-gray-200 rounded-xl p-5">
          <div className="flex items-center gap-2 text-sm text-gray-500"><Banknote size={16} /> Sacado hoy</div>
          <p className="text-3xl font-bold mt-1 text-gray-900">{fmt(resumen.sacadoHoy)}</p>
          <p className="text-xs text-gray-400 mt-1">{fmtDia(fechaLocal())}</p>
        </div>
      </div>

      {error && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}

      <div className="bg-white border border-gray-200 rounded-xl">
        <div className="px-5 py-3 border-b border-gray-100 font-semibold text-gray-900">Historial</div>
        {loading ? (
          <p className="text-sm text-gray-400 py-8 text-center">Cargando…</p>
        ) : dias.length === 0 ? (
          <p className="text-sm text-gray-400 py-8 text-center">Todavía no hay retiros ni depósitos registrados.</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {dias.map(d => (
              <div key={d.fecha} className="px-5 py-3">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <p className="text-sm font-medium text-gray-700">{fmtDia(d.fecha)}</p>
                  <p className="text-xs text-gray-500">
                    {d.retiros > 0 && <>Sacado <span className="font-semibold text-gray-800">{fmt(d.retiros)}</span></>}
                    {d.retiros > 0 && d.depositos > 0 && ' · '}
                    {d.depositos > 0 && <>Depositado <span className="font-semibold text-green-700">{fmt(d.depositos)}</span></>}
                  </p>
                </div>
                <ul className="space-y-1">
                  {d.items.map(m => (
                    <li key={m.id} className="flex items-center gap-2 text-sm">
                      {m.tipo === 'retiro'
                        ? <ArrowUpCircle size={15} className="text-amber-500 shrink-0" />
                        : <ArrowDownCircle size={15} className="text-green-600 shrink-0" />}
                      <span className="text-gray-600 w-20 shrink-0">{m.tipo === 'retiro' ? 'Retiro' : 'Depósito'}</span>
                      <span className="font-semibold text-gray-900">{fmt(m.monto)}</span>
                      {m.notas && <span className="text-xs text-gray-400 truncate">{m.notas}</span>}
                      <button onClick={() => eliminar(m)} className="ml-auto p-1 text-gray-300 hover:text-red-600 rounded" aria-label="Eliminar">
                        <Trash2 size={13} />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal open={!!modal} onClose={() => setModal(null)} size="sm"
        title={modal === 'deposito' ? 'Registrar depósito' : 'Registrar efectivo sacado de caja'}>
        {modal && (
          <MovimientoForm tipo={modal} saldo={resumen.sinDepositar} onGuardar={guardar} onCancelar={() => setModal(null)} />
        )}
      </Modal>
    </div>
  )
}
