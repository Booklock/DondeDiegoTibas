import { useEffect, useState } from 'react'
import { supabase, fetchAll } from '../../lib/supabase'
import { PROVEEDORES_CUENTA, resumenEfectivo, semanasProveedor } from '../../lib/saldos'
import { useAuth } from '../../context/AuthContext'
import { PageHeader } from '../../components/ui/PageHeader'
import { Users, DollarSign, CreditCard, ClipboardList, Calculator, CheckSquare, Trophy, Scale, Wallet, NotebookPen, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'

const fmt = n => new Intl.NumberFormat('es-CR', { style: 'currency', currency: 'CRC', maximumFractionDigits: 0 }).format(n ?? 0)

// Cuadros del Inicio: efectivo sin depositar y cuentas con Diego y Tavo
function ResumenDueno() {
  const [efectivo, setEfectivo] = useState(null)
  const [cuentas, setCuentas] = useState(null)

  useEffect(() => {
    fetchAll(() => supabase.from('efectivo_movimientos').select('fecha, tipo, monto').order('id'))
      .then(({ data, error }) => setEfectivo(error ? { error: true } : resumenEfectivo(data)))
    fetchAll(() => supabase.from('cuenta_proveedor_movimientos').select('proveedor, semana, tipo, monto').order('id'))
      .then(({ data, error }) => {
        if (error) { setCuentas({ error: true }); return }
        setCuentas(PROVEEDORES_CUENTA.map(p => {
          const pendientes = semanasProveedor(data, p).filter(w => w.saldo > 0.5)
          return { proveedor: p, saldo: pendientes.reduce((s, w) => s + w.saldo, 0), semanas: pendientes.length }
        }))
      })
  }, [])

  const cargando = <p className="text-sm text-gray-400 mt-2">Cargando…</p>
  const sinDatos = <p className="text-sm text-gray-400 mt-2">No disponible</p>

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
      <Link to="/finanzas?tab=efectivo" className="bg-white rounded-xl border border-gray-200 p-5 hover:shadow-md hover:border-gray-300 transition-all">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-medium text-gray-600"><Wallet size={17} className="text-green-600" /> Efectivo sin depositar</div>
          <ChevronRight size={16} className="text-gray-300" />
        </div>
        {!efectivo ? cargando : efectivo.error ? sinDatos : (
          <>
            <p className={`text-3xl font-bold mt-2 ${efectivo.sinDepositar > 0 ? 'text-amber-600' : 'text-gray-900'}`}>{fmt(efectivo.sinDepositar)}</p>
            <p className="text-sm text-gray-500 mt-1">Sacado hoy: <span className="font-semibold text-gray-800">{fmt(efectivo.sacadoHoy)}</span></p>
          </>
        )}
      </Link>
      <Link to="/registro-pedidos" className="bg-white rounded-xl border border-gray-200 p-5 hover:shadow-md hover:border-gray-300 transition-all">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-medium text-gray-600"><NotebookPen size={17} className="text-red-600" /> Cuentas con proveedores</div>
          <ChevronRight size={16} className="text-gray-300" />
        </div>
        {!cuentas ? cargando : cuentas.error ? sinDatos : (
          <>
            <p className="text-3xl font-bold mt-2 text-gray-900">{fmt(cuentas.reduce((s, c) => s + c.saldo, 0))}</p>
            <div className="flex gap-4 mt-1 text-sm text-gray-500 flex-wrap">
              {cuentas.map(c => (
                <span key={c.proveedor}>
                  {c.proveedor}: <span className={`font-semibold ${c.saldo > 0 ? 'text-red-600' : 'text-gray-800'}`}>{fmt(c.saldo)}</span>
                  {c.semanas > 0 && <span className="text-xs text-gray-400"> ({c.semanas} sem.)</span>}
                </span>
              ))}
            </div>
          </>
        )}
      </Link>
    </div>
  )
}

export default function DashboardPage() {
  const { perfil, esDueno } = useAuth()
  const [badges, setBadges] = useState({ pagos: 0, encargos: 0 })

  useEffect(() => {
    if (!esDueno) return
    Promise.all([
      supabase
        .from('pagos_pendientes')
        .select('id', { count: 'exact', head: true })
        .eq('estado', 'pendiente'),
      supabase
        .from('encargos')
        .select('id', { count: 'exact', head: true })
        .eq('entregado', false),
    ]).then(([{ count: pagos }, { count: encargos }]) => {
      setBadges({ pagos: pagos ?? 0, encargos: encargos ?? 0 })
    })
  }, [esDueno])

  const modulesDueno = [
    {
      to: '/rrhh',
      label: 'RRHH',
      icon: Users,
      desc: 'Empleados, salarios y vacaciones',
      color: 'bg-purple-50 text-purple-600',
    },
    {
      to: '/finanzas',
      label: 'Finanzas',
      icon: DollarSign,
      desc: 'Cierres de caja e ingresos',
      color: 'bg-green-50 text-green-600',
    },
    {
      to: '/pagos',
      label: 'Pagos',
      icon: CreditCard,
      desc: 'Pagos pendientes a proveedores',
      color: 'bg-blue-50 text-blue-600',
      badge: badges.pagos,
    },
    {
      to: '/encargos',
      label: 'Encargos',
      icon: ClipboardList,
      desc: 'Pedidos de clientes pendientes',
      color: 'bg-amber-50 text-amber-600',
      badge: badges.encargos,
    },
    {
      to: '/registro-pedidos',
      label: 'Registro de pedidos',
      icon: NotebookPen,
      desc: 'Cuenta semanal con Diego y Tavo',
      color: 'bg-red-50 text-red-600',
    },
    {
      to: '/contadora',
      label: 'Contadora',
      icon: Calculator,
      desc: 'Reportes mensuales contables',
      color: 'bg-teal-50 text-teal-600',
    },
    {
      to: '/checklist',
      label: 'Checklist',
      icon: CheckSquare,
      desc: 'Verificaciones al momento de cerrar',
      color: 'bg-rose-50 text-rose-600',
    },
    {
      to: '/competencia',
      label: 'Competencia',
      icon: Trophy,
      desc: 'Ranking semanal de ventas por vendedor',
      color: 'bg-yellow-50 text-yellow-600',
    },
    {
      to: '/merma',
      label: 'Merma',
      icon: Scale,
      desc: 'Pruebas de pérdida de peso al cocinar',
      color: 'bg-orange-50 text-orange-600',
    },
  ]

  const modulesEmpleado = [
    {
      to: '/rrhh',
      label: 'Mi perfil',
      icon: Users,
      desc: 'Tu información, salario y vacaciones',
      color: 'bg-purple-50 text-purple-600',
    },
    {
      to: '/merma',
      label: 'Merma',
      icon: Scale,
      desc: 'Pruebas de pérdida de peso al cocinar',
      color: 'bg-orange-50 text-orange-600',
    },
  ]

  const modules = esDueno ? modulesDueno : modulesEmpleado

  return (
    <div className="p-4 sm:p-6">
      <PageHeader
        title={`Bienvenido, ${perfil?.nombre} 👋`}
        subtitle={esDueno ? 'Panel de administración — acceso completo' : 'Portal del empleado'}
      />

      {esDueno && <ResumenDueno />}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {modules.map(({ to, label, icon: Icon, desc, color, badge }) => (
          <Link
            key={to}
            to={to}
            className="relative bg-white rounded-xl border border-gray-200 p-5 hover:shadow-md hover:border-gray-300 transition-all group"
          >
            {badge > 0 && (
              <span className="absolute top-3 right-3 inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 bg-red-500 text-white text-xs font-bold rounded-full leading-none">
                {badge}
              </span>
            )}
            <div className={`inline-flex items-center justify-center w-11 h-11 rounded-xl ${color} mb-4 group-hover:scale-105 transition-transform`}>
              <Icon size={22} />
            </div>
            <h3 className="font-semibold text-gray-900">{label}</h3>
            <p className="text-sm text-gray-500 mt-0.5">{desc}</p>
          </Link>
        ))}
      </div>
    </div>
  )
}
