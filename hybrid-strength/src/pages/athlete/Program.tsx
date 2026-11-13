import { ArrowRight, CheckCircle2, ChevronRight, Clock, Info, Play } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ExerciseImage } from '../../components/ExerciseImage'
import { TargetMusclesCard } from '../../components/MuscleCards'
import { Empty, ErrorBox, PageHeader, Section, Spinner, fmtDate } from '../../components/ui'
import { startSession } from '../../lib/api'
import { useAthleteData } from '../../lib/AthleteDataContext'
import {
  WEEKDAYS_PT, completedSessions, fmtKg, formatRest, previousPerformance, repsLabel, rirLabel, volume, weekStatus,
} from '../../lib/progression'

export function ProgramPage() {
  const { data, loading, error, reload, week, phase } = useAthleteData()
  if (loading) return <Spinner />
  if (error || !data?.program) return <ErrorBox message={error ?? 'Nenhum programa ativo'} onRetry={reload} />
  const days = [...data.days].sort((a, b) => a.position - b.position)
  const ws = weekStatus(week, days, data.sessions)

  return (
    <div className="animate-in">
      <PageHeader title="Meu programa" subtitle={`${data.program.name} · início ${fmtDate(data.program.start_date, { day: '2-digit', month: 'short', year: 'numeric' })}`} />

      <div className="card-glow p-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs tracking-wider text-mist-300 uppercase">Semana {week} de {data.program.weeks}</p>
            <p className="h-display mt-1 text-xl font-semibold">{phase?.label ?? '—'}</p>
          </div>
          <span className="rounded-full bg-black/30 px-3 py-1.5 text-sm font-semibold text-pink-brand">{rirLabel(phase)}</span>
        </div>
        <div className="mt-4 grid grid-cols-8 gap-1">
          {Array.from({ length: data.program.weeks }, (_, i) => i + 1).map((w) => {
            const st = weekStatus(w, days, data.sessions)
            return (
              <div key={w} className="text-center">
                <div className={`h-2 rounded-full ${w < week ? (st.done === st.total ? 'bg-ok' : 'bg-violet-brand/60') : w === week ? 'bg-pink-brand' : 'bg-black/30'}`} />
                <span className={`mt-1 block text-[10px] ${w === week ? 'text-white' : 'text-mist-400'}`}>S{w}</span>
              </div>
            )
          })}
        </div>
      </div>

      <details className="card mt-3 p-4 text-sm">
        <summary className="flex cursor-pointer items-center gap-2 font-medium"><Info className="h-4 w-4 text-violet-brand" /> O que é RIR?</summary>
        <p className="mt-2 text-mist-300">
          <b>RIR = repetições em reserva.</b> É quantas repetições você ainda conseguiria fazer com boa técnica ao terminar a série.
          RIR 3 = terminou com 3 reps “sobrando”. A cada fase o esforço aumenta:
        </p>
        <ul className="mt-2 space-y-1 text-mist-300">
          {data.phases.map((p) => (
            <li key={p.id} className="flex justify-between"><span>Semanas {p.week_from}–{p.week_to} · {p.label}</span><b className="text-pink-brand">{rirLabel(p)}</b></li>
          ))}
        </ul>
      </details>

      <Section title={`Treinos da semana ${week}`}>
        <div className="space-y-3">
          {days.map((d) => (
            <Link key={d.id} to={`/treinos/dia/${d.id}`} className="card flex items-center gap-4 p-4 transition hover:border-violet-brand/50">
              <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${ws.completedDayIds.has(d.id) ? 'bg-ok/15 text-ok' : 'bg-violet-deep/60 text-violet-brand'}`}>
                {ws.completedDayIds.has(d.id) ? <CheckCircle2 className="h-6 w-6" /> : <span className="h-display text-lg font-semibold">{d.position}</span>}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs tracking-wide text-mist-400 uppercase">{WEEKDAYS_PT[d.weekday]}</p>
                <p className="h-display text-lg font-semibold">{d.name}</p>
                <p className="text-sm text-mist-400">{d.focus}</p>
              </div>
              <ChevronRight className="h-5 w-5 text-mist-400" />
            </Link>
          ))}
        </div>
      </Section>

      <SessionHistory />
    </div>
  )
}

export function SessionHistory({ title = 'Histórico de treinos' }: { title?: string }) {
  const { data, base } = useAthleteData()
  if (!data) return null
  const done = completedSessions(data.sessions).reverse()
  return (
    <Section title={title}>
      {done.length === 0 ? (
        <Empty title="Nenhum treino concluído ainda">Os treinos finalizados aparecem aqui.</Empty>
      ) : (
        <div className="space-y-2">
          {done.map((s) => {
            const day = data.days.find((d) => d.id === s.program_day_id)
            const ss = data.sets.filter((r) => r.session_id === s.id && r.completed)
            return (
              <Link key={s.id} to={`${base}/historico/${s.id}`} className="card flex items-center gap-3 p-4 transition hover:border-violet-brand/50">
                <div className="w-12 shrink-0 text-center">
                  <p className="h-display text-lg leading-none font-semibold">{fmtDate(s.completed_at ?? s.started_at, { day: '2-digit' })}</p>
                  <p className="text-[11px] text-mist-400 uppercase">{fmtDate(s.completed_at ?? s.started_at, { month: 'short' })}</p>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{day?.name ?? 'Treino'}</p>
                  <p className="text-xs text-mist-400">Semana {s.week_number} · {ss.length} séries · {Math.round(volume(ss)).toLocaleString('pt-BR')} kg de volume</p>
                </div>
                <ChevronRight className="h-4 w-4 text-mist-400" />
              </Link>
            )
          })}
        </div>
      )}
    </Section>
  )
}

export function DayPreview() {
  const { dayId } = useParams()
  const { data, loading, error, reload, week, phase, pesForDay, exerciseById, setData } = useAthleteData()
  const nav = useNavigate()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  if (loading) return <Spinner />
  if (error || !data?.program) return <ErrorBox message={error ?? 'Sem programa'} onRetry={reload} />
  const day = data.days.find((d) => d.id === dayId)
  if (!day) return <ErrorBox message="Treino não encontrado" />
  const pes = pesForDay(day.id)
  const existing = data.sessions.find((s) => s.program_day_id === day.id && s.status === 'in_progress')
  const doneThisWeek = data.sessions.find((s) => s.program_day_id === day.id && s.status === 'completed' && s.week_number === week)
  const otherInProgress = data.sessions.find((s) => s.status === 'in_progress' && s.program_day_id !== day.id)

  async function start() {
    if (existing) return nav(`/treino/${existing.id}`)
    setBusy(true); setErr(null)
    try {
      const s = await startSession({ athleteId: data!.athleteId, programId: data!.program!.id, dayId: day!.id, week })
      setData((d) => ({ ...d, sessions: [...d.sessions, s] }))
      nav(`/treino/${s.id}`)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
      setBusy(false)
    }
  }

  return (
    <div className="animate-in">
      <PageHeader back="/treinos" title={day.name} subtitle={`${WEEKDAYS_PT[day.weekday]} · ${day.focus}`} />
      <div className="mb-4 flex flex-wrap gap-2">
        <span className="chip">Semana {week}</span>
        <span className="chip !text-pink-brand">{rirLabel(phase)}</span>
        <span className="chip">{pes.length} exercícios</span>
        {doneThisWeek && <span className="chip !border-ok/40 !text-ok">Concluído nesta semana</span>}
      </div>

      <TargetMusclesCard pes={pes} />

      <div className="space-y-3">
        {pes.map((pe, i) => {
          const ex = exerciseById(pe.exercise_id)
          if (!ex) return null
          const prev = previousPerformance(ex.id, data.sessions, data.sets)
          return (
            <Link key={pe.id} to={`/exercicios/${ex.slug}`} className="card flex gap-3 p-3 transition hover:border-violet-brand/50">
              <ExerciseImage exercise={ex} compact />
              <div className="min-w-0 flex-1 py-0.5">
                <p className="text-[11px] text-mist-400">{i + 1}.</p>
                <p className="leading-tight font-semibold">{ex.name_pt}</p>
                <p className="mt-1 text-xs text-mist-300">{pe.sets} séries × {repsLabel(pe, ex.tracking)}</p>
                <p className="mt-0.5 flex items-center gap-1 text-xs text-mist-400"><Clock className="h-3 w-3" /> {formatRest(pe.rest_seconds)}
                  {pe.target_load_kg != null && <span className="ml-2 text-pink-brand">Meta: {fmtKg(pe.target_load_kg)}</span>}
                  {pe.target_load_kg == null && prev && ex.tracking === 'weight' && <span className="ml-2">Últ.: {prev.sets.map((s) => s.weight_kg ?? 0).join('/')} kg</span>}
                </p>
              </div>
            </Link>
          )
        })}
      </div>

      {err && <div className="mt-4"><ErrorBox message={err} /></div>}
      {otherInProgress && !existing && (
        <p className="mt-4 rounded-2xl bg-warn/10 p-3 text-sm text-warn">
          Você tem outro treino em andamento. <Link className="underline" to={`/treino/${otherInProgress.id}`}>Abrir</Link>
        </p>
      )}
      <div className="no-print sticky bottom-[84px] z-20 mt-6 md:bottom-4">
        <button className="btn btn-primary w-full text-base" onClick={start} disabled={busy}>
          <Play className="h-5 w-5" /> {existing ? 'Continuar treino' : doneThisWeek ? 'Treinar novamente' : 'Iniciar treino'} <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}
