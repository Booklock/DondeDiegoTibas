import { useState, useEffect } from 'react'
import { supabase } from '../../lib/supabase'
import { ClipboardList, Plus, Edit2, Trash2, X, CheckCircle, Circle, Clock, Bell, BellRing } from 'lucide-react'
import {
  AVISO_MINUTOS, PRODUCTOS, TAMANOS, cantidadLinea, fmtHora, hoyStr, ordenarPorProximidad,
  lineaVacia, lineasDe, minutosParaRetiro, resumenPedido, tipoSugerido,
} from './utils/encargos'
import { pedirPermiso, permisoNotificaciones } from './utils/notificaciones'
import HoraAmPm from './components/HoraAmPm'

const fmt = n => new Intl.NumberFormat('es-CR', { style: 'currency', currency: 'CRC', maximumFractionDigits: 0 }).format(n)
function fmtDate(str) {
  if (!str) return ''
  const [y,m,d] = str.split('-')
  return `${d}/${m}/${y}`
}

const EMPTY = {
  cliente: '', items: [lineaVacia()], precio: '', pagado: false, entregado: false,
  contacto: '', fecha_entrega: '', hora_entrega: '', notas: ''
}

function etiquetaDia(fecha) {
  if (!fecha) return 'Sin fecha de entrega'
  const hoy = new Date()
  const manana = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 1)
  if (fecha === hoyStr(hoy)) return `Hoy · ${fmtDate(fecha)}`
  if (fecha === hoyStr(manana)) return `Mañana · ${fmtDate(fecha)}`
  const [y, m, d] = fecha.split('-').map(Number)
  const dia = new Date(y, m - 1, d).toLocaleDateString('es-CR', { weekday: 'long' })
  return `${dia.charAt(0).toUpperCase()}${dia.slice(1)} · ${fmtDate(fecha)}`
}

function avisarCambio() {
  window.dispatchEvent(new Event('encargos:cambio'))
}

export default function EncargosPage() {
  const [lista, setLista] = useState([])
  const [loading, setLoading] = useState(true)
  const [filtro, setFiltro] = useState('pendientes')
  const [modal, setModal] = useState(false)
  const [form, setForm] = useState(EMPTY)
  const [editId, setEditId] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [errorForm, setErrorForm] = useState('')
  const [permiso, setPermiso] = useState(permisoNotificaciones())
  const [, setTick] = useState(0)

  // Refresca los "sale en X min" cada 30 s
  useEffect(() => {
    const id = setInterval(() => setTick(t => t + 1), 30000)
    return () => clearInterval(id)
  }, [])

  async function activarAvisos() {
    setPermiso(await pedirPermiso())
  }

  async function cargar() {
    setLoading(true)
    const { data, error: err } = await supabase
      .from('encargos')
      .select('*')
      .order('created_at', { ascending: true })
    setError(err ? `No se pudieron cargar los encargos: ${err.message}` : '')
    setLista(data ?? [])
    setLoading(false)
  }

  useEffect(() => { cargar() }, [])

  const visible = lista.filter(e => {
    if (filtro === 'pendientes') return !e.entregado
    if (filtro === 'entregados') return e.entregado
    return true
  })

  // Primero los vencidos, luego los próximos agrupados por día (del más
  // cercano al más lejano) y al final los que no tienen fecha.
  const { proximos, pasados, sinFecha } = ordenarPorProximidad(visible)
  const grupos = []
  if (pasados.length) grupos.push({ clave: 'pasados', titulo: 'Vencidos · ya pasó la hora de retiro', items: pasados, pasado: true })
  for (const enc of proximos) {
    const clave = enc.fecha_entrega
    const ultimo = grupos[grupos.length - 1]
    if (ultimo && ultimo.clave === clave) ultimo.items.push(enc)
    else grupos.push({ clave, titulo: etiquetaDia(clave), items: [enc] })
  }
  if (sinFecha.length) grupos.push({ clave: 'sin-fecha', titulo: 'Sin fecha de retiro', items: sinFecha })

  const totalPendiente = lista.filter(e => !e.pagado).reduce((s,e) => s + (Number(e.precio) || 0), 0)

  function abrirNuevo() {
    setForm({ ...EMPTY, fecha_entrega: hoyStr() })
    setEditId(null)
    setErrorForm('')
    setModal(true)
  }

  function abrirEditar(enc) {
    setForm({
      cliente: enc.cliente,
      items: lineasDe(enc).map(l => ({ ...lineaVacia(), ...l })),
      precio: enc.precio != null ? String(enc.precio) : '',
      pagado: enc.pagado,
      entregado: !!enc.entregado,
      contacto: enc.contacto ?? '',
      fecha_entrega: enc.fecha_entrega ?? '',
      hora_entrega: enc.hora_entrega ? enc.hora_entrega.slice(0, 5) : '',
      notas: enc.notas ?? ''
    })
    setEditId(enc.id)
    setErrorForm('')
    setModal(true)
  }

  async function guardar() {
    const items = lineasValidas(form.items)
    if (!form.cliente.trim() || items.length === 0) return
    setSaving(true)
    setErrorForm('')
    const payload = {
      cliente: form.cliente.trim(),
      items,
      pedido: resumenPedido(items),
      peso: null,
      precio: form.precio !== '' ? Number(form.precio) : null,
      pagado: form.pagado,
      entregado: form.entregado,
      contacto: form.contacto.trim() || null,
      fecha_entrega: form.fecha_entrega || null,
      hora_entrega: form.hora_entrega || null,
      notas: form.notas.trim() || null,
    }
    const { error: err } = editId
      ? await supabase.from('encargos').update(payload).eq('id', editId)
      : await supabase.from('encargos').insert(payload)
    setSaving(false)
    if (err) {
      setErrorForm(`No se pudo guardar: ${err.message}`)
      return
    }
    setModal(false)
    cargar()
    avisarCambio()
  }

  async function actualizar(id, cambios) {
    const { error: err } = await supabase.from('encargos').update(cambios).eq('id', id)
    if (err) setError(`No se pudo actualizar: ${err.message}`)
    cargar()
    avisarCambio()
  }

  async function eliminar(id) {
    if (!confirm('¿Eliminar este encargo?')) return
    const { error: err } = await supabase.from('encargos').delete().eq('id', id)
    if (err) setError(`No se pudo eliminar: ${err.message}`)
    cargar()
    avisarCambio()
  }

  return (
    <div className="p-4 max-w-2xl mx-auto space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <ClipboardList size={20} className="text-brand-600" />
            <h1 className="text-xl font-bold text-gray-900">Encargos</h1>
          </div>
          {totalPendiente > 0 && (
            <p className="text-xs text-gray-500 mt-0.5 ml-7">Pendiente de cobro: {fmt(totalPendiente)}</p>
          )}
        </div>
        <button
          onClick={abrirNuevo}
          className="flex items-center gap-1.5 px-3 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700 transition-colors"
        >
          <Plus size={15} /> Nuevo
        </button>
      </div>

      <div className="flex gap-1 bg-gray-100 p-1 rounded-lg w-fit">
        {[['pendientes','Pendientes'],['entregados','Entregados'],['todos','Todos']].map(([val,lbl]) => (
          <button key={val}
            onClick={() => setFiltro(val)}
            className={`px-3 py-1.5 text-sm rounded-md font-medium transition-colors ${
              filtro === val ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {permiso === 'default' && (
        <button onClick={activarAvisos}
          className="w-full flex items-center gap-2 px-3 py-2.5 bg-amber-50 border border-amber-200 rounded-xl text-sm text-amber-800 hover:bg-amber-100 transition-colors text-left">
          <Bell size={16} className="shrink-0" />
          <span>Activar notificaciones para que te avise {AVISO_MINUTOS / 60} hora antes de cada retiro</span>
        </button>
      )}
      {permiso === 'denied' && (
        <p className="text-xs text-gray-500 bg-gray-100 rounded-lg px-3 py-2">
          Las notificaciones están bloqueadas en este navegador. Igual vas a ver el aviso dentro de la app; para recibirlas, permitilas en la configuración del sitio.
        </p>
      )}

      {error && (
        <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>
      )}

      {loading ? (
        <p className="text-sm text-gray-400 py-8 text-center">Cargando…</p>
      ) : visible.length === 0 ? (
        <p className="text-sm text-gray-400 py-8 text-center">
          {filtro === 'pendientes' ? 'No hay encargos pendientes.' : filtro === 'entregados' ? 'No hay encargos entregados.' : 'No hay encargos registrados.'}
        </p>
      ) : (
        <div className="space-y-4">
          {grupos.map(grupo => (
          <section key={grupo.clave} className="space-y-2">
            <h2 className={`text-xs font-semibold uppercase tracking-wide px-1 ${grupo.pasado ? 'text-red-600' : 'text-gray-500'}`}>{grupo.titulo}</h2>
        <ul className="space-y-2">
          {grupo.items.map(enc => {
            const min = minutosParaRetiro(enc)
            const porSalir = !enc.entregado && min != null && min >= 0 && min <= AVISO_MINUTOS
            return (
            <li key={enc.id} className={`bg-white border rounded-xl p-4 flex items-start justify-between gap-3 ${
              porSalir ? 'border-amber-300 ring-1 ring-amber-200' : enc.entregado ? 'border-gray-100 opacity-70' : 'border-gray-200'
            }`}>
              <div className="min-w-0 flex-1">
                <div className="flex items-start gap-2">
                  <button onClick={() => actualizar(enc.id, { entregado: !enc.entregado })} className="shrink-0 mt-0.5"
                    title={enc.entregado ? 'Marcar como no entregado' : 'Marcar como entregado'}
                    aria-label={enc.entregado ? 'Marcar como no entregado' : 'Marcar como entregado'}>
                    {enc.entregado
                      ? <CheckCircle size={18} className="text-green-500" />
                      : <Circle size={18} className="text-gray-300 hover:text-green-400 transition-colors" />
                    }
                  </button>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      {grupo.pasado && (
                        <span className="text-xs font-medium text-red-600">{fmtDate(enc.fecha_entrega)}</span>
                      )}
                      {enc.hora_entrega && (
                        <span className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700">
                          <Clock size={13} /> {fmtHora(enc.hora_entrega)}
                        </span>
                      )}
                      <p className={`font-medium text-gray-900 ${enc.entregado ? 'line-through text-gray-400' : ''}`}>{enc.cliente}</p>
                    </div>
                    {porSalir && (
                      <p className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 mt-1">
                        <BellRing size={12} /> {min === 0 ? 'Sale ahora' : `Sale en ${min} min`}
                      </p>
                    )}
                    <ul className="mt-1.5 space-y-0.5">
                      {lineasDe(enc).map((l, i) => (
                        <li key={i} className="text-sm text-gray-700 flex gap-2">
                          <span className="font-semibold text-gray-900 min-w-[4.5rem]">{cantidadLinea(l) || '—'}</span>
                          <span>{l.producto}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="flex flex-wrap gap-2 mt-1.5">
                      {enc.precio != null && (
                        <span className="text-xs bg-gray-100 text-gray-700 px-2 py-0.5 rounded-full font-medium">{fmt(enc.precio)}</span>
                      )}
                      {enc.contacto && (
                        <span className="text-xs bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full">{enc.contacto}</span>
                      )}
                      <button type="button" onClick={() => actualizar(enc.id, { pagado: !enc.pagado })}
                        title={enc.pagado ? 'Marcar como no pagado' : 'Marcar como pagado'}
                        className={`text-xs px-2 py-0.5 rounded-full font-medium border transition-colors ${
                          enc.pagado
                            ? 'bg-green-50 text-green-700 border-green-200 hover:bg-green-100'
                            : 'bg-white text-red-600 border-red-200 hover:bg-red-50'
                        }`}>
                        {enc.pagado ? '✓ Pagado' : 'Sin pagar'}
                      </button>
                      {enc.entregado && (
                        <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">Entregado</span>
                      )}
                    </div>
                    {enc.notas && <p className="text-xs text-gray-400 mt-1">{enc.notas}</p>}
                  </div>
                </div>
              </div>
              <div className="flex gap-1 shrink-0">
                <button onClick={() => abrirEditar(enc)} className="p-1.5 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-100 transition-colors">
                  <Edit2 size={14} />
                </button>
                <button onClick={() => eliminar(enc.id)} className="p-1.5 text-gray-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors">
                  <Trash2 size={14} />
                </button>
              </div>
            </li>
            )
          })}
        </ul>
          </section>
          ))}
        </div>
      )}

      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">{editId ? 'Editar encargo' : 'Nuevo encargo'}</h2>
              <button onClick={() => setModal(false)} className="p-1.5 rounded-lg hover:bg-gray-100"><X size={16} /></button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Cliente *</label>
                <input
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  value={form.cliente}
                  onChange={e => setForm(f => ({ ...f, cliente: e.target.value }))}
                  placeholder="Nombre del cliente"
                />
              </div>
              <LineasPedido
                items={form.items}
                onChange={items => setForm(f => ({ ...f, items }))}
              />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Precio (₡)</label>
                  <input type="number" min={0}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                    value={form.precio}
                    onChange={e => setForm(f => ({ ...f, precio: e.target.value }))}
                    placeholder="0"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Contacto</label>
                  <input
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                    value={form.contacto}
                    onChange={e => setForm(f => ({ ...f, contacto: e.target.value }))}
                    placeholder="Teléfono / WhatsApp"
                  />
                </div>
              </div>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Fecha de retiro</label>
                  <input type="date"
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                    value={form.fecha_entrega}
                    onChange={e => setForm(f => ({ ...f, fecha_entrega: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Hora de retiro</label>
                  <HoraAmPm
                    value={form.hora_entrega}
                    onChange={hora_entrega => setForm(f => ({ ...f, hora_entrega }))}
                  />
                </div>
              </div>
              {form.hora_entrega && !form.fecha_entrega && (
                <p className="text-xs text-amber-600 -mt-1">Poné la fecha de retiro para que te avise una hora antes.</p>
              )}
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Notas</label>
                <textarea rows={2}
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none"
                  value={form.notas}
                  onChange={e => setForm(f => ({ ...f, notas: e.target.value }))}
                />
              </div>
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input type="checkbox" className="rounded"
                  checked={form.pagado}
                  onChange={e => setForm(f => ({ ...f, pagado: e.target.checked }))}
                />
                Ya pagó
              </label>
              {editId && (
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input type="checkbox" className="rounded"
                    checked={form.entregado}
                    onChange={e => setForm(f => ({ ...f, entregado: e.target.checked }))}
                  />
                  Ya se entregó
                </label>
              )}
            </div>

            {errorForm && (
              <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{errorForm}</p>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setModal(false)} className="px-4 py-2 text-sm rounded-lg border border-gray-200 hover:bg-gray-50">Cancelar</button>
              <button onClick={guardar} disabled={saving || !form.cliente.trim() || lineasValidas(form.items).length === 0}
                className="px-4 py-2 text-sm bg-brand-600 text-white rounded-lg hover:bg-brand-700 disabled:opacity-50 transition-colors">
                {saving ? 'Guardando…' : 'Guardar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// Solo las líneas con producto; normaliza según el tipo.
function lineasValidas(items) {
  return items
    .filter(l => l.producto.trim())
    .map(l => l.tipo === 'tamano'
      ? { producto: l.producto.trim(), tipo: 'tamano', tamano: l.tamano, cantidad: Math.max(1, Number(l.cantidad) || 1) }
      : { producto: l.producto.trim(), tipo: 'peso', peso: l.peso.trim() })
}

const campoCls = 'min-w-0 bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500'
const inputCls = 'w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500'

function LineasPedido({ items, onChange }) {
  function cambiar(i, cambios) {
    onChange(items.map((l, j) => (j === i ? { ...l, ...cambios } : l)))
  }
  function cambiarProducto(i, producto) {
    const anterior = items[i]
    // Si el tipo era el sugerido para el producto anterior, se ajusta al nuevo
    const ajustar = anterior.tipo === tipoSugerido(anterior.producto)
    cambiar(i, ajustar ? { producto, tipo: tipoSugerido(producto) } : { producto })
  }
  return (
    <div>
      <label className="block text-xs font-medium text-gray-700 mb-1">Pedido *</label>
      <datalist id="productos-encargo">
        {PRODUCTOS.map(p => <option key={p} value={p} />)}
      </datalist>
      <div className="space-y-2">
        {items.map((l, i) => (
          <div key={i} className="border border-gray-200 rounded-xl p-2.5 space-y-2 bg-gray-50">
            <div className="flex gap-2">
              <input list="productos-encargo" className={inputCls + ' bg-white'}
                value={l.producto}
                onChange={e => cambiarProducto(i, e.target.value)}
                placeholder="Producto (ej: Chicharrón)"
              />
              {items.length > 1 && (
                <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))}
                  className="p-2 text-gray-400 hover:text-red-600 rounded-lg hover:bg-red-50 shrink-0" aria-label="Quitar línea">
                  <Trash2 size={14} />
                </button>
              )}
            </div>
            <div className="flex gap-2 items-center">
              <div className="flex bg-white border border-gray-200 rounded-lg p-0.5 shrink-0">
                {[['peso', 'Por peso'], ['tamano', 'Por tamaño']].map(([val, lbl]) => (
                  <button key={val} type="button" onClick={() => cambiar(i, { tipo: val })}
                    className={`px-2 py-1 text-xs rounded-md font-medium ${l.tipo === val ? 'bg-brand-600 text-white' : 'text-gray-500'}`}>
                    {lbl}
                  </button>
                ))}
              </div>
              {l.tipo === 'peso' ? (
                <input className={campoCls + ' flex-1'}
                  value={l.peso}
                  onChange={e => cambiar(i, { peso: e.target.value })}
                  placeholder="Ej: 1 kg"
                />
              ) : (
                <div className="flex gap-1.5 flex-1 min-w-0">
                  <input type="number" min={1} className={campoCls + ' w-14 shrink-0 px-2'}
                    value={l.cantidad}
                    onChange={e => cambiar(i, { cantidad: e.target.value })}
                    aria-label="Cantidad"
                  />
                  <select className={campoCls + ' flex-1 px-2'}
                    value={l.tamano}
                    onChange={e => cambiar(i, { tamano: e.target.value })}
                    aria-label="Tamaño">
                    {TAMANOS.map(t => <option key={t}>{t}</option>)}
                  </select>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
      <button type="button" onClick={() => onChange([...items, lineaVacia()])}
        className="mt-2 flex items-center gap-1 text-sm text-brand-700 font-medium hover:underline">
        <Plus size={14} /> Agregar producto
      </button>
    </div>
  )
}
