import { AlertCircle, Trophy, TrendingUp } from 'lucide-react'
import { ProgressTabs } from '../../components/Layout'
import { exName } from '../../lib/exerciseText'
import { useState, type ReactNode } from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Diff, Empty, ErrorBox, PageHeader, Section, Spinner, Stat, fmtDate } from '../../components/ui'
import { useAthleteData } from '../../lib/AthleteDataContext'
import {
  completedSessions, exerciseHistory, feedbackFor, fmtKg, isStalled, personalRecord, recommend, repsLabel, setsFor,
  timeUnit,
} from '../../lib/progression'
import type { Exercise, ProgramExercise } from '../../lib/types'
import { locale, tr } from '../../lib/i18n'

export const chartTheme = {
  grid: '#2a2235',
  axis: '#8f86a0',
  tooltip: { background: '#17131d', border: '1px solid #352b45', borderRadius: 12, color: '#ece8f3', fontSize: 12 },
}

export function ProgressPage() {
  const { data, loading, error, reload, pesForDay, readOnly } = useAthleteData()
  if (loading) return <Spinner />
  if (error || !data) return <ErrorBox message={error ?? tr('Sem dados')} onRetry={reload} />
  const days = [...data.days].sort((a, b) => a.position - b.position)
  const sessions = completedSessions(data.sessions)
  const prs = data.exercises.filter((e) => e.tracking === 'weight')
    .map((e) => ({ e, pr: personalRecord(e.id, data.sessions, data.sets) }))
    .filter((x) => x.pr.maxKg != null && x.pr.maxKg > 0)
  const totalVol = data.sets.filter((s) => s.completed && sessions.some((x) => x.id === s.session_id)).reduce((a, s) => a + Number(s.weight_kg ?? 0) * (s.reps ?? 0), 0)

  return (
    <div className="animate-in">
      {!readOnly && <ProgressTabs />}
      <PageHeader title={tr('Evolução de força')} subtitle={tr('Cargas, repetições, recordes e sugestões de progressão')} />
      <div className="grid grid-cols-3 gap-3">
        <Stat label={tr('Treinos')} value={sessions.length} accent />
        <Stat label={tr('Recordes')} value={prs.length} />
        <Stat label={tr('Volume total')} value={`${(totalVol / 1000).toLocaleString(locale(), { maximumFractionDigits: 1 })} t`} />
      </div>

      {sessions.length === 0 && <div className="mt-5"><Empty icon={<TrendingUp className="h-7 w-7" />} title={tr('Sem dados ainda')}>{tr('Complete seu primeiro treino para ver a evolução.')}</Empty></div>}

      {days.map((d) => (
        <Section key={d.id} title={tr(d.name)}>
          <div className="space-y-3">
            {pesForDay(d.id).map((pe) => {
              const ex = data.exercises.find((e) => e.id === pe.exercise_id)
              return ex ? <ExerciseProgressCard key={pe.id} pe={pe} ex={ex} /> : null
            })}
          </div>
        </Section>
      ))}
    </div>
  )
}

export function ExerciseProgressCard({ pe, ex }: { pe: ProgramExercise; ex: Exercise }) {
  const { data, phase } = useAthleteData()
  const [open, setOpen] = useState(false)
  const hist = exerciseHistory(ex.id, data!.sessions, data!.sets)
  const pr = personalRecord(ex.id, data!.sessions, data!.sets)
  const last = hist[hist.length - 1], prev = hist[hist.length - 2]
  const stalled = isStalled(hist, ex.tracking)
  const lastSets = last ? setsFor(data!.sets, last.sessionId, data!.sets.find((s) => s.session_id === last.sessionId && s.exercise_id === ex.id)!.program_exercise_id) : []
  const rec = last ? recommend(pe, ex, lastSets, feedbackFor(data!.feedback, last.sessionId, lastSets[0]?.program_exercise_id ?? pe.id), phase) : null
  const isW = ex.tracking === 'weight'

  return (
    <div className="card p-4">
      <button className="w-full text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-semibold">{exName(ex)}</p>
            <p className="text-xs text-mist-400">{pe.sets} × {repsLabel(pe, ex.tracking, timeUnit(ex))} · {hist.length} {tr('sessões')}</p>
          </div>
          <div className="flex shrink-0 gap-1.5">
            {stalled && <span className="chip !border-warn/40 !text-warn"><AlertCircle className="h-3 w-3" /> {tr('Estagnado')}</span>}
            {isW && pr.maxKg != null && last?.topKg === pr.maxKg && hist.length > 1 && <span className="chip !border-pink-brand/40 !text-pink-brand"><Trophy className="h-3 w-3" /> PR</span>}
          </div>
        </div>

        {last ? (
          <div className="mt-3 grid grid-cols-4 gap-2 text-center">
            <Mini label={tr('Anterior')} value={isW ? fmtKg(prev?.topKg) : prev ? `${prev.topReps}` : '—'} />
            <Mini label={tr('Atual')} value={isW ? fmtKg(last.topKg) : `${last.topReps}${ex.tracking === 'time' ? ' ' + timeUnit(ex) : ''}`} strong />
            <Mini label={tr('Diferença')} value={isW ? <Diff value={prev && last.topKg != null && prev.topKg != null ? last.topKg - prev.topKg : null} /> : <Diff value={prev ? last.topReps - prev.topReps : null} unit={ex.tracking === 'time' ? timeUnit(ex) : tr('reps')} />} />
            <Mini label={tr('Reps totais')} value={<>{last.reps}{prev && <span className="block text-[10px]"><Diff value={last.reps - prev.reps} unit="" /></span>}</>} />
          </div>
        ) : <p className="mt-2 text-sm text-mist-400">{tr('Sem registros ainda.')}</p>}
      </button>

      {rec && rec.kind !== 'none' && (
        <p className={`mt-3 rounded-xl px-3 py-2 text-xs ${rec.kind === 'increase' ? 'bg-violet-deep/50 text-mist-100' : 'bg-ink-800 text-mist-300'}`}>
          <b>{rec.title}.</b> {rec.detail}
        </p>
      )}

      {open && hist.length > 0 && (
        <div className="mt-4">
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={hist.map((p) => ({ d: fmtDate(p.date), carga: p.topKg, reps: p.topReps, e1rm: p.e1rm }))} margin={{ left: -18, right: 8, top: 8 }}>
                <CartesianGrid stroke={chartTheme.grid} vertical={false} />
                <XAxis dataKey="d" stroke={chartTheme.axis} fontSize={11} tickLine={false} />
                <YAxis stroke={chartTheme.axis} fontSize={11} tickLine={false} domain={['auto', 'auto']} />
                <Tooltip contentStyle={chartTheme.tooltip} />
                {isW ? (
                  <>
                    <Line type="monotone" dataKey="carga" name="Carga máx. (kg)" stroke="#a66cff" strokeWidth={2.5} dot={{ r: 3 }} />
                    <Line type="monotone" dataKey="e1rm" name="1RM estimado (kg)" stroke="#f08cc0" strokeWidth={1.5} strokeDasharray="4 4" dot={false} />
                  </>
                ) : (
                  <Line type="monotone" dataKey="reps" name={ex.tracking === 'time' ? (timeUnit(ex) === 'min' ? tr('Minutos') : tr('Segundos')) : tr('Reps')} stroke="#a66cff" strokeWidth={2.5} dot={{ r: 3 }} />
                )}
              </LineChart>
            </ResponsiveContainer>
          </div>
          <table className="mt-3 w-full text-left text-xs">
            <thead className="text-mist-400"><tr><th className="py-1">{tr('Data')}</th><th>{tr('Sem.')}</th><th>{isW ? tr('Carga máx.') : 'Melhor'}</th><th>{tr('Média')}</th><th>{tr('Reps')}</th></tr></thead>
            <tbody>
              {[...hist].reverse().map((p) => (
                <tr key={p.sessionId} className="border-t border-ink-700/60">
                  <td className="py-1.5">{fmtDate(p.date)}</td><td>{p.week}</td>
                  <td>{isW ? fmtKg(p.topKg) : p.topReps}</td><td>{isW ? fmtKg(p.avgKg) : '—'}</td><td>{p.reps}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {isW && pr.maxKg != null && <p className="mt-2 text-xs text-mist-400">{tr('Recorde:')} <b className="text-pink-brand">{fmtKg(pr.maxKg)} × {pr.maxKgReps}</b>{pr.maxKgDate && ` em ${fmtDate(pr.maxKgDate)}`}</p>}
        </div>
      )}
    </div>
  )
}

function Mini({ label, value, strong }: { label: string; value: ReactNode; strong?: boolean }) {
  return (
    <div className="rounded-xl bg-ink-950/50 px-1 py-2">
      <p className="text-[10px] tracking-wide text-mist-400 uppercase">{label}</p>
      <p className={`mt-0.5 text-sm ${strong ? 'font-semibold text-white' : 'text-mist-300'}`}>{value}</p>
    </div>
  )
}
