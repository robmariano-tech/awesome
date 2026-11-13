import { ArrowRight, CalendarCheck2, CheckCircle2, Flame, MessageSquareQuote, Scale, Trophy } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth/AuthProvider'
import { WeeklyMuscleCard } from '../../components/MuscleCards'
import { Empty, ErrorBox, ProgressRing, Section, Spinner, Stat, fmtDate } from '../../components/ui'
import { useAthleteData } from '../../lib/AthleteDataContext'
import {
  WEEKDAYS_PT, completedSessions, exerciseHistory, fmtKg, isBlockFinished, nextWorkout, rirLabel, weekStatus,
} from '../../lib/progression'

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
}

export function Dashboard() {
  const { profile } = useAuth()
  const { data, loading, error, reload, week, phase, pesForDay } = useAthleteData()
  const nav = useNavigate()
  if (loading) return <Spinner />
  if (error || !data) return <ErrorBox message={error ?? 'Sem dados'} onRetry={reload} />
  if (!data.program) return <Empty title="Nenhum programa ativo">Fale com seu treinador para ativar o programa.</Empty>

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
        <h1 className="h-display mt-1 text-3xl font-semibold">Olá, {firstName || 'atleta'} <span className="text-gradient">✦</span></h1>
        <p className="mt-1 text-sm text-mist-400">Força hoje, forma amanhã. Vamos para mais um treino.</p>
      </div>

      {/* Week hero */}
      <div className="card-glow p-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs tracking-wider text-mist-300 uppercase">Semana atual</p>
            <p className="h-display mt-1 text-4xl font-semibold">
              {week}<span className="text-xl text-mist-400">/{data.program.weeks}</span>
            </p>
            <p className="mt-1 text-sm text-mist-300">{phase?.label} · <span className="text-pink-brand">{rirLabel(phase)}</span></p>
          </div>
          <ProgressRing value={ws.done} total={ws.total} size={86} />
        </div>
        <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-black/30">
          <div className="h-full rounded-full bg-gradient-to-r from-violet-brand to-pink-brand" style={{ width: `${(week / data.program.weeks) * 100}%` }} />
        </div>
        <p className="mt-2 text-xs text-mist-400">Treinos desta semana: {ws.done} de {ws.total} concluídos</p>
      </div>

      {/* Next workout */}
      {inProgress ? (
        <button onClick={() => nav(`/treino/${inProgress.id}`)} className="card flex w-full items-center gap-4 border-pink-brand/40 p-5 text-left">
          <Flame className="h-8 w-8 shrink-0 text-pink-brand" />
          <div className="flex-1">
            <p className="eyebrow !text-pink-brand">Treino em andamento</p>
            <p className="h-display mt-1 text-lg font-semibold">{days.find((d) => d.id === inProgress.program_day_id)?.name}</p>
            <p className="text-sm text-mist-400">Continue de onde parou</p>
          </div>
          <ArrowRight className="h-5 w-5 text-mist-300" />
        </button>
      ) : next && !finished ? (
        <div className="card p-5">
          <p className="eyebrow">Próximo treino · {WEEKDAYS_PT[next.weekday]}</p>
          <div className="mt-2 flex items-end justify-between gap-3">
            <div>
              <p className="h-display text-2xl font-semibold">{next.name}</p>
              <p className="text-sm text-mist-400">{next.focus} · {pesForDay(next.id).length} exercícios</p>
            </div>
          </div>
          <Link to={`/treinos/dia/${next.id}`} className="btn btn-primary mt-4 w-full">Ver treino e começar <ArrowRight className="h-4 w-4" /></Link>
        </div>
      ) : (
        <div className="card flex items-center gap-4 p-5">
          <CheckCircle2 className="h-8 w-8 text-ok" />
          <div>
            <p className="font-semibold">{finished ? 'Bloco de 8 semanas concluído!' : 'Semana completa!'}</p>
            <p className="text-sm text-mist-400">{finished ? 'Converse com seu treinador sobre o próximo bloco.' : 'Ótimo trabalho. Descanse e volte na próxima semana.'}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Treinos concluídos" value={total} hint="desde o início" accent />
        <Stat label="Semana" value={`${ws.done}/${ws.total}`} hint="adesão semanal" />
        <Stat label="Peso atual" value={latestBM ? fmtKg(latestBM.weight_kg) : '—'} hint={latestBM ? fmtDate(latestBM.measured_on) : <Link className="text-pink-brand" to="/corpo">Registrar</Link>} />
        <Stat label="Meta de esforço" value={rirLabel(phase)} hint="repetições em reserva" />
      </div>

      {lastNote && (
        <div className="card flex gap-3 border-violet-brand/30 p-4">
          <MessageSquareQuote className="h-5 w-5 shrink-0 text-violet-brand" />
          <div className="min-w-0">
            <p className="text-xs text-mist-400">Recado do treinador · {fmtDate(lastNote.created_at)}</p>
            <p className="mt-1 text-sm whitespace-pre-line">{lastNote.body}</p>
          </div>
        </div>
      )}

      <Section title="Seu corpo nesta semana">
        <WeeklyMuscleCard week={week} />
      </Section>

      <Section title="Agenda da semana">
        <div className="grid gap-3 md:grid-cols-3">
          {days.map((d) => {
            const done = ws.completedDayIds.has(d.id)
            return (
              <Link key={d.id} to={`/treinos/dia/${d.id}`} className={`card flex items-center gap-3 p-4 transition hover:border-violet-brand/50 ${done ? 'opacity-80' : ''}`}>
                <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-xs font-bold ${done ? 'bg-ok/15 text-ok' : 'bg-violet-deep/60 text-violet-brand'}`}>
                  {done ? <CheckCircle2 className="h-5 w-5" /> : WEEKDAYS_PT[d.weekday].slice(0, 3).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="font-semibold">{d.name}</p>
                  <p className="truncate text-xs text-mist-400">{WEEKDAYS_PT[d.weekday]} · {d.focus}</p>
                </div>
              </Link>
            )
          })}
        </div>
      </Section>

      <Section title="Destaques de força" action={<Link to="/evolucao" className="text-xs text-pink-brand">Ver tudo</Link>}>
        {highlights.length ? (
          <div className="space-y-2">
            {highlights.map((h) => (
              <div key={h.e.id} className="card flex items-center gap-3 p-4">
                <Trophy className="h-5 w-5 shrink-0 text-pink-brand" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{h.e.name_pt}</p>
                  <p className="text-xs text-mist-400">{h.sessions} sessões registradas</p>
                </div>
                <div className="text-right text-sm">
                  <span className="text-mist-400">{fmtKg(h.first)} → </span>
                  <span className="font-semibold">{fmtKg(h.last)}</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <Empty icon={<CalendarCheck2 className="h-7 w-7" />} title="Seus recordes aparecem aqui">Complete o primeiro treino para começar a acompanhar a evolução.</Empty>
        )}
      </Section>

      {!latestBM && (
        <Link to="/corpo" className="card flex items-center gap-3 p-4">
          <Scale className="h-5 w-5 text-violet-brand" />
          <p className="flex-1 text-sm">Registre seu peso e medidas iniciais para acompanhar a composição corporal.</p>
          <ArrowRight className="h-4 w-4 text-mist-400" />
        </Link>
      )}
    </div>
  )
}
