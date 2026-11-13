import { describe, expect, it } from 'vitest'
import { daysSinceLastWorkout, doneSets, exerciseMuscles, muscleKey, plannedSets, recovery } from '../src/lib/muscles'
import type { Exercise, ProgramExercise, SetRecord, WorkoutSession } from '../src/lib/types'

const ex = (id: string, primary: string[], secondary: string[] = []): Exercise => ({
  id, slug: id, name_pt: id, name_en: id, description: '', technique: [], muscles_primary: primary, muscles_secondary: secondary,
  common_mistakes: [], images: [], image_is_illustration: false, equipment: '', tracking: 'weight', load_increment_kg: 2.5,
})
const hip = ex('hip', ['Glúteo máximo'], ['Posteriores de coxa', 'Quadríceps', 'Core'])
const abd = ex('abd', ['Glúteo médio', 'Glúteo mínimo'], ['Tensor da fáscia lata'])
const row = ex('row', ['Latíssimo do dorso', 'Romboides', 'Trapézio médio'], ['Bíceps', 'Deltoide posterior'])
const byId = (id: string) => [hip, abd, row].find((e) => e.id === id)
const pe = (id: string, exercise_id: string, sets: number): ProgramExercise => ({ id, day_id: 'd', exercise_id, position: 1, sets, reps_min: 10, reps_max: 12, per_side: false, rest_seconds: 90, target_load_kg: null, coach_notes: '' })

describe('muscle mapping', () => {
  it('maps Portuguese muscle names', () => {
    expect(muscleKey('Glúteo máximo')).toBe('glutes')
    expect(muscleKey('Glúteo médio')).toBe('glute_med')
    expect(muscleKey('Deltoide posterior')).toBe('upper_back')
    expect(muscleKey('Deltoide lateral')).toBe('shoulders')
    expect(muscleKey('Gastrocnêmio')).toBe('calves')
    expect(muscleKey('Antebraços')).toBeNull()
  })
  it('primary = 1, secondary = 0.5 and primary wins', () => {
    expect(Object.fromEntries(exerciseMuscles(hip))).toEqual({ glutes: 1, hamstrings: 0.5, quads: 0.5, core: 0.5 })
    expect(Object.fromEntries(exerciseMuscles(abd))).toEqual({ glute_med: 1 })
  })
  it('counts planned and completed sets', () => {
    expect(plannedSets([pe('a', 'hip', 3), pe('b', 'row', 3)], byId)).toMatchObject({ glutes: 3, hamstrings: 1.5, lats: 3, upper_back: 3, biceps: 1.5 })
    const sets: SetRecord[] = [1, 2].map((n) => ({ id: `${n}`, session_id: 's', athlete_id: 'a', program_exercise_id: 'a', exercise_id: 'hip', set_number: n, weight_kg: 30, reps: 12, completed: true }))
    sets.push({ ...sets[0], id: 'x', set_number: 3, completed: false })
    expect(doneSets(new Set(['s']), sets, byId)).toMatchObject({ glutes: 2, quads: 1 })
  })
  it('computes recovery and days since last workout', () => {
    const now = new Date('2026-11-13T12:00:00Z')
    const sess: WorkoutSession[] = [{ id: 's', athlete_id: 'a', program_id: 'p', program_day_id: 'd', week_number: 1, status: 'completed', started_at: '2026-11-12T11:00:00Z', completed_at: '2026-11-12T12:00:00Z', athlete_notes: '' }]
    const sets: SetRecord[] = [1, 2, 3].map((n) => ({ id: `${n}`, session_id: 's', athlete_id: 'a', program_exercise_id: 'a', exercise_id: 'hip', set_number: n, weight_kg: 30, reps: 12, completed: true }))
    const r = recovery(sess, sets, byId, now)
    expect(r.glutes!.pct).toBeGreaterThan(20)
    expect(r.glutes!.pct).toBeLessThan(50)
    expect(r.quads).toBeDefined() // 1.5 secondary sets ≥ 1
    expect(daysSinceLastWorkout(sess, now)).toBe(1)
    expect(daysSinceLastWorkout([], now)).toBeNull()
  })
})
