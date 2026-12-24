import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BellRing, X } from 'lucide-react'
import { supabase } from '../../../lib/supabase'
import { cantidadLinea, encargosPorSalir, fmtHora, hoyStr, lineasDe, minutosParaRetiro } from '../utils/encargos'
import { mostrarNotificacion, permisoNotificaciones, registrarServiceWorker } from '../utils/notificaciones'

const RECARGA_MS = 2 * 60 * 1000 // vuelve a leer los encargos de hoy
const REVISION_MS = 30 * 1000    // revisa si alguno entra en la hora previa

function claveAviso(e) {
  return `encargo-aviso:${e.id}:${e.fecha_entrega}:${e.hora_entrega}`
}

// Vigila los encargos de hoy mientras la app está abierta y avisa
// una hora antes de cada retiro (notificación del sistema + banner).
export default function AvisoEncargos() {
  const navigate = useNavigate()
  const [encargos, setEncargos] = useState([])
  const [porSalir, setPorSalir] = useState([])
  const [ocultos, setOcultos] = useState(() => new Set())
  const encargosRef = useRef([])

  useEffect(() => {
    registrarServiceWorker()
    let activo = true
    async function cargar() {
      const { data } = await supabase
        .from('encargos')
        .select('*')
        .eq('fecha_entrega', hoyStr())
        .not('hora_entrega', 'is', null)
      if (activo && data) {
        // Los ya entregados no necesitan aviso
        const pendientes = data.filter(e => !e.entregado)
        encargosRef.current = pendientes
        setEncargos(pendientes)
      }
    }
    cargar()
    const id = setInterval(cargar, RECARGA_MS)
    const alVolver = () => { if (document.visibilityState === 'visible') cargar() }
    document.addEventListener('visibilitychange', alVolver)
    window.addEventListener('encargos:cambio', cargar)
    return () => {
      activo = false
      clearInterval(id)
      document.removeEventListener('visibilitychange', alVolver)
      window.removeEventListener('encargos:cambio', cargar)
    }
  }, [])

  useEffect(() => {
    function revisar() {
      const lista = encargosPorSalir(encargosRef.current)
      setPorSalir(lista)
      for (const e of lista) {
        const clave = claveAviso(e)
        // Solo se marca como avisado si el sistema puede mostrarlo;
        // si el permiso llega después, el aviso igual sale.
        if (permisoNotificaciones() !== 'granted' || localStorage.getItem(clave)) continue
        localStorage.setItem(clave, '1')
        const detalle = lineasDe(e).map(l => [cantidadLinea(l), l.producto].filter(Boolean).join(' ')).join('\n')
        mostrarNotificacion(`Encargo de ${e.cliente} sale a las ${fmtHora(e.hora_entrega)}`, {
          body: detalle,
          tag: clave,
          data: { url: '/encargos' },
        })
      }
    }
    revisar()
    const id = setInterval(revisar, REVISION_MS)
    return () => clearInterval(id)
  }, [encargos])

  const visibles = porSalir.filter(e => !ocultos.has(claveAviso(e)))
  if (visibles.length === 0) return null

  return (
    <div className="fixed bottom-4 right-4 left-4 sm:left-auto z-40 space-y-2 sm:w-80">
      {visibles.map(e => {
        const min = minutosParaRetiro(e)
        return (
          <div key={e.id} className="bg-amber-50 border border-amber-300 shadow-lg rounded-xl p-3 flex items-start gap-2">
            <BellRing size={18} className="text-amber-600 shrink-0 mt-0.5" />
            <button className="min-w-0 flex-1 text-left" onClick={() => navigate('/encargos')}>
              <p className="text-sm font-semibold text-amber-900">
                {e.cliente} — {fmtHora(e.hora_entrega)}
              </p>
              {lineasDe(e).map((l, i) => (
                <p key={i} className="text-xs text-amber-800">
                  {cantidadLinea(l) && <span className="font-semibold">{cantidadLinea(l)} </span>}{l.producto}
                </p>
              ))}
              <p className="text-xs text-amber-700 mt-0.5">
                {min <= 0 ? 'Sale ahora' : `Sale en ${min} min`}
              </p>
            </button>
            <button
              onClick={() => setOcultos(s => new Set(s).add(claveAviso(e)))}
              className="p-1 rounded hover:bg-amber-100 text-amber-700"
              aria-label="Cerrar aviso"
            >
              <X size={14} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
