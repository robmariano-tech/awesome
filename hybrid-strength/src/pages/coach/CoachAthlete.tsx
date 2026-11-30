import { NavLink, Outlet, useParams } from 'react-router-dom'
import { ErrorBox, Spinner } from '../../components/ui'
import { AthleteDataProvider, useAthleteData } from '../../lib/AthleteDataContext'
import { tr } from '../../lib/i18n'

const tabs = [
  { to: '', label: 'Relatório', end: true },
  { to: 'historico', label: 'Histórico' },
  { to: 'evolucao', label: 'Evolução' },
  { to: 'corpo', label: 'Medidas' },
  { to: 'programa', label: 'Programa' },
  { to: 'notas', label: 'Notas' },
  { to: 'chat', label: 'Chat' },
]

export function CoachAthleteLayout() {
  const { athleteId } = useParams()
  return (
    <AthleteDataProvider athleteId={athleteId!} readOnly base={`/coach/atleta/${athleteId}`}>
      <Inner />
    </AthleteDataProvider>
  )
}

function Inner() {
  const { data, loading, error, reload, base, week } = useAthleteData()
  if (loading) return <Spinner />
  if (error || !data) return <ErrorBox message={error ?? tr('Atleta não encontrada')} onRetry={reload} />
  return (
    <div>
      <div className="no-print mb-4 flex items-center gap-3">
        <NavLink to="/coach" className="text-sm text-mist-400 hover:text-white">{tr('Atletas')}</NavLink>
        <span className="text-mist-400">/</span>
        <span className="text-sm font-medium">{data.profile.full_name}</span>
        <span className="chip ml-auto">{tr('Semana')} {week}/{data.program?.weeks ?? 8}</span>
      </div>
      <nav className="no-print -mx-4 mb-5 flex gap-1 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0">
        {tabs.map((t) => (
          <NavLink
            key={t.label} to={t.to ? `${base}/${t.to}` : base} end={t.end}
            className={({ isActive }) => `rounded-full px-4 py-2 text-sm font-medium whitespace-nowrap transition ${isActive ? 'bg-violet-brand text-white' : 'bg-ink-800 text-mist-300 hover:text-white'}`}
          >{tr(t.label)}</NavLink>
        ))}
      </nav>
      <Outlet />
    </div>
  )
}
