import { describe, expect, it } from 'vitest'
import { bestSet, workoutResult } from '../src/lib/workoutResult'
import type { Exercise, SetRecord, WorkoutSession } from '../src/lib/types'

const ex = (id: string, tracking: Exercise['tracking'] = 'weight') => ({ id, tracking, name_pt: id } as Exercise)
const exs: Record<string, Exercise> = { squat: ex('squat'), plank: ex('plank', 'time') }
const sess = (id: string, day: string, start: string, end: string | null): WorkoutSession =>
  ({ id, athlete_id: 'a', program_id: 'p', program_day_id: day, week_number: 1, status: end ? 'completed' : 'in_progress', started_at: start, completed_at: end, athlete_notes: '' } as WorkoutSession)
let n = 0
const set = (session_id: string, pe: string, exercise_id: string, set_number: number, weight_kg: number | null, reps: number, completed = true): SetRecord =>
  ({ id: String(++n), session_id, athlete_id: 'a', program_exercise_id: pe, exercise_id, set_number, weight_kg, reps, completed } as SetRecord)

describe('workout result (home screen)', () => {
  it('best set = heaviest, then most reps; incomplete sets ignored', () => {
    const b = bestSet([set('s', 'p', 'squat', 1, 40, 12), set('s', 'p', 'squat', 2, 45, 8), set('s', 'p', 'squat', 3, 45, 10), set('s', 'p', 'squat', 4, 60, 5, false)], 'weight')
    expect([b!.weight_kg, b!.reps]).toEqual([45, 10])
  })

  it('compares with the previous time, counts records and volume, keeps the plan order', () => {
    const sessions = [
      sess('s1', 'A', '2026-12-01T10:00:00Z', '2026-12-01T11:00:00Z'),
      sess('s2', 'A', '2026-12-04T10:00:00Z', '2026-12-04T10:50:00Z'),
    ]
    const sets = [
      set('s1', 'pe1', 'squat', 1, 40, 10), set('s1', 'pe1', 'squat', 2, 40, 10),
      set('s1', 'pe2', 'plank', 1, null, 40),
      set('s2', 'pe2', 'plank', 1, null, 30),
      set('s2', 'pe1', 'squat', 1, 40, 10), set('s2', 'pe1', 'squat', 2, 42.5, 8),
    ]
    const r = workoutResult(sessions[1], sessions, sets, (id) => exs[id], ['pe1', 'pe2'])
    expect(r.minutes).toBe(50)
    expect(r.setsDone).toBe(3)
    expect(r.volume).toBe(40 * 10 + 42.5 * 8)
    expect(r.prevVolume).toBe(800)
    expect(r.exercises.map((e) => e.exercise.id)).toEqual(['squat', 'plank'])
    expect(r.exercises[0]).toMatchObject({ change: 'up', pr: true })
    expect(r.exercises[1]).toMatchObject({ change: 'down', pr: false })
    expect(r.prCount).toBe(1)
    // the first workout has nothing to compare with
    const first = workoutResult(sessions[0], sessions, sets, (id) => exs[id], ['pe1', 'pe2'])
    expect(first.exercises.every((e) => e.change === 'new' && !e.pr)).toBe(true)
    expect(first.prevVolume).toBeNull()
  })
})
