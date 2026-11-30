import { useMemo, useState } from 'react'
import { useAthleteData } from '../lib/AthleteDataContext'
import {
  MUSCLE_LABEL, MUSCLE_ORDER, daysSinceLastWorkout, muscleKey, doneSets, plannedSets, recovery, type MuscleKey, type MuscleSets,
} from '../lib/muscles'
import type { ProgramExercise } from '../lib/types'
import { HeatLegend, MuscleMap, heat } from './MuscleMap'
import { locale, tr } from '../lib/i18n'

const fmt = (n: number | undefined) => (n ?? 0).toLocaleString(locale(), { maximumFractionDigits: 1 })

/** Weekly body map: completed vs planned sets per muscle, plus recovery %. */
export function WeeklyMuscleCard({ week, showRecovery = true }: { week: number; showRecovery?: boolean }) {
  const { data, exerciseById } = useAthleteData()
  const [sel, setSel] = useState<MuscleKey | null>(null)
  const d = data!
  const planned = useMemo(() => plannedSets(d.programExercises, exerciseById), [d.programExercises, exerciseById])
  const done = useMemo(() => doneSets(new Set(d.sessions.filter((s) => s.week_number === week && s.status === 'completed').map((s) => s.id)), d.sets, exerciseById), [d.sessions, d.sets, week, exerciseById])
  const rec = useMemo(() => recovery(d.sessions, d.sets, exerciseById), [d.sessions, d.sets, exerciseById])
  const keys = MUSCLE_ORDER.filter((k) => (planned[k] ?? 0) >= 1)
  const values: MuscleSets = Object.fromEntries(keys.map((k) => [k, Math.min(1, (done[k] ?? 0) / (planned[k] ?? 1))]))
  const days = daysSinceLastWorkout(d.sessions)
  const trained = keys.filter((k) => rec[k])
  const fresh = keys.filter((k) => !rec[k] || rec[k]!.pct >= 90).length

  return (
    <div className="card overflow-hidden p-4">
      {showRecovery && (
        <div className="mb-2 grid grid-cols-2 gap-3 text-center">
          <div>
            <p className="h-display text-3xl font-semibold">{days ?? '—'}</p>
            <p className="text-[10px] tracking-wider text-mist-400 uppercase">{tr('dias desde o último treino')}</p>
          </div>
          <div>
            <p className="h-display text-3xl font-semibold">{fresh}</p>
            <p className="text-[10px] tracking-wider text-mist-400 uppercase">{tr('grupos musculares descansados')}</p>
          </div>
        </div>
      )}
      <div className="relative mx-auto max-w-sm">
        <MuscleMap values={values} onSelect={setSel} className="w-full" />
        {sel && (
          <button onClick={() => setSel(null)} className="absolute top-1 left-1/2 -translate-x-1/2 rounded-full border border-violet-brand/40 bg-ink-900/95 px-3 py-1.5 text-xs whitespace-nowrap shadow-lg">
            <b>{tr(MUSCLE_LABEL[sel])}</b>: {fmt(done[sel])} {tr('de')} {fmt(planned[sel])} {tr('séries')}
            {rec[sel] && <> · {rec[sel]!.pct}{tr('% recuperado')}</>}
          </button>
        )}
      </div>
      <div className="mt-1 flex justify-center"><HeatLegend low="0%" high={tr('meta da semana')} /></div>

      <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-3">
        {keys.map((k) => {
          const pct = Math.round(Math.min(1, (done[k] ?? 0) / (planned[k] ?? 1)) * 100)
          return (
            <button key={k} onClick={() => setSel(k)} className="text-left">
              <div className="flex items-baseline justify-between text-xs">
                <span className={sel === k ? 'font-semibold text-white' : 'text-mist-300'}>{tr(MUSCLE_LABEL[k])}</span>
                <span className="text-mist-400 tabular-nums">{fmt(done[k])}/{fmt(planned[k])}</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink-700">
                <div className="h-full rounded-full" style={{ width: `${pct}%`, background: heat(pct / 100) }} />
              </div>
            </button>
          )
        })}
      </div>

      {showRecovery && trained.length > 0 && (
        <div className="mt-4 border-t border-ink-700/70 pt-3">
          <p className="mb-2 text-[11px] tracking-wider text-mist-400 uppercase">{tr('Recuperação')}</p>
          <div className="flex flex-wrap gap-1.5">
            {trained.map((k) => (
              <span key={k} className={`chip ${rec[k]!.pct >= 90 ? '!border-ok/40 !text-ok' : rec[k]!.pct < 50 ? '!border-pink-brand/40 !text-pink-brand' : ''}`}>
                {tr(MUSCLE_LABEL[k])} {rec[k]!.pct}%
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

/** Target muscles of one workout day (planned sets), like a "Target Muscles" panel. */
export function TargetMusclesCard({ pes }: { pes: ProgramExercise[] }) {
  const { exerciseById } = useAthleteData()
  const planned = plannedSets(pes, exerciseById)
  const keys = MUSCLE_ORDER.filter((k) => (planned[k] ?? 0) >= 1).sort((a, b) => (planned[b] ?? 0) - (planned[a] ?? 0))
  const max = Math.max(1, ...keys.map((k) => planned[k] ?? 0))
  const values: MuscleSets = Object.fromEntries(keys.map((k) => [k, (planned[k] ?? 0) / max]))
  const exCount = (k: MuscleKey) => pes.filter((pe) => exerciseById(pe.exercise_id)?.muscles_primary.some((m) => muscleKey(m) === k)).length
  return (
    <div className="card mb-4 flex items-center gap-3 p-3">
      <MuscleMap values={values} className="w-28 shrink-0 sm:w-40" />
      <div className="min-w-0 flex-1">
        <p className="mb-2 text-[11px] tracking-wider text-mist-400 uppercase">{tr('Músculos-alvo')}</p>
        <div className="space-y-1.5">
          {keys.slice(0, 6).map((k) => (
            <div key={k} className="flex items-center gap-2 text-xs">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: heat(values[k]) }} />
              <span className="flex-1 truncate text-mist-100">{tr(MUSCLE_LABEL[k])}</span>
              <span className="text-mist-400 tabular-nums">{exCount(k) > 0 && `${exCount(k)} ex · `}{fmt(planned[k])} {tr('séries')}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

