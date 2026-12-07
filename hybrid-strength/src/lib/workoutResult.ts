// Results of one saved workout, compared with the previous time (shown on the home screen).
import { completedSessions, volume } from './progression'
import type { Exercise, SetRecord, WorkoutSession } from './types'

export type Change = 'up' | 'same' | 'down' | 'new'
export interface ExerciseResult {
  programExerciseId: string
  exercise: Exercise
  sets: SetRecord[]
  best: SetRecord
  prevBest: SetRecord | null
  change: Change
  /** heaviest weight ever for this exercise (weight exercises only) */
  pr: boolean
}
export interface WorkoutResult {
  session: WorkoutSession
  minutes: number | null
  setsDone: number
  volume: number
  prevVolume: number | null
  exercises: ExerciseResult[]
  prCount: number
}

/** Best set: heaviest weight (more reps breaks a tie); for bodyweight / timed exercises, most reps / seconds. */
export function bestSet(sets: SetRecord[], tracking: Exercise['tracking']): SetRecord | null {
  let b: SetRecord | null = null
  for (const s of sets) {
    if (!s.completed) continue
    if (!b) { b = s; continue }
    const w = Number(s.weight_kg ?? 0), bw = Number(b.weight_kg ?? 0)
    if (tracking === 'weight' ? w > bw || (w === bw && (s.reps ?? 0) > (b.reps ?? 0)) : (s.reps ?? 0) > (b.reps ?? 0)) b = s
  }
  return b
}

function compare(a: SetRecord, b: SetRecord, tracking: Exercise['tracking']): Change {
  const key = (s: SetRecord) => (tracking === 'weight' ? Number(s.weight_kg ?? 0) * 1000 + (s.reps ?? 0) : s.reps ?? 0)
  return key(a) > key(b) ? 'up' : key(a) < key(b) ? 'down' : 'same'
}

const when = (s: WorkoutSession) => s.completed_at ?? s.started_at

export function workoutResult(
  session: WorkoutSession, sessions: WorkoutSession[], sets: SetRecord[], exById: (id: string) => Exercise | undefined,
  /** program exercise ids in plan order (exercises are listed in this order) */
  peOrder: string[] = [],
): WorkoutResult {
  const earlier = completedSessions(sessions).filter((s) => s.id !== session.id && when(s) < when(session))
  const earlierIds = new Set(earlier.map((s) => s.id))
  const mine = sets.filter((s) => s.session_id === session.id && s.completed)
  const rank = (peId: string) => { const i = peOrder.indexOf(peId); return i < 0 ? 999 : i }
  const order = Array.from(new Set(mine.map((s) => s.program_exercise_id))).sort((a, b) => rank(a) - rank(b))

  const exercises: ExerciseResult[] = []
  for (const peId of order) {
    const ss = mine.filter((s) => s.program_exercise_id === peId).sort((a, b) => a.set_number - b.set_number)
    const ex = exById(ss[0].exercise_id)
    if (!ex) continue
    const best = bestSet(ss, ex.tracking)!
    // previous time this exercise was done
    let prevBest: SetRecord | null = null
    for (const s of [...earlier].reverse()) {
      const ps = sets.filter((r) => r.session_id === s.id && r.exercise_id === ex.id && r.completed)
      if (ps.length) { prevBest = bestSet(ps, ex.tracking); break }
    }
    const before = sets.filter((r) => earlierIds.has(r.session_id) && r.exercise_id === ex.id && r.completed && r.weight_kg != null)
    const maxBefore = before.length ? Math.max(...before.map((r) => Number(r.weight_kg))) : null
    const pr = ex.tracking === 'weight' && maxBefore != null && Number(best.weight_kg ?? 0) > maxBefore
    exercises.push({ programExerciseId: peId, exercise: ex, sets: ss, best, prevBest, change: prevBest ? compare(best, prevBest, ex.tracking) : 'new', pr })
  }

  const prevSame = [...earlier].reverse().find((s) => s.program_day_id === session.program_day_id && !s.marked_by)
  const minutes = session.completed_at ? Math.max(1, Math.round((new Date(session.completed_at).getTime() - new Date(session.started_at).getTime()) / 60000)) : null
  return {
    session, minutes, setsDone: mine.length, volume: volume(mine),
    prevVolume: prevSame ? volume(sets.filter((s) => s.session_id === prevSame.id && s.completed)) : null,
    exercises, prCount: exercises.filter((e) => e.pr).length,
  }
}
