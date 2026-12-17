import { ArrowRight, CheckCircle2, ChevronRight, Clock, Info, Play, Plus, Repeat } from 'lucide-react'
import { intensityOf } from '../../lib/intensity'
import { ExercisePicker } from '../../components/ExercisePicker'
import type { ProgramExercise } from '../../lib/types'
import { TrainingTabs } from '../../components/Layout'
import { exName } from '../../lib/exerciseText'
import { Fragment, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ExerciseImage } from '../../components/ExerciseImage'
import { TargetMusclesCard } from '../../components/MuscleCards'
import { Empty, ErrorBox, PageHeader, Section, Spinner, fmtDate } from '../../components/ui'
import { athleteAddExercise, athleteSwapExercise, canMarkDone, startSession } from '../../lib/api'
import { DoneToggle } from '../../components/DoneToggle'
import { useAthleteData } from '../../lib/AthleteDataContext'
import {
  weekdayName, completedSessions, fmtKg, formatRest, previousPerformance, repsLabel, rirLabel, volume, weekStatus,
  timeUnit,
} from '../../lib/progression'
import { locale, tr } from '../../lib/i18n'
import { BlockHeader } from '../../components/BlockHeader'
import { blockOf, hasBlocks } from '../../lib/blocks'

export function ProgramPage() {
  const { data, loading, error, reload, week, phase, base } = useAthleteData()
  if (loading) return <Spinner />
  if (error || !data?.program) return <ErrorBox message={error ?? tr('Nenhum programa ativo')} onRetry={reload} />
  const days = [...data.days].sort((a, b) => a.position - b.position)
  const ws = weekStatus(week, days, data.sessions)

  return (
    <div className="animate-in">
      {!base && <TrainingTabs />}
      <PageHeader title={tr('Meu programa')} subtitle={tr('{name} · início {date}', { name: tr(data.program.name), date: fmtDate(data.program.start_date, { day: '2-digit', month: 'short', year: 'numeric' }) })} />

      <div className="card-glow p-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs tracking-wider text-mist-300 uppercase">{tr('Semana')} {week} {tr('de')} {data.program.weeks}</p>
            <p className="h-display mt-1 text-xl font-semibold">{phase ? tr(phase.label) : '—'}</p>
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
        <summary className="flex cursor-pointer items-center gap-2 font-medium"><Info className="h-4 w-4 text-violet-brand" /> {tr('O que é RIR?')}</summary>
        <p className="mt-2 text-mist-300">
          <b>{tr('RIR = repetições em reserva.')}</b> {tr('É quantas repetições você ainda conseguiria fazer com boa técnica ao terminar a série. RIR 3 = terminou com 3 reps “sobrando”. A cada fase o esforço aumenta:')}
        </p>
        <ul className="mt-2 space-y-1 text-mist-300">
          {data.phases.map((p) => (
            <li key={p.id} className="flex justify-between"><span>{tr('Semanas')} {p.week_from}–{p.week_to} · {tr(p.label)}</span><b className="text-pink-brand">{rirLabel(p)}</b></li>
          ))}
        </ul>
      </details>

      <Section title={tr('Treinos da semana {n}', { n: week })}>
        {canMarkDone && <p className="mb-2 text-xs text-mist-400">{tr('Toque no círculo para marcar o treino como feito.')}</p>}
        <div className="space-y-3">
          {days.map((d) => (
            <div key={d.id} className="card flex items-center gap-2 p-3 transition hover:border-violet-brand/50" data-testid="week-day">
            <Link to={`/treinos/dia/${d.id}`} className="flex min-w-0 flex-1 items-center gap-4 p-1">
              <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${ws.completedDayIds.has(d.id) ? 'bg-ok/15 text-ok' : 'bg-violet-deep/60 text-violet-brand'}`}>
                {ws.completedDayIds.has(d.id) && !canMarkDone ? <CheckCircle2 className="h-6 w-6" /> : <span className="h-display text-lg font-semibold">{d.position}</span>}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs tracking-wide text-mist-400 uppercase">{weekdayName(d.weekday)}</p>
                <p className="h-display text-lg font-semibold">{tr(d.name)}</p>
                <p className="text-sm text-mist-400">{tr(d.focus)}</p>
              </div>
              <ChevronRight className="h-5 w-5 text-mist-400" />
            </Link>
            <DoneToggle day={d} week={week} fallback={<span />} />
            </div>
          ))}
        </div>
      </Section>

      <SessionHistory />
    </div>
  )
}

export function SessionHistory({ title = tr('Histórico de treinos') }: { title?: string }) {
  const { data, base } = useAthleteData()
  if (!data) return null
  const done = completedSessions(data.sessions).reverse()
  return (
    <Section title={title}>
      {done.length === 0 ? (
        <Empty title={tr('Nenhum treino concluído ainda')}>{tr('Os treinos finalizados aparecem aqui.')}</Empty>
      ) : (
        <div className="space-y-2">
          {done.map((s) => {
            const day = data.days.find((d) => d.id === s.program_day_id) ?? data.archivedDays?.find((d) => d.id === s.program_day_id)
            const ss = data.sets.filter((r) => r.session_id === s.id && r.completed)
            return (
              <Link key={s.id} to={`${base}/historico/${s.id}`} className="card flex items-center gap-3 p-4 transition hover:border-violet-brand/50">
                <div className="w-12 shrink-0 text-center">
                  <p className="h-display text-lg leading-none font-semibold">{fmtDate(s.completed_at ?? s.started_at, { day: '2-digit' })}</p>
                  <p className="text-[11px] text-mist-400 uppercase">{fmtDate(s.completed_at ?? s.started_at, { month: 'short' })}</p>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{day?.name ?? tr('Treino')}{intensityOf(s.intensity) && <span className="ml-2 text-sm" title={tr(intensityOf(s.intensity)!.label)}>{intensityOf(s.intensity)!.emoji}</span>}</p>
                  <p className="text-xs text-mist-400">{tr('Semana')} {s.week_number} · {s.marked_by && !ss.length ? tr('Marcado como feito') : <>{ss.length} {tr('séries ·')} {Math.round(volume(ss)).toLocaleString(locale())} {tr('kg de volume')}</>}</p>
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
  const { data, loading, error, reload, week, phase, pesForDay, exerciseById, setData, readOnly } = useAthleteData()
  const nav = useNavigate()
  const [busy, setBusy] = useState(false)
  const [picker, setPicker] = useState<{ mode: 'swap'; pe: ProgramExercise } | { mode: 'add' } | null>(null)
  const [pickBusy, setPickBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  if (loading) return <Spinner />
  if (error || !data?.program) return <ErrorBox message={error ?? tr('Sem programa')} onRetry={reload} />
  const day = data.days.find((d) => d.id === dayId)
  if (!day) return <ErrorBox message={tr('Treino não encontrado')} />
  const pes = pesForDay(day.id)
  const showBlocks = hasBlocks(pes.map((p) => blockOf(exerciseById(p.exercise_id))))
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
      <PageHeader back="/treinos" title={tr(day.name)} subtitle={`${weekdayName(day.weekday)} · ${tr(day.focus)}`} />
      <div className="mb-4 flex flex-wrap gap-2">
        <span className="chip">{tr('Semana')} {week}</span>
        <span className="chip !text-pink-brand">{rirLabel(phase)}</span>
        <span className="chip">{pes.length} {tr('exercícios')}</span>
        {doneThisWeek && <span className="chip !border-ok/40 !text-ok">{tr('Concluído nesta semana')}</span>}
      </div>

      <TargetMusclesCard pes={pes} />

      <div className="space-y-3">
        {pes.map((pe, i) => {
          const ex = exerciseById(pe.exercise_id)
          if (!ex) return null
          const prev = previousPerformance(ex.id, data.sessions, data.sets)
          const block = blockOf(ex), header = showBlocks && (i === 0 || blockOf(exerciseById(pes[i - 1].exercise_id)) !== block)
          return (
            <Fragment key={pe.id}>
            {header && <BlockHeader block={block} />}
            <div className="card flex gap-3 p-3 transition hover:border-violet-brand/50">
              <Link to={`/exercicios/${ex.slug}`} className="shrink-0"><ExerciseImage exercise={ex} compact /></Link>
              <Link to={`/exercicios/${ex.slug}`} className="min-w-0 flex-1 py-0.5">
                <p className="flex items-center gap-1.5 text-[11px] text-mist-400">{i + 1}.
                  {pe.athlete_change === 'swapped' && <span className="rounded-full bg-warn/15 px-1.5 text-[10px] font-semibold text-warn">{tr('trocado por você')}</span>}
                  {pe.athlete_change === 'added' && <span className="rounded-full bg-sky-400/15 px-1.5 text-[10px] font-semibold text-sky-300">{tr('adicionado por você')}</span>}
                </p>
                <p className="leading-tight font-semibold">{exName(ex)}</p>
                <p className="mt-1 text-xs text-mist-300">{block === 'cardio' && pe.sets === 1 ? repsLabel(pe, ex.tracking, timeUnit(ex)) : <>{pe.sets} {tr('séries ×')} {repsLabel(pe, ex.tracking, timeUnit(ex))}</>}</p>
                <p className="mt-0.5 flex items-center gap-1 text-xs text-mist-400">{pe.rest_seconds > 0 && <><Clock className="h-3 w-3" /> {formatRest(pe.rest_seconds)}</>}
                  {pe.target_load_kg != null && <span className="ml-2 text-pink-brand">{tr('Meta:')} {fmtKg(pe.target_load_kg)}</span>}
                  {pe.target_load_kg == null && prev && ex.tracking === 'weight' && <span className="ml-2">{tr('Últ.:')} {prev.sets.map((s) => s.weight_kg ?? 0).join('/')} kg</span>}
                </p>
              </Link>
              {!readOnly && !existing && (
                <button onClick={() => setPicker({ mode: 'swap', pe })} className="flex h-10 w-10 shrink-0 items-center justify-center self-center rounded-full border border-ink-600 text-mist-300 hover:border-violet-brand hover:text-white" aria-label={tr('Trocar {name}', { name: exName(ex) })} title={tr('Trocar exercício')}>
                  <Repeat className="h-4 w-4" />
                </button>
              )}
            </div>
            </Fragment>
          )
        })}
      </div>

      {!readOnly && (
        existing
          ? <p className="mt-3 text-center text-xs text-mist-400">{tr('Para trocar ou adicionar exercícios, finalize ou descarte o treino em andamento.')}</p>
          : <button onClick={() => setPicker({ mode: 'add' })} className="btn btn-ghost mt-3 w-full text-sm"><Plus className="h-4 w-4" /> {tr('Adicionar exercício')}</button>
      )}
      {!readOnly && pes.some((p) => p.athlete_change) && <p className="mt-2 text-center text-xs text-mist-400">{tr('Seu treinador vê as alterações que você fizer.')}</p>}

      {picker && (
        <ExercisePicker
          exercises={data.exercises}
          title={picker.mode === 'swap' ? tr('Trocar exercício') : tr('Adicionar exercício')}
          similarTo={picker.mode === 'swap' ? exerciseById(picker.pe.exercise_id) : undefined}
          excludeIds={pes.map((p) => p.exercise_id)}
          busy={pickBusy}
          onClose={() => setPicker(null)}
          onPick={async (ex) => {
            setPickBusy(true); setErr(null)
            try {
              if (picker.mode === 'swap') {
                const row = await athleteSwapExercise(picker.pe.id, ex.id)
                setData((d) => ({ ...d, programExercises: d.programExercises.map((p) => (p.id === row.id ? row : p)) }))
              } else {
                const row = await athleteAddExercise(day.id, ex.id)
                setData((d) => ({ ...d, programExercises: [...d.programExercises, row] }))
              }
              setPicker(null)
            } catch (e) { setErr(e instanceof Error ? e.message : String(e)) } finally { setPickBusy(false) }
          }}
        />
      )}

      {err && <div className="mt-4"><ErrorBox message={err} /></div>}
      {otherInProgress && !existing && (
        <p className="mt-4 rounded-2xl bg-warn/10 p-3 text-sm text-warn">
          {tr('Você tem outro treino em andamento.')} <Link className="underline" to={`/treino/${otherInProgress.id}`}>{tr('Abrir')}</Link>
        </p>
      )}
      <div className="no-print sticky bottom-[84px] z-20 mt-6 md:bottom-4">
        <button className="btn btn-primary w-full text-base" onClick={start} disabled={busy}>
          <Play className="h-5 w-5" /> {existing ? tr('Continuar treino') : doneThisWeek ? tr('Treinar novamente') : tr('Iniciar treino')} <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}
