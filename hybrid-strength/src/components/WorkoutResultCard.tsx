import { ArrowDownRight, ArrowRight, ArrowUpRight, Minus, PartyPopper, Sparkles, Trophy } from 'lucide-react'
import { Link } from 'react-router-dom'
import { fmtDate } from './ui'
import { useAthleteData } from '../lib/AthleteDataContext'
import { exName } from '../lib/exerciseText'
import { locale, tr } from '../lib/i18n'
import { intensityOf } from '../lib/intensity'
import { completedSessions, timeUnit } from '../lib/progression'
import type { Exercise, SetRecord } from '../lib/types'
import { workoutResult, type Change } from '../lib/workoutResult'

const num = (n: number | null | undefined) => (n == null ? '' : String(n).replace('.', ','))
function setLabel(s: SetRecord, t: Exercise['tracking'], unit: 's' | 'min' = 's') {
  return t === 'weight' ? `${num(s.weight_kg)} kg × ${s.reps}` : t === 'time' ? `${s.reps} ${unit}` : `${s.reps} reps`
}
const CHANGE: Record<Change, { icon: typeof ArrowUpRight; cls: string; label: string }> = {
  up: { icon: ArrowUpRight, cls: 'text-ok', label: 'Melhorou' },
  same: { icon: Minus, cls: 'text-mist-400', label: 'Igual' },
  down: { icon: ArrowDownRight, cls: 'text-warn', label: 'Abaixo' },
  new: { icon: Sparkles, cls: 'text-violet-brand', label: 'Primeira vez' },
}

/** Home screen: results of the latest saved workout (highlighted right after saving). */
export function WorkoutResultCard({ justSavedId }: { justSavedId?: string | null }) {
  const { data, exerciseById, pesForDay } = useAthleteData()
  const d = data!
  // sessions only ticked as done (no sets logged) have no results to show
  const done = completedSessions(d.sessions).filter((s) => !s.marked_by)
  const session = (justSavedId && done.find((s) => s.id === justSavedId)) || done.at(-1)
  if (!session) return null
  const fresh = session.id === justSavedId
  const day = d.days.find((x) => x.id === session.program_day_id) ?? d.archivedDays?.find((x) => x.id === session.program_day_id)
  const r = workoutResult(session, d.sessions, d.sets, exerciseById, day ? [...pesForDay(day.id), ...(d.archivedProgramExercises ?? []).filter((p) => p.day_id === day.id)].map((p) => p.id) : [])
  const it = intensityOf(session.intensity)
  const vol = Math.round(r.volume)
  const volDiff = r.prevVolume != null && r.prevVolume > 0 ? Math.round(((r.volume - r.prevVolume) / r.prevVolume) * 100) : null

  return (
    <div className={`${fresh ? 'card-glow border-pink-brand/50' : 'card'} p-5`} data-testid="workout-result">
      {fresh ? (
        <div className="mb-3 flex items-center gap-3">
          <PartyPopper className="h-8 w-8 shrink-0 text-pink-brand" />
          <div>
            <p className="h-display text-xl font-semibold">{tr('Treino salvo!')}</p>
            <p className="text-sm text-mist-300">{tr('Aqui está o seu resultado de hoje.')}</p>
          </div>
        </div>
      ) : (
        <p className="eyebrow mb-1">{tr('Seu último treino')}</p>
      )}
      <p className="font-semibold">{day ? tr(day.name) : tr('Treino')} <span className="text-sm font-normal text-mist-400">· {fmtDate(session.completed_at ?? session.started_at, { weekday: 'short', day: '2-digit', month: 'short' })}</span></p>

      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-black/25 p-2"><p className="text-[10px] text-mist-400 uppercase">{tr('Séries')}</p><p className="h-display text-xl font-semibold">{r.setsDone}</p></div>
        <div className="rounded-xl bg-black/25 p-2"><p className="text-[10px] text-mist-400 uppercase">{tr('Volume')}</p><p className="h-display text-xl font-semibold">{vol.toLocaleString(locale())}<span className="text-xs text-mist-400"> kg</span></p>
          {volDiff != null && <p className={`text-[10px] ${volDiff > 0 ? 'text-ok' : volDiff < 0 ? 'text-warn' : 'text-mist-400'}`}>{volDiff > 0 ? '+' : ''}{volDiff}% {tr('vs. último')}</p>}</div>
        <div className="rounded-xl bg-black/25 p-2"><p className="text-[10px] text-mist-400 uppercase">{tr('Duração')}</p><p className="h-display text-xl font-semibold">{r.minutes != null ? `${r.minutes}` : '—'}<span className="text-xs text-mist-400"> min</span></p></div>
      </div>
      {(it || r.prCount > 0) && (
        <div className="mt-2 flex flex-wrap gap-2 text-xs">
          {it && <span className="chip">{it.emoji} {tr(it.label)}</span>}
          {r.prCount > 0 && <span className="chip !border-pink-brand/50 !text-pink-brand"><Trophy className="h-3.5 w-3.5" /> {tr('{n} recorde(s) de carga', { n: r.prCount })}</span>}
        </div>
      )}

      {r.exercises.length > 0 && (
        <ul className="mt-3 space-y-2">
          {r.exercises.map((e) => {
            const c = CHANGE[e.change]
            const Icon = c.icon
            return (
              <li key={e.programExerciseId} className="rounded-xl bg-black/20 px-3 py-2 text-sm" data-testid="result-exercise">
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate font-medium">{exName(e.exercise)}</span>
                  {e.pr && <Trophy className="h-4 w-4 shrink-0 text-pink-brand" aria-label={tr('Recorde')} />}
                  <span className={`flex shrink-0 items-center gap-0.5 text-xs ${c.cls}`}><Icon className="h-3.5 w-3.5" />{tr(c.label)}</span>
                </div>
                <p className="mt-0.5 text-xs text-mist-300">{e.sets.map((s) => setLabel(s, e.exercise.tracking, timeUnit(e.exercise))).join(' · ')}</p>
                {e.prevBest && <p className="text-[11px] text-mist-400">{tr('Melhor série: {now} (antes: {before})', { now: setLabel(e.best, e.exercise.tracking, timeUnit(e.exercise)), before: setLabel(e.prevBest, e.exercise.tracking, timeUnit(e.exercise)) })}</p>}
              </li>
            )
          })}
        </ul>
      )}
      <Link to={`/historico/${session.id}`} className="mt-3 flex items-center justify-center gap-1 text-sm text-pink-brand">{tr('Ver detalhes e sugestões para o próximo treino')} <ArrowRight className="h-4 w-4" /></Link>
    </div>
  )
}
