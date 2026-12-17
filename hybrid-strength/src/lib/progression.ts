// Pure training logic — no I/O, unit tested in tests/progression.test.ts
import type {
  Exercise, ExerciseFeedback, Program, ProgramDay, ProgramExercise, ProgramPhase,
  SetRecord, WorkoutSession,
} from './types'

import { locale, tr } from './i18n'

const DAY_MS = 86_400_000

export function parseLocalDate(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function toISODate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** Week of the block (1..weeks). Before the start date → 1, after the end → weeks. */
export function currentWeek(program: Pick<Program, 'start_date' | 'weeks'>, today = new Date()): number {
  const start = parseLocalDate(program.start_date)
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const days = Math.round((t.getTime() - start.getTime()) / DAY_MS)
  if (days < 0) return 1
  return Math.min(program.weeks, Math.floor(days / 7) + 1)
}

export function isBlockFinished(program: Pick<Program, 'start_date' | 'weeks'>, today = new Date()): boolean {
  const start = parseLocalDate(program.start_date)
  return today.getTime() >= start.getTime() + program.weeks * 7 * DAY_MS
}

export function phaseForWeek(week: number, phases: ProgramPhase[]): ProgramPhase | undefined {
  return phases.find((p) => week >= p.week_from && week <= p.week_to)
}

export function rirLabel(p?: Pick<ProgramPhase, 'rir_min' | 'rir_max'>): string {
  if (!p) return '—'
  return p.rir_min === p.rir_max ? `RIR ${p.rir_min}` : `RIR ${p.rir_min}–${p.rir_max}`
}

export const WEEKDAYS_PT = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']
export const weekdayName = (i: number): string => tr(WEEKDAYS_PT[i])

/** Unit of time-tracked exercises: cardio finishers are prescribed and logged in minutes, holds in seconds. */
export function timeUnit(ex?: Pick<Exercise, 'category'> | null): 's' | 'min' {
  return ex?.category === 'cardio' ? 'min' : 's'
}

export function repsLabel(pe: Pick<ProgramExercise, 'reps_min' | 'reps_max' | 'per_side'>, tracking: Exercise['tracking'] = 'weight', unit: 's' | 'min' = 's'): string {
  const range = pe.reps_min === pe.reps_max ? `${pe.reps_min}` : `${pe.reps_min}–${pe.reps_max}`
  if (tracking === 'time') return `${range} ${unit}`
  return `${range} reps${pe.per_side ? ' ' + tr('cada lado') : ''}`
}

export function formatRest(sec: number): string {
  if (sec < 60) return `${sec} s`
  const m = Math.floor(sec / 60), s = sec % 60
  return s ? `${m} min ${s} s` : `${m} min`
}

export function fmtKg(n: number | null | undefined): string {
  if (n == null) return '—'
  return `${Number(n).toLocaleString(locale(), { maximumFractionDigits: 2 })} kg`
}

export function fmtNum(n: number | null | undefined, digits = 1): string {
  if (n == null) return '—'
  return Number(n).toLocaleString(locale(), { maximumFractionDigits: digits })
}

// ---------------------------------------------------------------------
// Session helpers
// ---------------------------------------------------------------------

export function completedSessions(sessions: WorkoutSession[]): WorkoutSession[] {
  return sessions
    .filter((s) => s.status === 'completed')
    .sort((a, b) => (a.completed_at ?? a.started_at).localeCompare(b.completed_at ?? b.started_at))
}

export interface WeekStatus {
  week: number
  done: number
  total: number
  completedDayIds: Set<string>
}

export function weekStatus(week: number, days: ProgramDay[], sessions: WorkoutSession[]): WeekStatus {
  const completedDayIds = new Set(
    sessions.filter((s) => s.week_number === week && s.status === 'completed').map((s) => s.program_day_id),
  )
  const done = days.filter((d) => completedDayIds.has(d.id)).length
  return { week, done, total: days.length, completedDayIds }
}

/** First day of the current week that is not completed yet (in program order). */
export function nextWorkout(week: number, days: ProgramDay[], sessions: WorkoutSession[]): ProgramDay | null {
  const st = weekStatus(week, days, sessions)
  const ordered = [...days].sort((a, b) => a.position - b.position)
  return ordered.find((d) => !st.completedDayIds.has(d.id)) ?? null
}

/** Sets of a given program exercise in one session, sorted by set number. */
export function setsFor(sets: SetRecord[], sessionId: string, programExerciseId: string): SetRecord[] {
  return sets
    .filter((s) => s.session_id === sessionId && s.program_exercise_id === programExerciseId)
    .sort((a, b) => a.set_number - b.set_number)
}

/** Most recent completed session (excluding `excludeSessionId`) that has data for the exercise. */
export function previousPerformance(
  exerciseId: string,
  sessions: WorkoutSession[],
  sets: SetRecord[],
  excludeSessionId?: string,
): { session: WorkoutSession; sets: SetRecord[] } | null {
  const done = completedSessions(sessions).filter((s) => s.id !== excludeSessionId).reverse()
  for (const s of done) {
    const ss = sets
      .filter((r) => r.session_id === s.id && r.exercise_id === exerciseId && r.completed)
      .sort((a, b) => a.set_number - b.set_number)
    if (ss.length) return { session: s, sets: ss }
  }
  return null
}

export function feedbackFor(fb: ExerciseFeedback[], sessionId: string, programExerciseId: string): ExerciseFeedback | undefined {
  return fb.find((f) => f.session_id === sessionId && f.program_exercise_id === programExerciseId)
}

export function avgWeight(sets: SetRecord[]): number | null {
  const w = sets.filter((s) => s.weight_kg != null).map((s) => Number(s.weight_kg))
  if (!w.length) return null
  return Math.round((w.reduce((a, b) => a + b, 0) / w.length) * 100) / 100
}

export function maxWeight(sets: SetRecord[]): number | null {
  const w = sets.filter((s) => s.weight_kg != null).map((s) => Number(s.weight_kg))
  return w.length ? Math.max(...w) : null
}

export function totalReps(sets: SetRecord[]): number {
  return sets.reduce((a, s) => a + (s.reps ?? 0), 0)
}

export function volume(sets: SetRecord[]): number {
  return sets.reduce((a, s) => a + (s.completed ? Number(s.weight_kg ?? 0) * (s.reps ?? 0) : 0), 0)
}

/** Epley estimated 1RM. */
export function e1rm(weight: number, reps: number): number {
  if (reps <= 0) return 0
  if (reps === 1) return weight
  return Math.round(weight * (1 + reps / 30) * 10) / 10
}

// ---------------------------------------------------------------------
// Progressive overload recommendation
// ---------------------------------------------------------------------

export type RecKind = 'increase' | 'hold' | 'add_reps' | 'too_hard' | 'technique' | 'progress_time' | 'progress_bw' | 'none'

export interface Recommendation {
  kind: RecKind
  title: string
  detail: string
  /** Suggested new load when kind === 'increase' */
  suggestedKg?: number
  currentKg?: number
}

export function roundToIncrement(kg: number, inc: number): number {
  const step = inc >= 1 ? 0.5 : 0.25
  return Math.round(kg / step) * step
}

export function recommend(
  pe: ProgramExercise,
  exercise: Exercise,
  lastSets: SetRecord[],
  feedback: ExerciseFeedback | undefined,
  phase: ProgramPhase | undefined,
): Recommendation {
  const done = lastSets.filter((s) => s.completed)
  if (!done.length) {
    return { kind: 'none', title: tr('Sem registro anterior'), detail: tr('Escolha uma carga que permita completar as repetições com a técnica correta e o RIR da semana.') }
  }
  const allSets = done.length >= pe.sets
  const allTop = allSets && done.every((s) => (s.reps ?? 0) >= pe.reps_max)
  const anyBelowMin = done.some((s) => (s.reps ?? 0) < pe.reps_min)

  if (exercise.category === 'cardio') {
    return { kind: 'add_reps', title: tr('Cardio final'), detail: tr('Complete os {n} minutos. Para evoluir, aumente aos poucos a velocidade, a inclinação ou a carga, sem passar do esforço moderado a forte.', { n: pe.reps_max }) }
  }
  if (exercise.category === 'mobility') {
    return { kind: 'add_reps', title: tr('Mobilidade e ativação'), detail: tr('Faça com calma, buscando amplitude sem dor. O objetivo é preparar o corpo para o treino.') }
  }
  if (exercise.tracking === 'time') {
    return allTop
      ? { kind: 'progress_time', title: tr('Aumente o tempo'), detail: tr('Você atingiu {n} s em todas as séries. Na próxima, tente +5 s mantendo a postura perfeita.', { n: pe.reps_max }) }
      : { kind: 'add_reps', title: tr('Continue evoluindo'), detail: tr('Busque chegar a {n} s em todas as séries.', { n: pe.reps_max }) }
  }
  if (exercise.tracking === 'bodyweight') {
    return allTop
      ? { kind: 'progress_bw', title: tr('Deixe mais difícil'), detail: tr('Faça o movimento mais lento (3 s na volta) ou adicione uma carga leve.') }
      : { kind: 'add_reps', title: tr('Continue evoluindo'), detail: tr('Busque {n} repetições com controle total.', { n: pe.reps_max }) }
  }

  const current = maxWeight(done) ?? 0
  if (feedback && !feedback.technique_ok) {
    return { kind: 'technique', title: tr('Mantenha a carga'), detail: tr('A técnica não ficou boa na última sessão. Repita a carga e foque na execução.'), currentKg: current }
  }
  if (feedback?.rir != null && phase && feedback.rir < phase.rir_min) {
    return { kind: 'too_hard', title: tr('Mantenha a carga'), detail: tr('O esforço foi além do planejado (RIR {rir}, meta {target}). Repita a carga antes de subir.', { rir: feedback.rir, target: rirLabel(phase) }), currentKg: current }
  }
  if (allTop) {
    const inc = Number(exercise.load_increment_kg) || 2.5
    const suggested = roundToIncrement(current + inc, inc)
    return {
      kind: 'increase',
      title: tr('Sugestão: subir para {kg}', { kg: fmtKg(suggested) }),
      detail: tr('Você completou {n} reps em todas as séries{rir}. Confirme para usar {kg} no próximo treino.', { n: pe.reps_max, rir: feedback?.rir != null ? tr(' com RIR {r}', { r: feedback.rir }) : '', kg: fmtKg(suggested) }),
      suggestedKg: suggested,
      currentKg: current,
    }
  }
  if (anyBelowMin) {
    return { kind: 'hold', title: tr('Mantenha a carga'), detail: tr('Algumas séries ficaram abaixo de {n} reps. Repita {kg} até completar a faixa.', { n: pe.reps_min, kg: fmtKg(current) }), currentKg: current }
  }
  return { kind: 'add_reps', title: tr('Busque +1 repetição'), detail: tr('Mantenha {kg} e tente chegar a {n} reps em todas as séries.', { kg: fmtKg(current), n: pe.reps_max }), currentKg: current }
}

// ---------------------------------------------------------------------
// History / records / stalls
// ---------------------------------------------------------------------

export interface ExercisePoint {
  sessionId: string
  date: string
  week: number
  topKg: number | null
  avgKg: number | null
  reps: number
  topReps: number
  e1rm: number | null
  volume: number
}

export function exerciseHistory(exerciseId: string, sessions: WorkoutSession[], sets: SetRecord[]): ExercisePoint[] {
  return completedSessions(sessions).flatMap((s) => {
    const ss = sets.filter((r) => r.session_id === s.id && r.exercise_id === exerciseId && r.completed)
    if (!ss.length) return []
    const top = maxWeight(ss)
    const topSet = ss.filter((r) => Number(r.weight_kg ?? 0) === (top ?? 0)).sort((a, b) => (b.reps ?? 0) - (a.reps ?? 0))[0]
    const best = ss.reduce((m, r) => Math.max(m, e1rm(Number(r.weight_kg ?? 0), r.reps ?? 0)), 0)
    return [{
      sessionId: s.id,
      date: (s.completed_at ?? s.started_at).slice(0, 10),
      week: s.week_number,
      topKg: top,
      avgKg: avgWeight(ss),
      reps: totalReps(ss),
      topReps: topSet?.reps ?? 0,
      e1rm: top != null && top > 0 ? best : null,
      volume: volume(ss),
    }]
  })
}

export interface PersonalRecord {
  exerciseId: string
  maxKg: number | null
  maxKgReps: number
  maxKgDate: string | null
  bestE1rm: number | null
  maxReps: number
}

export function personalRecord(exerciseId: string, sessions: WorkoutSession[], sets: SetRecord[]): PersonalRecord {
  const hist = exerciseHistory(exerciseId, sessions, sets)
  let maxKg: number | null = null, maxKgReps = 0, maxKgDate: string | null = null, bestE1rm: number | null = null, maxReps = 0
  for (const p of hist) {
    if (p.topKg != null && (maxKg == null || p.topKg > maxKg || (p.topKg === maxKg && p.topReps > maxKgReps))) {
      maxKg = p.topKg; maxKgReps = p.topReps; maxKgDate = p.date
    }
    if (p.e1rm != null && (bestE1rm == null || p.e1rm > bestE1rm)) bestE1rm = p.e1rm
    maxReps = Math.max(maxReps, p.topReps)
  }
  return { exerciseId, maxKg, maxKgReps, maxKgDate, bestE1rm, maxReps }
}

/** Score a session for an exercise: top weight first, then reps at that weight. */
function perfScore(p: ExercisePoint, tracking: Exercise['tracking']): number {
  if (tracking !== 'weight') return p.topReps
  return (p.topKg ?? 0) * 1000 + p.topReps
}

/**
 * Stalled = at least `window` sessions logged and the latest is not better than
 * the best of the previous `window - 1` sessions.
 */
export function isStalled(hist: ExercisePoint[], tracking: Exercise['tracking'], window = 3): boolean {
  if (hist.length < window) return false
  const last = hist.slice(-window)
  const latest = perfScore(last[last.length - 1], tracking)
  const firstOfWindow = perfScore(last[0], tracking)
  return latest <= firstOfWindow
}

export interface WeekComparison {
  exerciseId: string
  thisWeek: ExercisePoint | null
  lastWeek: ExercisePoint | null
  diffKg: number | null
  diffReps: number | null
}

export function compareWeeks(exerciseId: string, week: number, hist: ExercisePoint[]): WeekComparison {
  const pick = (w: number) => {
    const ps = hist.filter((p) => p.week === w)
    return ps.length ? ps[ps.length - 1] : null
  }
  const a = pick(week), b = pick(week - 1)
  return {
    exerciseId,
    thisWeek: a,
    lastWeek: b,
    diffKg: a && b && a.topKg != null && b.topKg != null ? Math.round((a.topKg - b.topKg) * 100) / 100 : null,
    diffReps: a && b ? a.reps - b.reps : null,
  }
}
