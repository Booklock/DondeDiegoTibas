import { useState, useEffect } from 'react'
import { supabase } from '../../lib/supabase'
import { ClipboardList, Plus, Edit2, Trash2, X, CheckCircle, Circle, Clock, Bell, BellRing } from 'lucide-react'
import { AVISO_MINUTOS, compararEncargos, fmtHora, hoyStr, minutosParaRetiro } from './utils/encargos'
import { pedirPermiso, permisoNotificaciones } from './utils/notificaciones'

const fmt = n => new Intl.NumberFormat('es-CR', { style: 'currency', currency: 'CRC', maximumFractionDigits: 0 }).format(n)
function fmtDate(str) {
  if (!str) return ''
  const [y,m,d] = str.split('-')
  return `${d}/${m}/${y}`
}

const EMPTY = {
  cliente: '', pedido: '', peso: '', precio: '', pagado: false,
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
    const { data } = await supabase
      .from('encargos')
      .select('*')
      .order('created_at', { ascending: true })
    setLista((data ?? []).slice().sort(compararEncargos))
    setLoading(false)
  }

  useEffect(() => { cargar() }, [])

  const visible = lista.filter(e => {
    if (filtro === 'pendientes') return !e.pagado
    if (filtro === 'pagados') return e.pagado
    return true
  })

  // Agrupa por día de entrega (la lista ya viene ordenada por fecha y hora)
  const grupos = []
  for (const enc of visible) {
    const clave = enc.fecha_entrega ?? ''
    const ultimo = grupos[grupos.length - 1]
    if (ultimo && ultimo.clave === clave) ultimo.items.push(enc)
    else grupos.push({ clave, items: [enc] })
  }

  const totalPendiente = lista.filter(e => !e.pagado).reduce((s,e) => s + (Number(e.precio) || 0), 0)

  function abrirNuevo() {
    setForm({ ...EMPTY, fecha_entrega: hoyStr() })
    setEditId(null)
    setModal(true)
  }

  function abrirEditar(enc) {
    setForm({
      cliente: enc.cliente,
      pedido: enc.pedido,
      peso: enc.peso ?? '',
      precio: enc.precio != null ? String(enc.precio) : '',
      pagado: enc.pagado,
      contacto: enc.contacto ?? '',
      fecha_entrega: enc.fecha_entrega ?? '',
      hora_entrega: enc.hora_entrega ? enc.hora_entrega.slice(0, 5) : '',
      notas: enc.notas ?? ''
    })
    setEditId(enc.id)
    setModal(true)
  }

  async function guardar() {
    if (!form.cliente.trim() || !form.pedido.trim()) return
    setSaving(true)
    const payload = {
      cliente: form.cliente.trim(),
      pedido: form.pedido.trim(),
      peso: form.peso.trim() || null,
      precio: form.precio !== '' ? Number(form.precio) : null,
      pagado: form.pagado,
      contacto: form.contacto.trim() || null,
      fecha_entrega: form.fecha_entrega || null,
      hora_entrega: form.hora_entrega || null,
      notas: form.notas.trim() || null,
    }
    if (editId) {
      await supabase.from('encargos').update(payload).eq('id', editId)
    } else {
      await supabase.from('encargos').insert(payload)
    }
    setSaving(false)
    setModal(false)
    cargar()
    avisarCambio()
  }

  async function marcarPagado(id, valor) {
    await supabase.from('encargos').update({ pagado: valor }).eq('id', id)
    cargar()
  }

  async function eliminar(id) {
    if (!confirm('¿Eliminar este encargo?')) return
    await supabase.from('encargos').delete().eq('id', id)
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
        {[['pendientes','Pendientes'],['pagados','Pagados'],['todos','Todos']].map(([val,lbl]) => (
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

      {loading ? (
        <p className="text-sm text-gray-400 py-8 text-center">Cargando…</p>
      ) : visible.length === 0 ? (
        <p className="text-sm text-gray-400 py-8 text-center">
          {filtro === 'pendientes' ? 'No hay encargos pendientes.' : filtro === 'pagados' ? 'No hay encargos pagados.' : 'No hay encargos registrados.'}
        </p>
      ) : (
        <div className="space-y-4">
          {grupos.map(grupo => (
          <section key={grupo.clave || 'sin-fecha'} className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-gray-500 px-1">{etiquetaDia(grupo.clave)}</h2>
        <ul className="space-y-2">
          {grupo.items.map(enc => {
            const min = minutosParaRetiro(enc)
            const porSalir = min != null && min >= 0 && min <= AVISO_MINUTOS
            return (
            <li key={enc.id} className={`bg-white border rounded-xl p-4 flex items-start justify-between gap-3 ${
              porSalir ? 'border-amber-300 ring-1 ring-amber-200' : enc.pagado ? 'border-gray-100 opacity-70' : 'border-gray-200'
            }`}>
              <div className="min-w-0 flex-1">
                <div className="flex items-start gap-2">
                  <button onClick={() => marcarPagado(enc.id, !enc.pagado)} className="shrink-0 mt-0.5">
                    {enc.pagado
                      ? <CheckCircle size={18} className="text-green-500" />
                      : <Circle size={18} className="text-gray-300 hover:text-green-400 transition-colors" />
                    }
                  </button>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      {enc.hora_entrega && (
                        <span className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700">
                          <Clock size={13} /> {fmtHora(enc.hora_entrega)}
                        </span>
                      )}
                      <p className={`font-medium text-gray-900 ${enc.pagado ? 'line-through text-gray-400' : ''}`}>{enc.cliente}</p>
                    </div>
                    {porSalir && (
                      <p className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 mt-1">
                        <BellRing size={12} /> {min === 0 ? 'Sale ahora' : `Sale en ${min} min`}
                      </p>
                    )}
                    {enc.peso && (
                      <p className="text-sm text-gray-700 mt-1"><span className="text-gray-400">Peso:</span> {enc.peso}</p>
                    )}
                    <p className="text-sm text-gray-700 mt-0.5"><span className="text-gray-400">Producto:</span> {enc.pedido}</p>
                    <div className="flex flex-wrap gap-2 mt-1.5">
                      {enc.precio != null && (
                        <span className="text-xs bg-gray-100 text-gray-700 px-2 py-0.5 rounded-full font-medium">{fmt(enc.precio)}</span>
                      )}
                      {enc.contacto && (
                        <span className="text-xs bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full">{enc.contacto}</span>
                      )}
                      {enc.pagado && (
                        <span className="text-xs bg-green-50 text-green-700 px-2 py-0.5 rounded-full">Pagado</span>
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
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Peso</label>
                <input
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  value={form.peso}
                  onChange={e => setForm(f => ({ ...f, peso: e.target.value }))}
                  placeholder="Ej: 2 kg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Producto *</label>
                <textarea rows={2}
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none"
                  value={form.pedido}
                  onChange={e => setForm(f => ({ ...f, pedido: e.target.value }))}
                  placeholder="Ej: Chicharrón de posta"
                />
              </div>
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
              <div className="grid grid-cols-2 gap-2">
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
                  <input type="time"
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                    value={form.hora_entrega}
                    onChange={e => setForm(f => ({ ...f, hora_entrega: e.target.value }))}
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
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setModal(false)} className="px-4 py-2 text-sm rounded-lg border border-gray-200 hover:bg-gray-50">Cancelar</button>
              <button onClick={guardar} disabled={saving || !form.cliente.trim() || !form.pedido.trim()}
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
