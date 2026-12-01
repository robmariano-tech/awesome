import { CalendarDays, ClipboardList, Dumbbell, LayoutTemplate, Mail, MessageCircle, Ruler, Scale } from 'lucide-react'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { fmtDate } from '../../components/ui'
import { canManageClients, deleteClient, getClientOverview, setClientFrozen, updateAthleteProfile } from '../../lib/api'
import { useNavigate } from 'react-router-dom'
import { PauseCircle, PlayCircle, Trash2 } from 'lucide-react'
import { confirmDialog } from '../../components/ConfirmDialog'
import { useAthleteData } from '../../lib/AthleteDataContext'
import { tr } from '../../lib/i18n'
import { completedSessions, fmtNum, rirLabel, weekStatus } from '../../lib/progression'
import type { AthleteProfile, BodyMeasurement } from '../../lib/types'
import { GOALS } from '../Profile'
import { IntakeSummary } from '../../components/IntakeSummary'
import { CycleCoachCard } from '../../components/CycleCards'

const CIRC: [keyof BodyMeasurement, string][] = [['waist_cm', 'Cintura'], ['hip_cm', 'Quadril'], ['thigh_cm', 'Coxa'], ['chest_cm', 'Peito'], ['arm_cm', 'Braço']]

/** Coach: one screen with the client's profile, plan status, latest check-in and shortcuts. */
export function ClientProfile() {
  const { data, setData, base, week, phase } = useAthleteData()
  const d = data!
  const [contact, setContact] = useState<{ email: string | null; joined_at: string | null } | null>(null)
  useEffect(() => { void getClientOverview(d.athleteId).then(setContact).catch(() => setContact(null)) }, [d.athleteId])

  const done = completedSessions(d.sessions)
  const last = done.at(-1)
  const st = d.program ? weekStatus(week, d.days, d.sessions) : null
  const ms = [...d.measurements].sort((a, b) => a.measured_on.localeCompare(b.measured_on))
  const lastM = ms.at(-1)
  const lastW = [...ms].reverse().find((m) => m.weight_kg != null)
  const firstW = ms.find((m) => m.weight_kg != null)
  const daysSinceCheck = lastM ? Math.floor((Date.now() - new Date(`${lastM.measured_on}T12:00:00`).getTime()) / 86_400_000) : null
  const pending = d.programExercises.filter((p) => p.athlete_change).length
  const goal = GOALS.find(([k]) => k === d.athlete.goal_type)?.[1]

  return (
    <div className="animate-in space-y-4" data-testid="client-profile">
      <div className="card-glow p-5">
        <p className="h-display text-2xl font-semibold">{d.profile.full_name}{d.athlete.frozen_at && <span className="ml-2 rounded-full bg-ink-700 px-2 py-0.5 align-middle text-xs font-semibold text-mist-300">{tr('Pausado')}</span>}</p>
        <div className="mt-2 space-y-1 text-sm text-mist-300">
          {contact?.email && <p className="flex items-center gap-2"><Mail className="h-4 w-4 text-mist-400" /><a className="underline decoration-dotted" href={`mailto:${contact.email}`}>{contact.email}</a></p>}
          {contact?.joined_at && <p className="flex items-center gap-2"><CalendarDays className="h-4 w-4 text-mist-400" />{tr('Cliente desde {date}', { date: fmtDate(contact.joined_at, { day: '2-digit', month: 'short', year: 'numeric' }) })}</p>}
          {goal && <p className="flex items-center gap-2"><Dumbbell className="h-4 w-4 text-mist-400" />{tr('Objetivo')}: {tr(goal)}</p>}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link to={`${base}/chat`} className="btn btn-ghost min-h-9 px-3 text-xs"><MessageCircle className="h-4 w-4" /> {tr('Mensagem')}</Link>
          <Link to={`${base}/programa`} className="btn btn-ghost min-h-9 px-3 text-xs"><ClipboardList className="h-4 w-4" /> {tr('Editar exercícios')}</Link>
          <Link to={`${base}/programa#modelos`} className="btn btn-ghost min-h-9 px-3 text-xs"><LayoutTemplate className="h-4 w-4" /> {tr('Trocar plano')}</Link>
          <Link to={`${base}/corpo`} className="btn btn-ghost min-h-9 px-3 text-xs"><Ruler className="h-4 w-4" /> {tr('Medidas')}</Link>
        </div>
      </div>

      {canManageClients && <AccountActions />}

      <div className="grid gap-3 md:grid-cols-2">
        <Box title={tr('Plano atual')} icon={<ClipboardList className="h-4 w-4 text-pink-brand" />}>
          {d.program ? (
            <>
              <p className="font-semibold">{tr(d.program.name)}</p>
              <p className="text-sm text-mist-300">{tr('Semana {w} de {n}', { w: week, n: d.program.weeks })} · {phase ? tr(phase.label) : ''} · {rirLabel(phase)}</p>
              <p className="text-sm text-mist-300">{tr('Esta semana: {d}/{t} treinos', { d: st!.done, t: st!.total })} · {tr('{n} treino(s) no total', { n: done.length })}</p>
              <p className="text-sm text-mist-400">{last ? tr('Último treino: {date}', { date: fmtDate(last.completed_at ?? last.started_at, { day: '2-digit', month: 'short' }) }) : tr('Nenhum treino registrado ainda')}</p>
              {pending > 0 && <Link to={`${base}/programa`} className="mt-2 inline-block text-sm text-warn underline">{tr('{n} alteração(ões) do cliente para revisar', { n: pending })}</Link>}
            </>
          ) : <p className="text-sm text-mist-400">{tr('Sem programa ativo.')}</p>}
        </Box>
        <Box title={tr('Check-in semanal')} icon={<Scale className="h-4 w-4 text-pink-brand" />}>
          {lastM ? (
            <>
              <p className="text-sm text-mist-300">{tr('Última medida: {date}', { date: fmtDate(lastM.measured_on, { day: '2-digit', month: 'short' }) })}
                {daysSinceCheck != null && daysSinceCheck >= 8 && <span className="ml-1 text-warn">· {tr('{n} dias sem check-in', { n: daysSinceCheck })}</span>}</p>
              {lastW && <p className="font-semibold">{fmtNum(lastW.weight_kg)} kg
                {firstW && firstW !== lastW && <span className="ml-2 text-sm font-normal text-mist-400">({tr('início')} {fmtNum(firstW.weight_kg)} kg)</span>}</p>}
              <p className="text-sm text-mist-300">{CIRC.filter(([k]) => lastM[k] != null).map(([k, l]) => `${tr(l)} ${fmtNum(lastM[k] as number)}`).join(' · ') || '—'}</p>
            </>
          ) : <p className="text-sm text-mist-400">{tr('Ainda não registrou peso nem medidas.')}</p>}
        </Box>
      </div>

      <CycleCoachCard athleteId={d.athleteId} />

      <IntakeSummary />

      <ProfileForm athlete={d.athlete} onSaved={(a) => setData((x) => ({ ...x, athlete: a }))} />
    </div>
  )
}

function Box({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <div className="card p-4">
      <p className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wide text-mist-400 uppercase">{icon}{title}</p>
      <div className="space-y-1">{children}</div>
    </div>
  )
}

/** The coach can fill in / correct the client's profile (age, height, level, injuries, goal). */
function ProfileForm({ athlete, onSaved }: { athlete: AthleteProfile; onSaved: (a: AthleteProfile) => void }) {
  const [ap, setAp] = useState(athlete)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  async function save(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setMsg(null); setErr(null)
    try {
      const patch = { age: ap.age, height_cm: ap.height_cm, training_level: ap.training_level, injuries: ap.injuries, goal: ap.goal, goal_type: ap.goal_type ?? null }
      await updateAthleteProfile(ap.id, patch)
      onSaved({ ...athlete, ...patch }); setMsg(tr('Perfil salvo.'))
    } catch (x) { setErr((x as Error).message) } finally { setBusy(false) }
  }
  return (
    <form onSubmit={save} className="card space-y-3 p-4">
      <p className="text-xs font-semibold tracking-wide text-mist-400 uppercase">{tr('Perfil do cliente')}</p>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="c-age">{tr('Idade')}</label>
          <input id="c-age" inputMode="numeric" className="input" value={ap.age ?? ''} onChange={(e) => setAp({ ...ap, age: e.target.value ? Number(e.target.value.replace(/\D/g, '')) : null })} />
        </div>
        <div>
          <label className="label" htmlFor="c-height">{tr('Altura (cm)')}</label>
          <input id="c-height" inputMode="decimal" className="input" value={ap.height_cm ?? ''} onChange={(e) => setAp({ ...ap, height_cm: e.target.value ? Number(e.target.value.replace(',', '.').replace(/[^\d.]/g, '')) : null })} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="c-level">{tr('Nível de treino')}</label>
        <input id="c-level" className="input" value={ap.training_level ?? ''} onChange={(e) => setAp({ ...ap, training_level: e.target.value })} />
      </div>
      <div>
        <label className="label" htmlFor="c-inj">{tr('Lesões ou limitações')}</label>
        <input id="c-inj" className="input" value={ap.injuries ?? ''} onChange={(e) => setAp({ ...ap, injuries: e.target.value })} />
      </div>
      <div>
        <span className="label">{tr('Objetivo principal')}</span>
        <div className="grid grid-cols-2 gap-2">
          {GOALS.map(([k, l]) => (
            <button type="button" key={k} onClick={() => setAp({ ...ap, goal_type: ap.goal_type === k ? null : k })} aria-pressed={ap.goal_type === k}
              className={`min-h-11 rounded-xl border px-2 text-sm font-medium ${ap.goal_type === k ? 'border-pink-brand bg-pink-brand/15 text-white' : 'border-ink-600 bg-ink-800 text-mist-300'}`}>{tr(l)}</button>
          ))}
        </div>
      </div>
      <div>
        <label className="label" htmlFor="c-goal">{tr('Objetivo')}</label>
        <input id="c-goal" className="input" value={ap.goal ?? ''} onChange={(e) => setAp({ ...ap, goal: e.target.value })} />
      </div>
      {msg && <p className="text-sm text-ok">{msg}</p>}
      {err && <p className="text-sm text-red-200">{err}</p>}
      <button className="btn btn-primary w-full" disabled={busy}>{busy ? tr('Salvando…') : tr('Salvar perfil')}</button>
    </form>
  )
}

/** Coach: pause (freeze) or permanently delete the client's account. */
function AccountActions() {
  const { data, setData } = useAthleteData()
  const d = data!
  const nav = useNavigate()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const frozen = !!d.athlete.frozen_at
  const name = d.profile.full_name
  return (
    <div className="card space-y-3 p-4" data-testid="account-actions">
      <p className="text-xs font-semibold tracking-wide text-mist-400 uppercase">{tr('Conta do cliente')}</p>
      {frozen && <p className="rounded-xl bg-ink-700 px-3 py-2 text-sm">{tr('Conta pausada desde {date}. O cliente não consegue usar o app; os dados estão guardados.', { date: fmtDate(d.athlete.frozen_at!, { day: '2-digit', month: 'short' }) })}</p>}
      {err && <p className="text-sm text-red-200">{err}</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        <button className="btn btn-ghost text-sm" disabled={busy} onClick={async () => {
          if (!(await confirmDialog(frozen ? tr('Reativar a conta de {name}?', { name }) : tr('Pausar a conta de {name}? O cliente não consegue usar o app até você reativar. Nada é apagado.', { name }), frozen ? tr('Reativar') : tr('Pausar')))) return
          setBusy(true); setErr(null)
          try { const at = await setClientFrozen(d.athleteId, !frozen); setData((x) => ({ ...x, athlete: { ...x.athlete, frozen_at: at } })) } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
        }}>{frozen ? <PlayCircle className="h-4 w-4" /> : <PauseCircle className="h-4 w-4" />} {frozen ? tr('Reativar conta') : tr('Pausar conta')}</button>
        <button className="btn btn-ghost text-sm text-red-300 hover:bg-red-500/10" disabled={busy} onClick={async () => {
          if (!(await confirmDialog(tr('Excluir {name} definitivamente? Conta, treinos, medidas, fotos, questionário e mensagens serão apagados. Não dá para desfazer.', { name }), tr('Excluir')))) return
          if (!(await confirmDialog(tr('Tem certeza? Esta é a última confirmação para excluir {name}.', { name }), tr('Excluir definitivamente')))) return
          setBusy(true); setErr(null)
          try { await deleteClient(d.athleteId); nav('/coach', { replace: true }) } catch (e) { setErr((e as Error).message); setBusy(false) }
        }}><Trash2 className="h-4 w-4" /> {tr('Excluir cliente')}</button>
      </div>
      <p className="text-xs text-mist-400">{tr('Conta duplicada? Exclua a que não tem treinos nem questionário.')}</p>
    </div>
  )
}
