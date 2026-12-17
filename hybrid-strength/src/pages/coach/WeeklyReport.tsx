import { AlertCircle, ArrowDownRight, ArrowRight, ArrowUpRight, CheckCircle2, Circle, Printer } from 'lucide-react'
import { useCycle } from '../../components/CycleCards'
import { phaseLabel, phaseOn } from '../../lib/cycle'
import { intensityOf } from '../../lib/intensity'
import { exName } from '../../lib/exerciseText'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { WeeklyMuscleCard } from '../../components/MuscleCards'
import { Diff, Section, Stat, fmtDate } from '../../components/ui'
import { useAthleteData } from '../../lib/AthleteDataContext'
import {
  weekdayName, compareWeeks, exerciseHistory, fmtKg, fmtNum, isStalled, parseLocalDate, phaseForWeek, rirLabel, weekStatus,
  timeUnit,
} from '../../lib/progression'
import { chartTheme } from '../athlete/Progress'
import { NotesPanel } from './Notes'
import { DoneToggle } from '../../components/DoneToggle'
import { canMarkDone } from '../../lib/api'
import { IS_ARTIFACT } from '../../lib/storage'
import { tr } from '../../lib/i18n'

export function WeeklyReport() {
  const { data, week: currentWeek, pesForDay, exerciseById, base } = useAthleteData()
  const [week, setWeek] = useState(currentWeek)
  const d = data!
  const cycle = useCycle(d.athleteId)
  const days = [...d.days].sort((a, b) => a.position - b.position)
  const ws = weekStatus(week, days, d.sessions)
  const phase = phaseForWeek(week, d.phases)
  const weeks = Array.from({ length: d.program?.weeks ?? 8 }, (_, i) => i + 1)
  const adherence = weeks.filter((w) => w <= currentWeek).map((w) => ({ w: `S${w}`, done: weekStatus(w, days, d.sessions).done, cur: w === week }))
  const totalDone = adherence.reduce((a, x) => a + x.done, 0)
  const totalPlanned = adherence.length * days.length
  const start = d.program ? parseLocalDate(d.program.start_date) : new Date()
  const weekStart = new Date(start.getTime() + (week - 1) * 7 * 86_400_000)
  const weekEnd = new Date(weekStart.getTime() + 6 * 86_400_000)

  const rows = days.flatMap((day) => pesForDay(day.id).map((pe) => {
    const ex = exerciseById(pe.exercise_id)!
    const hist = exerciseHistory(ex.id, d.sessions, d.sets)
    const histToWeek = hist.filter((p) => p.week <= week)
    return { day, pe, ex, cmp: compareWeeks(ex.id, week, hist), stalled: isStalled(histToWeek, ex.tracking) }
  })).filter((r) => r.ex)

  const stalled = rows.filter((r) => r.stalled)
  const improved = rows.filter((r) => (r.cmp.diffKg ?? 0) > 0 || ((r.cmp.diffKg ?? 0) === 0 && (r.cmp.diffReps ?? 0) > 0))
  const sessionsThisWeek = d.sessions.filter((s) => s.week_number === week && s.status === 'completed')

  const ms = d.measurements.filter((m) => parseLocalDate(m.measured_on) <= weekEnd)
  const lastM = [...ms].reverse().find((m) => m.weight_kg != null || m.waist_cm != null)
  const prevM = lastM ? [...ms].reverse().find((m) => m.id !== lastM.id && parseLocalDate(m.measured_on) <= new Date(parseLocalDate(lastM.measured_on).getTime() - 5 * 86_400_000)) : undefined

  return (
    <div className="animate-in">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="h-display text-2xl font-semibold">{tr('Relatório semanal')}</h1>
        <select className="input !min-h-10 !w-auto py-1" value={week} onChange={(e) => setWeek(Number(e.target.value))} aria-label={tr('Semana')}>
          {weeks.map((w) => <option key={w} value={w}>{tr('Semana')} {w}</option>)}
        </select>
        {!IS_ARTIFACT && <button className="btn btn-ghost no-print ml-auto min-h-10 px-3 text-sm" onClick={() => window.print()}><Printer className="h-4 w-4" /> {tr('Imprimir')}</button>}
      </div>
      <p className="mb-4 text-sm text-mist-400">
        {d.profile.full_name} · {fmtDate(weekStart.toISOString(), { day: '2-digit', month: 'short' })} – {fmtDate(weekEnd.toISOString(), { day: '2-digit', month: 'short' })} · {tr(phase?.label ?? '')} · <span className="text-pink-brand">{rirLabel(phase)}</span>
      </p>

      {d.programExercises.some((p) => p.athlete_change) && (
        <Link to={`${base}/programa`} className="no-print mb-4 flex items-center gap-2 rounded-2xl border border-warn/40 bg-warn/10 p-3 text-sm text-warn">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span className="flex-1">{tr('{n} exercício(s) do programa foram alterados no app. Toque para revisar e aprovar.', { n: d.programExercises.filter((p) => p.athlete_change).length })}</span>
        </Link>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={tr('Adesão semana')} value={`${ws.done}/${ws.total}`} hint={`${Math.round((ws.done / Math.max(1, ws.total)) * 100)}%`} accent />
        <Stat label={tr('Adesão total')} value={`${totalPlanned ? Math.round((totalDone / totalPlanned) * 100) : 0}%`} hint={tr('{a} de {b} treinos', { a: totalDone, b: totalPlanned })} />
        <Stat label={tr('Exercícios em progresso')} value={improved.length} hint={tr('vs. semana anterior')} />
        <Stat label={tr('Estagnados')} value={stalled.length} hint={tr('3+ sessões sem evolução')} />
      </div>

      <Section title={tr('Treinos da semana')}>
        {canMarkDone && week <= currentWeek && <p className="no-print mb-2 text-xs text-mist-400">{tr('Toque no círculo para marcar o treino como feito.')}</p>}
        <div className="grid gap-2 md:grid-cols-3">
          {days.map((day) => {
            const s = sessionsThisWeek.find((x) => x.program_day_id === day.id)
            return (
              <div key={day.id} className="card flex items-center gap-3 p-3" data-testid="week-day">
                {week <= currentWeek
                  ? <DoneToggle day={day} week={week} fallback={s ? <CheckCircle2 className="h-5 w-5 text-ok" /> : <Circle className="h-5 w-5 text-mist-400" />} />
                  : <Circle className="h-5 w-5 text-mist-400" />}
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-medium">{tr(day.name)} <span className="text-xs text-mist-400">({weekdayName(day.weekday)})</span></p>
                  <p className="text-xs text-mist-400">{s ? tr('Feito em {date}', { date: fmtDate(s.completed_at!, { weekday: 'short', day: '2-digit', month: 'short' }) }) : tr('Não realizado')}
                    {s?.marked_by && <span> · {s.marked_by === 'coach' ? tr('marcado pelo treinador') : tr('marcado pelo cliente')}</span>}</p>
                  {s && !s.marked_by && <Link to={`${base}/historico/${s.id}`} className="no-print mt-1 inline-block text-xs text-pink-brand">{tr('Ver treino')}</Link>}
                  {intensityOf(s?.intensity) && <p className="mt-1 text-xs" data-testid="session-intensity">{intensityOf(s!.intensity)!.emoji} {tr(intensityOf(s!.intensity)!.label)}</p>}
                  {s && phaseOn(cycle ?? null, s.completed_at ?? s.started_at) && <p className="mt-0.5 text-xs text-mist-400" data-testid="session-phase">{phaseLabel(phaseOn(cycle ?? null, s.completed_at ?? s.started_at)!)}</p>}
                  {s?.athlete_notes && <p className="mt-1 text-xs text-mist-300">“{s.athlete_notes}”</p>}
                </div>
              </div>
            )
          })}
        </div>
      </Section>

      <Section title={tr('Volume por músculo · semana {n}', { n: week })}>
        <WeeklyMuscleCard week={week} showRecovery={week === currentWeek} />
      </Section>

      <Section title={tr('Adesão por semana')}>
        <div className="card h-40 p-3">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={adherence} margin={{ left: -24, right: 4, top: 4 }}>
              <CartesianGrid stroke={chartTheme.grid} vertical={false} />
              <XAxis dataKey="w" stroke={chartTheme.axis} fontSize={11} tickLine={false} />
              <YAxis stroke={chartTheme.axis} fontSize={11} tickLine={false} domain={[0, days.length]} allowDecimals={false} />
              <Tooltip contentStyle={chartTheme.tooltip} formatter={(v) => [tr('{a} de {b}', { a: String(v), b: days.length }), tr('Treinos')]} cursor={{ fill: 'rgba(166,108,255,0.08)' }} />
              <Bar dataKey="done" radius={[6, 6, 0, 0]}>
                {adherence.map((a) => <Cell key={a.w} fill={a.cur ? '#f08cc0' : '#a66cff'} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Section>

      <Section title={week > 1 ? tr('Cargas: semana {a} vs. semana {b}', { a: week, b: week - 1 }) : tr('Cargas: semana 1 (base)')}>
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="text-[11px] tracking-wide text-mist-400 uppercase">
              <tr className="border-b border-ink-700"><th className="p-3">{tr('Exercício')}</th><th>{week > 1 ? tr('Sem. {n}', { n: week - 1 }) : tr('Anterior')}</th><th>{tr('Sem.')} {week}</th><th>{tr('Δ carga')}</th><th>{tr('Δ reps')}</th><th className="pr-3">{tr('Status')}</th></tr>
            </thead>
            <tbody>
              {rows.map(({ pe, ex, cmp, stalled: st }) => {
                const fmt = (p: typeof cmp.thisWeek) => !p ? '—' : ex.tracking === 'weight' ? `${fmtKg(p.topKg)} × ${p.topReps}` : `${p.topReps}${ex.tracking === 'time' ? ' ' + timeUnit(ex) : ''}`
                const up = (cmp.diffKg ?? 0) > 0 || ((cmp.diffKg ?? 0) === 0 && (cmp.diffReps ?? 0) > 0)
                const down = (cmp.diffKg ?? 0) < 0
                return (
                  <tr key={pe.id} className="border-b border-ink-700/50 last:border-0">
                    <td className="p-3 font-medium">{exName(ex)}</td>
                    <td className="text-mist-300">{fmt(cmp.lastWeek)}</td>
                    <td>{fmt(cmp.thisWeek)}</td>
                    <td>{ex.tracking === 'weight' ? <Diff value={cmp.diffKg} /> : '—'}</td>
                    <td><Diff value={cmp.diffReps} unit="" /></td>
                    <td className="pr-3">
                      {st ? <span className="chip !border-warn/40 !text-warn"><AlertCircle className="h-3 w-3" /> {tr('Estagnado')}</span>
                        : !cmp.thisWeek ? <span className="text-xs text-mist-400">{tr('sem registro')}</span>
                          : up ? <ArrowUpRight className="h-4 w-4 text-ok" /> : down ? <ArrowDownRight className="h-4 w-4 text-warn" /> : <ArrowRight className="h-4 w-4 text-mist-400" />}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {stalled.length > 0 && (
          <p className="mt-3 rounded-2xl bg-warn/10 p-3 text-sm text-warn">
            <b>{tr('Atenção:')}</b> {stalled.map((s) => exName(s.ex)).join(', ')} {tr('— sem evolução nas últimas 3 sessões. Considere ajustar carga, repetições ou técnica.')}
          </p>
        )}
      </Section>

      <Section title={tr('Composição corporal')}>
        {lastM ? (
          <div className="card grid grid-cols-2 gap-3 p-4 text-sm md:grid-cols-4">
            {([['weight_kg', tr('Peso'), 'kg'], ['waist_cm', tr('Cintura'), 'cm'], ['hip_cm', tr('Quadril'), 'cm'], ['thigh_cm', tr('Coxa'), 'cm']] as const).map(([k, l, u]) => (
              <div key={k}>
                <p className="text-[11px] text-mist-400 uppercase">{l}</p>
                <p className="text-lg font-semibold">{lastM[k] != null ? `${fmtNum(lastM[k])} ${u}` : '—'}</p>
                <p className="text-xs"><Diff value={lastM[k] != null && prevM?.[k] != null ? (lastM[k] as number) - (prevM[k] as number) : null} unit={u} invert neutral={k === 'hip_cm' || k === 'thigh_cm'} /></p>
              </div>
            ))}
            <p className="col-span-2 text-xs text-mist-400 md:col-span-4">{tr('Última medida:')} {fmtDate(lastM.measured_on)}{prevM && ' · ' + tr('comparado com {date}', { date: fmtDate(prevM.measured_on) })}</p>
          </div>
        ) : <p className="card p-4 text-sm text-mist-400">{tr('Nenhuma medida registrada até esta semana.')}</p>}
      </Section>

      <NotesPanel week={week} compact />
    </div>
  )
}
