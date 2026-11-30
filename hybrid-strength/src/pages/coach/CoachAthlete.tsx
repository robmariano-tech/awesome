import { KeyRound } from 'lucide-react'
import { useState } from 'react'
import { NavLink, Outlet, useParams } from 'react-router-dom'
import { canResetClientPasswords, coachResetPassword } from '../../lib/api'
import { ErrorBox, Spinner } from '../../components/ui'
import { AthleteDataProvider, useAthleteData } from '../../lib/AthleteDataContext'
import { tr } from '../../lib/i18n'

const tabs = [
  { to: '', label: 'Perfil', end: true },
  { to: 'relatorio', label: 'Relatório' },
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
  if (error || !data) return <ErrorBox message={error ?? tr('Perfil não encontrado')} onRetry={reload} />
  return (
    <div>
      <div className="no-print mb-4 flex items-center gap-3">
        <NavLink to="/coach" className="text-sm text-mist-400 hover:text-white">{tr('Atletas')}</NavLink>
        <span className="text-mist-400">/</span>
        <span className="text-sm font-medium">{data.profile.full_name}</span>
        <span className="chip ml-auto">{tr('Semana')} {week}/{data.program?.weeks ?? 8}</span>
      </div>
      {canResetClientPasswords && <TempPassword athleteId={data.athleteId} />}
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

/** Clients who forget their password get a temporary one from the coach. */
function TempPassword({ athleteId }: { athleteId: string }) {
  const [stage, setStage] = useState<'idle' | 'confirm' | 'busy'>('idle')
  const [pw, setPw] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  if (pw) return (
    <div className="no-print card mb-4 p-4 text-sm" role="status">
      <p>{tr('Senha temporária')}: <code className="rounded bg-black/40 px-2 py-1 text-base font-semibold text-pink-brand" data-testid="temp-password">{pw}</code></p>
      <p className="mt-1 text-mist-400">{tr('Envie esta senha. Ao entrar, o app pede para criar uma senha nova.')}</p>
      <button className="btn btn-ghost mt-2 min-h-9 px-3 text-xs" onClick={() => setPw(null)}>{tr('Fechar')}</button>
    </div>
  )
  if (stage === 'idle') return (
    <div className="no-print mb-3 flex justify-end">
      <button className="btn btn-ghost min-h-9 px-3 text-xs" onClick={() => setStage('confirm')}><KeyRound className="h-4 w-4" /> {tr('Esqueceu a senha')}</button>
    </div>
  )
  return (
    <div className="no-print card mb-4 p-4 text-sm">
      <p>{tr('Gerar uma senha temporária? A senha atual deixa de funcionar.')}</p>
      {err && <p className="mt-2 text-red-200">{err}</p>}
      <div className="mt-3 flex gap-2">
        <button className="btn btn-primary min-h-9 px-3 text-xs" disabled={stage === 'busy'} onClick={async () => {
          setStage('busy'); setErr(null)
          try { setPw(await coachResetPassword(athleteId)); setStage('idle') } catch (e) { setErr((e as Error).message); setStage('confirm') }
        }}>{tr('Gerar senha temporária')}</button>
        <button className="btn btn-ghost min-h-9 px-3 text-xs" onClick={() => setStage('idle')}>{tr('Cancelar')}</button>
      </div>
    </div>
  )
}
