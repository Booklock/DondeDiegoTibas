// Selector de hora en formato de 12 horas (a. m. / p. m.).
// Recibe y devuelve "HH:MM" en 24 h (lo que guarda la base de datos) o ''.

const HORAS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
const MINUTOS_BASE = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55']

function partes(valor) {
  if (!valor) return null
  const [h, m] = valor.split(':')
  const h24 = Number(h)
  return { h12: h24 % 12 === 0 ? 12 : h24 % 12, min: m.slice(0, 2), pm: h24 >= 12 }
}

function armar(h12, min, pm) {
  const h24 = (h12 % 12) + (pm ? 12 : 0)
  return `${String(h24).padStart(2, '0')}:${min}`
}

const selCls = 'min-w-0 bg-white border border-gray-200 rounded-lg px-2 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500'

export default function HoraAmPm({ value, onChange }) {
  const p = partes(value)
  // Si no hay hora todavía, p. m. es lo más común para retiros
  const pm = p ? p.pm : true
  const min = p ? p.min : '00'
  const minutos = MINUTOS_BASE.includes(min) ? MINUTOS_BASE : [...MINUTOS_BASE, min].sort()

  return (
    <div className="flex gap-1.5 items-center">
      <select className={selCls + ' flex-1'} aria-label="Hora"
        value={p ? p.h12 : ''}
        onChange={e => onChange(e.target.value ? armar(Number(e.target.value), min, pm) : '')}>
        <option value="">Hora</option>
        {HORAS.map(h => <option key={h} value={h}>{h}</option>)}
      </select>
      <span className="text-gray-400">:</span>
      <select className={selCls + ' flex-1'} aria-label="Minutos"
        value={min} disabled={!p}
        onChange={e => onChange(armar(p.h12, e.target.value, pm))}>
        {minutos.map(m => <option key={m} value={m}>{m}</option>)}
      </select>
      <div className="flex bg-white border border-gray-200 rounded-lg p-0.5 shrink-0">
        {[[false, 'a. m.'], [true, 'p. m.']].map(([esPm, lbl]) => (
          <button key={lbl} type="button" disabled={!p}
            onClick={() => p && onChange(armar(p.h12, min, esPm))}
            className={`px-2.5 py-1.5 text-xs rounded-md font-semibold ${
              pm === esPm ? 'bg-brand-600 text-white' : 'text-gray-500'
            } ${!p ? 'opacity-50' : ''}`}>
            {lbl}
          </button>
        ))}
      </div>
      {p && (
        <button type="button" onClick={() => onChange('')}
          className="text-xs text-gray-400 hover:text-gray-600 px-1 shrink-0">
          Quitar
        </button>
      )}
    </div>
  )
}
