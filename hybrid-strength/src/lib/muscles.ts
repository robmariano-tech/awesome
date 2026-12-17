// Muscle-group model used by the body map, target muscles and recovery.
// Derived from each exercise's (Portuguese) muscle lists, so exercises the
// coach adds later are mapped automatically.
import type { Exercise, ProgramExercise, SetRecord, WorkoutSession } from './types'

export type MuscleKey =
  | 'quads' | 'glutes' | 'glute_med' | 'hamstrings' | 'adductors' | 'calves'
  | 'core' | 'lower_back' | 'lats' | 'upper_back' | 'chest' | 'shoulders' | 'biceps' | 'triceps'

export const MUSCLE_LABEL: Record<MuscleKey, string> = {
  quads: 'Quadríceps', glutes: 'Glúteos', glute_med: 'Glúteo médio', hamstrings: 'Posteriores',
  adductors: 'Adutores', calves: 'Panturrilhas', core: 'Abdômen', lower_back: 'Lombar',
  lats: 'Dorsais', upper_back: 'Costas (meio)', chest: 'Peito', shoulders: 'Ombros', biceps: 'Bíceps', triceps: 'Tríceps',
}

export const MUSCLE_ORDER: MuscleKey[] = [
  'glutes', 'quads', 'hamstrings', 'glute_med', 'adductors', 'calves', 'core', 'lower_back', 'lats', 'upper_back', 'chest', 'shoulders', 'biceps', 'triceps',
]

const NAME_TO_KEY: [RegExp, MuscleKey][] = [
  [/quadr/i, 'quads'],
  [/gl[uú]teo m[eé]dio|gl[uú]teo m[ií]nimo|tensor/i, 'glute_med'],
  [/gl[uú]te/i, 'glutes'],
  [/posteriores de coxa|isquiotibia/i, 'hamstrings'],
  [/adut/i, 'adductors'],
  [/panturr|gastroc|s[oó]leo/i, 'calves'],
  [/abd[oô]m|obl[ií]q|core|transverso|flexores do quadril/i, 'core'],
  [/eretor|lombar/i, 'lower_back'],
  [/lat[ií]ssimo|dorsa/i, 'lats'],
  [/romboid|trap[eé]zio|deltoide posterior/i, 'upper_back'],
  [/peitoral|peito/i, 'chest'],
  [/deltoide|ombro/i, 'shoulders'],
  [/b[ií]ceps/i, 'biceps'],
  [/tr[ií]ceps/i, 'triceps'],
]

export function muscleKey(name: string): MuscleKey | null {
  for (const [re, k] of NAME_TO_KEY) if (re.test(name)) return k
  return null
}

/** Weight of each muscle for one set of the exercise: primary = 1, secondary = 0.5. */
export function exerciseMuscles(ex: Pick<Exercise, 'muscles_primary' | 'muscles_secondary'>): Map<MuscleKey, number> {
  const m = new Map<MuscleKey, number>()
  for (const n of ex.muscles_secondary) { const k = muscleKey(n); if (k) m.set(k, Math.max(m.get(k) ?? 0, 0.5)) }
  for (const n of ex.muscles_primary) { const k = muscleKey(n); if (k) m.set(k, 1) }
  return m
}

export type MuscleSets = Partial<Record<MuscleKey, number>>

function add(acc: MuscleSets, k: MuscleKey, v: number) { acc[k] = Math.round(((acc[k] ?? 0) + v) * 10) / 10 }

/** Mobility warm-ups and cardio finishers don't count as training volume. */
export const countsForVolume = (ex: Pick<Exercise, 'category'>) => ex.category !== 'mobility' && ex.category !== 'cardio'

/** Planned weekly sets per muscle for a list of program exercises. */
export function plannedSets(pes: ProgramExercise[], exById: (id: string) => Exercise | undefined): MuscleSets {
  const acc: MuscleSets = {}
  for (const pe of pes) {
    const ex = exById(pe.exercise_id); if (!ex || !countsForVolume(ex)) continue
    for (const [k, w] of exerciseMuscles(ex)) add(acc, k, w * pe.sets)
  }
  return acc
}

/** Completed sets per muscle in the given sessions. */
export function doneSets(sessionIds: Set<string>, sets: SetRecord[], exById: (id: string) => Exercise | undefined): MuscleSets {
  const acc: MuscleSets = {}
  for (const s of sets) {
    if (!s.completed || !sessionIds.has(s.session_id)) continue
    const ex = exById(s.exercise_id); if (!ex || !countsForVolume(ex)) continue
    for (const [k, w] of exerciseMuscles(ex)) add(acc, k, w)
  }
  return acc
}

export const RECOVERY_HOURS = 72

/**
 * Recovery % per muscle (0 = just trained hard, 100 = fully fresh), using the
 * last completed session that worked it as a primary muscle.
 * Linear recovery over 72 h, slowed when more sets were done.
 */
export function recovery(
  sessions: WorkoutSession[], sets: SetRecord[], exById: (id: string) => Exercise | undefined, now = new Date(),
): Partial<Record<MuscleKey, { pct: number; lastAt: string }>> {
  const done = sessions.filter((s) => s.status === 'completed' && s.completed_at)
    .sort((a, b) => b.completed_at!.localeCompare(a.completed_at!))
  const out: Partial<Record<MuscleKey, { pct: number; lastAt: string }>> = {}
  for (const s of done) {
    const per = doneSets(new Set([s.id]), sets, exById)
    for (const k of Object.keys(per) as MuscleKey[]) {
      if (out[k] || (per[k] ?? 0) < 1) continue
      const hours = (now.getTime() - new Date(s.completed_at!).getTime()) / 3_600_000
      const need = RECOVERY_HOURS * Math.min(1.3, 0.7 + (per[k]! / 10))
      out[k] = { pct: Math.max(0, Math.min(100, Math.round((hours / need) * 100))), lastAt: s.completed_at! }
    }
  }
  return out
}

export function daysSinceLastWorkout(sessions: WorkoutSession[], now = new Date()): number | null {
  const last = sessions.filter((s) => s.status === 'completed' && s.completed_at).map((s) => s.completed_at!).sort().pop()
  if (!last) return null
  const a = new Date(last); const b = now
  const d0 = new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime()
  const d1 = new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime()
  return Math.round((d1 - d0) / 86_400_000)
}

/** Name saved on exercises the coach creates — chosen so `muscleKey` maps it back to the same group. */
export const MUSCLE_STORE: Record<MuscleKey, string> = {
  ...MUSCLE_LABEL, hamstrings: 'Posteriores de coxa', upper_back: 'Romboides / trapézio',
}
