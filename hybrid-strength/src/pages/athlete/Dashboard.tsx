import { ArrowRight, CalendarCheck2, CheckCircle2, ClipboardList, Flame, MessageSquareQuote, Scale, Trophy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { canUseIntake, getIntake } from '../../lib/api'
import { CycleHomeCard } from '../../components/CycleCards'
import { exName } from '../../lib/exerciseText'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { DoneToggle } from '../../components/DoneToggle'
import { canMarkDone } from '../../lib/api'
import { WorkoutResultCard } from '../../components/WorkoutResultCard'
import { useAuth } from '../../auth/AuthProvider'
import { WeeklyMuscleCard } from '../../components/MuscleCards'
import { Empty, ErrorBox, ProgressRing, Section, Spinner, Stat, fmtDate } from '../../components/ui'
import { useAthleteData } from '../../lib/AthleteDataContext'
import {
  weekdayName, completedSessions, exerciseHistory, fmtKg, isBlockFinished, nextWorkout, rirLabel, weekStatus,
} from '../../lib/progression'
import { tr } from '../../lib/i18n'
import { HydrationCard } from './AiCoach'
import { useAnnouncements } from '../Messages'
import { Megaphone } from 'lucide-react'

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? tr('Bom dia') : h < 18 ? tr('Boa tarde') : tr('Boa noite')
}

export function Dashboard() {
  const { profile } = useAuth()
  const { data, loading, error, reload, week, phase, pesForDay } = useAthleteData()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const justSaved = params.get('treino')
  if (loading) return <Spinner />
  if (error || !data) return <ErrorBox message={error ?? tr('Sem dados')} onRetry={reload} />
  if (!data.program) return <Empty title={tr('Nenhum programa ativo')}>{tr('Fale com seu treinador para ativar o programa.')}</Empty>

  const days = [...data.days].sort((a, b) => a.position - b.position)
  const ws = weekStatus(week, days, data.sessions)
  const next = nextWorkout(week, days, data.sessions)
  const inProgress = data.sessions.find((s) => s.status === 'in_progress')
  const total = completedSessions(data.sessions).length
  const latestBM = [...data.measurements].reverse().find((m) => m.weight_kg != null)
  const finished = isBlockFinished(data.program)
  const firstName = (profile?.full_name || data.profile.full_name || '').split(' ')[0]
  const lastNote = data.notes[0]

  // Strength highlights: biggest improvements first → latest top weight
  const highlights = data.exercises
    .filter((e) => e.tracking === 'weight')
    .map((e) => {
      const h = exerciseHistory(e.id, data.sessions, data.sets).filter((p) => p.topKg != null && p.topKg > 0)
      if (h.length < 1) return null
      return { e, first: h[0].topKg!, last: h[h.length - 1].topKg!, sessions: h.length }
    })
    .filter((x): x is NonNullable<typeof x> => !!x)
    .sort((a, b) => (b.last - b.first) - (a.last - a.first))
    .slice(0, 3)

  return (
    <div className="animate-in space-y-5">
      <div>
        <p className="eyebrow">{greeting()}</p>
        <h1 className="h-display mt-1 text-3xl font-semibold">{tr('Olá,')} {firstName || tr('atleta')} <span className="text-gradient">✦</span></h1>
        <p className="mt-1 text-sm text-mist-400">{tr('Força hoje, forma amanhã. Vamos para mais um treino.')}</p>
      </div>

      {justSaved && <WorkoutResultCard justSavedId={justSaved} />}

      {/* Week hero */}
      <div className="card-glow p-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs tracking-wider text-mist-300 uppercase">{tr('Semana atual')}</p>
            <p className="h-display mt-1 text-4xl font-semibold">
              {week}<span className="text-xl text-mist-400">/{data.program.weeks}</span>
            </p>
            <p className="mt-1 text-sm text-mist-300">{tr(phase?.label ?? '')} · <span className="text-pink-brand">{rirLabel(phase)}</span></p>
          </div>
          <ProgressRing value={ws.done} total={ws.total} size={86} />
        </div>
        <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-black/30">
          <div className="h-full rounded-full bg-gradient-to-r from-violet-brand to-pink-brand" style={{ width: `${(week / data.program.weeks) * 100}%` }} />
        </div>
        <p className="mt-2 text-xs text-mist-400">{tr('Treinos desta semana:')} {ws.done} {tr('de')} {ws.total} {tr('concluídos')}</p>
      </div>

      {/* Next workout */}
      {inProgress ? (
        <button onClick={() => nav(`/treino/${inProgress.id}`)} className="card flex w-full items-center gap-4 border-pink-brand/40 p-5 text-left">
          <Flame className="h-8 w-8 shrink-0 text-pink-brand" />
          <div className="flex-1">
            <p className="eyebrow !text-pink-brand">{tr('Treino em andamento')}</p>
            <p className="h-display mt-1 text-lg font-semibold">{days.find((d) => d.id === inProgress.program_day_id)?.name}</p>
            <p className="text-sm text-mist-400">{tr('Continue de onde parou')}</p>
          </div>
          <ArrowRight className="h-5 w-5 text-mist-300" />
        </button>
      ) : next && !finished ? (
        <div className="card p-5">
          <p className="eyebrow">{tr('Próximo treino ·')} {weekdayName(next.weekday)}</p>
          <div className="mt-2 flex items-end justify-between gap-3">
            <div>
              <p className="h-display text-2xl font-semibold">{tr(next.name)}</p>
              <p className="text-sm text-mist-400">{tr(next.focus)} · {pesForDay(next.id).length} {tr('exercícios')}</p>
            </div>
          </div>
          <Link to={`/treinos/dia/${next.id}`} className="btn btn-primary mt-4 w-full">{tr('Ver treino e começar')} <ArrowRight className="h-4 w-4" /></Link>
        </div>
      ) : (
        <div className="card flex items-center gap-4 p-5">
          <CheckCircle2 className="h-8 w-8 text-ok" />
          <div>
            <p className="font-semibold">{finished ? tr('Bloco de {n} semanas concluído!', { n: data.program.weeks }) : tr('Semana completa!')}</p>
            <p className="text-sm text-mist-400">{finished ? tr('Converse com seu treinador sobre o próximo bloco.') : tr('Ótimo trabalho. Descanse e volte na próxima semana.')}</p>
          </div>
        </div>
      )}

      {!justSaved && <WorkoutResultCard />}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={tr('Treinos concluídos')} value={total} hint={tr('desde o início')} accent />
        <Stat label={tr('Semana')} value={`${ws.done}/${ws.total}`} hint={tr('adesão semanal')} />
        <Stat label={tr('Peso atual')} value={latestBM ? fmtKg(latestBM.weight_kg) : '—'} hint={latestBM ? fmtDate(latestBM.measured_on) : <Link className="text-pink-brand" to="/corpo">{tr('Registrar')}</Link>} />
        <Stat label={tr('Meta de esforço')} value={rirLabel(phase)} hint={tr('repetições em reserva')} />
      </div>

      <IntakeReminder athleteId={data.athleteId} />
      <CycleHomeCard athleteId={data.athleteId} />
      <WeeklyCheckIn last={data.measurements.length ? [...data.measurements].sort((x, y) => x.measured_on.localeCompare(y.measured_on)).at(-1)!.measured_on : null} />

      {lastNote && (
        <div className="card flex gap-3 border-violet-brand/30 p-4">
          <MessageSquareQuote className="h-5 w-5 shrink-0 text-violet-brand" />
          <div className="min-w-0">
            <p className="text-xs text-mist-400">{tr('Recado do treinador ·')} {fmtDate(lastNote.created_at)}</p>
            <p className="mt-1 text-sm whitespace-pre-line">{lastNote.body}</p>
          </div>
        </div>
      )}

      <Section title={tr('Hidratação')} action={<Link to="/ia" className="text-xs text-pink-brand">{tr('Coach IA')}</Link>}>
        <HydrationCard compact />
      </Section>

      <LatestNotice />

      <Section title={tr('Seu corpo nesta semana')}>
        <WeeklyMuscleCard week={week} />
      </Section>

      <Section title={tr('Agenda da semana')}>
        {canMarkDone && <p className="mb-2 text-xs text-mist-400">{tr('Toque no círculo para marcar o treino como feito.')}</p>}
        <div className="grid gap-3 md:grid-cols-3">
          {days.map((d) => {
            const done = ws.completedDayIds.has(d.id)
            return (
              <div key={d.id} className="card flex items-center gap-3 p-3 transition hover:border-violet-brand/50" data-testid="week-day">
                <Link to={`/treinos/dia/${d.id}`} className={`flex min-w-0 flex-1 items-center gap-3 ${done ? 'opacity-80' : ''}`}>
                  <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-xs font-bold ${done ? 'bg-ok/15 text-ok' : 'bg-violet-deep/60 text-violet-brand'}`}>
                    {done && !canMarkDone ? <CheckCircle2 className="h-5 w-5" /> : weekdayName(d.weekday).slice(0, 3).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold">{tr(d.name)}</p>
                    <p className="truncate text-xs text-mist-400">{done ? tr('Feito ✓') : weekdayName(d.weekday)} · {tr(d.focus)}</p>
                  </div>
                </Link>
                <DoneToggle day={d} week={week} fallback={<span />} />
              </div>
            )
          })}
        </div>
      </Section>

      <Section title={tr('Destaques de força')} action={<Link to="/evolucao" className="text-xs text-pink-brand">{tr('Ver tudo')}</Link>}>
        {highlights.length ? (
          <div className="space-y-2">
            {highlights.map((h) => (
              <div key={h.e.id} className="card flex items-center gap-3 p-4">
                <Trophy className="h-5 w-5 shrink-0 text-pink-brand" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{exName(h.e)}</p>
                  <p className="text-xs text-mist-400">{h.sessions} {tr('sessões registradas')}</p>
                </div>
                <div className="text-right text-sm">
                  <span className="text-mist-400">{fmtKg(h.first)} → </span>
                  <span className="font-semibold">{fmtKg(h.last)}</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <Empty icon={<CalendarCheck2 className="h-7 w-7" />} title={tr('Seus recordes aparecem aqui')}>{tr('Complete o primeiro treino para começar a acompanhar a evolução.')}</Empty>
        )}
      </Section>

    </div>
  )
}

function LatestNotice() {
  const { items } = useAnnouncements()
  const a = items?.[0]
  if (!a) return null
  return (
    <Link to="/mensagens" className="card mt-7 flex gap-3 border-pink-brand/30 p-4">
      <Megaphone className="h-5 w-5 shrink-0 text-pink-brand" />
      <div className="min-w-0">
        <p className="text-xs text-mist-400">{tr('Aviso do treinador')} · {fmtDate(a.created_at)}</p>
        <p className="mt-0.5 font-semibold">{a.title}</p>
        {a.body && <p className="mt-0.5 line-clamp-2 text-sm text-mist-300">{a.body}</p>}
      </div>
    </Link>
  )
}

/** Weekly check-in: weight + circumferences, once every 7 days. */
/** Reminder until the initial questionnaire is answered. */
function IntakeReminder({ athleteId }: { athleteId: string }) {
  const [missing, setMissing] = useState(false)
  useEffect(() => { if (canUseIntake) void getIntake(athleteId).then((r) => setMissing(!r)).catch(() => undefined) }, [athleteId])
  if (!missing) return null
  return (
    <Link to="/questionario" className="card-glow flex items-center gap-3 p-4" data-testid="intake-reminder">
      <ClipboardList className="h-6 w-6 shrink-0 text-pink-brand" />
      <div className="flex-1">
        <p className="font-semibold">{tr('Complete seu questionário inicial')}</p>
        <p className="text-sm text-mist-300">{tr('2 minutos: saúde, objetivos e rotina — para seu treinador personalizar seu treino.')}</p>
      </div>
      <ArrowRight className="h-4 w-4 text-mist-400" />
    </Link>
  )
}

function WeeklyCheckIn({ last }: { last: string | null }) {
  const days = last ? Math.floor((Date.now() - new Date(`${last}T12:00:00`).getTime()) / 86_400_000) : null
  if (days != null && days < 7) return null
  return (
    <Link to="/corpo?novo=1" className="card-glow flex items-center gap-3 p-4" data-testid="weekly-checkin">
      <Scale className="h-6 w-6 shrink-0 text-pink-brand" />
      <div className="flex-1">
        <p className="font-semibold">{tr('Check-in semanal')}</p>
        <p className="text-sm text-mist-300">{days == null ? tr('Registre seu peso e suas medidas iniciais (cintura, quadril, coxa, peito, braço).') : tr('Já faz {n} dias desde a última medida. Registre peso e medidas desta semana.', { n: days })}</p>
      </div>
      <ArrowRight className="h-4 w-4 text-mist-400" />
    </Link>
  )
}
