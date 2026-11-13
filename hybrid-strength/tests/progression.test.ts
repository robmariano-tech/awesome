import { describe, expect, it } from 'vitest'
import {
  compareWeeks, currentWeek, exerciseHistory, isStalled, nextWorkout, personalRecord, phaseForWeek,
  previousPerformance, recommend, roundToIncrement, weekStatus,
} from '../src/lib/progression'
import type { Exercise, ExerciseFeedback, ProgramDay, ProgramExercise, ProgramPhase, SetRecord, WorkoutSession } from '../src/lib/types'

const phases: ProgramPhase[] = [
  { id: 'p1', program_id: 'x', week_from: 1, week_to: 2, rir_min: 3, rir_max: 3, label: '' },
  { id: 'p2', program_id: 'x', week_from: 3, week_to: 4, rir_min: 2, rir_max: 3, label: '' },
  { id: 'p3', program_id: 'x', week_from: 5, week_to: 6, rir_min: 2, rir_max: 2, label: '' },
  { id: 'p4', program_id: 'x', week_from: 7, week_to: 8, rir_min: 1, rir_max: 2, label: '' },
]
const hip: Exercise = {
  id: 'hip', slug: 'hip-thrust', name_pt: 'Hip', name_en: 'Hip', description: '', technique: [], muscles_primary: [],
  muscles_secondary: [], common_mistakes: [], images: [], image_is_illustration: false, equipment: '', tracking: 'weight', load_increment_kg: 5,
}
const pe: ProgramExercise = { id: 'pe1', day_id: 'd1', exercise_id: 'hip', position: 1, sets: 3, reps_min: 10, reps_max: 12, per_side: false, rest_seconds: 120, target_load_kg: null, coach_notes: '' }
const set = (session: string, n: number, kg: number, reps: number, completed = true): SetRecord => ({
  id: `${session}-${n}`, session_id: session, athlete_id: 'a', program_exercise_id: 'pe1', exercise_id: 'hip', set_number: n, weight_kg: kg, reps, completed,
})
const sess = (id: string, week: number, date: string, status: 'completed' | 'in_progress' = 'completed', day = 'd1'): WorkoutSession => ({
  id, athlete_id: 'a', program_id: 'x', program_day_id: day, week_number: week, status, started_at: date, completed_at: status === 'completed' ? date : null, athlete_notes: '',
})

describe('weeks & phases', () => {
  it('computes the current week, clamped to 1..weeks', () => {
    const p = { start_date: '2026-11-02', weeks: 8 }
    expect(currentWeek(p, new Date(2026, 9, 30))).toBe(1)   // before start
    expect(currentWeek(p, new Date(2026, 10, 2))).toBe(1)
    expect(currentWeek(p, new Date(2026, 10, 8))).toBe(1)
    expect(currentWeek(p, new Date(2026, 10, 9))).toBe(2)
    expect(currentWeek(p, new Date(2026, 11, 27))).toBe(8)
    expect(currentWeek(p, new Date(2027, 2, 1))).toBe(8)    // after end
  })
  it('maps the RIR model exactly', () => {
    expect(phaseForWeek(1, phases)?.rir_min).toBe(3)
    expect(phaseForWeek(4, phases)).toMatchObject({ rir_min: 2, rir_max: 3 })
    expect(phaseForWeek(6, phases)).toMatchObject({ rir_min: 2, rir_max: 2 })
    expect(phaseForWeek(8, phases)).toMatchObject({ rir_min: 1, rir_max: 2 })
  })
})

describe('recommendation (never automatic, only suggested)', () => {
  const fb = (rir: number | null, technique_ok = true): ExerciseFeedback => ({ id: 'f', session_id: 's1', athlete_id: 'a', program_exercise_id: 'pe1', rir, technique_ok })
  const top = [set('s1', 1, 30, 12), set('s1', 2, 35, 12), set('s1', 3, 35, 12)]
  it('suggests an increase when all sets hit the top of the range at the intended RIR', () => {
    const r = recommend(pe, hip, top, fb(3), phases[0])
    expect(r.kind).toBe('increase')
    expect(r.currentKg).toBe(35)
    expect(r.suggestedKg).toBe(40)
  })
  it('holds when RIR was lower than the target (too hard)', () => {
    expect(recommend(pe, hip, top, fb(1), phases[0]).kind).toBe('too_hard')
  })
  it('holds when technique was not good', () => {
    expect(recommend(pe, hip, top, fb(3, false), phases[0]).kind).toBe('technique')
  })
  it('asks for more reps when inside the range', () => {
    expect(recommend(pe, hip, [set('s1', 1, 30, 12), set('s1', 2, 30, 11), set('s1', 3, 30, 10)], fb(3), phases[0]).kind).toBe('add_reps')
  })
  it('holds when below the minimum', () => {
    expect(recommend(pe, hip, [set('s1', 1, 30, 12), set('s1', 2, 30, 9), set('s1', 3, 30, 8)], undefined, phases[0]).kind).toBe('hold')
  })
  it('does not increase if not all prescribed sets were completed', () => {
    expect(recommend(pe, hip, [set('s1', 1, 30, 12), set('s1', 2, 30, 12)], undefined, phases[0]).kind).not.toBe('increase')
  })
  it('handles time-based exercises (plank)', () => {
    const plank = { ...hip, tracking: 'time' as const }
    const ppe = { ...pe, sets: 2, reps_min: 30, reps_max: 40 }
    expect(recommend(ppe, plank, [set('s', 1, 0, 40), set('s', 2, 0, 41)], undefined, phases[0]).kind).toBe('progress_time')
  })
  it('rounds increments sensibly', () => {
    expect(roundToIncrement(33.3, 2.5)).toBe(33.5)
    expect(roundToIncrement(10.3, 1)).toBe(10.5)
  })
})

describe('history, PRs, stalls, previous performance', () => {
  const sessions = [sess('s1', 1, '2026-11-02T10:00:00Z'), sess('s2', 2, '2026-11-09T10:00:00Z'), sess('s3', 3, '2026-11-16T10:00:00Z'), sess('s4', 3, '2026-11-18T10:00:00Z', 'in_progress')]
  const sets = [
    set('s1', 1, 30, 12), set('s1', 2, 30, 12), set('s1', 3, 30, 10),
    set('s2', 1, 35, 12), set('s2', 2, 35, 11), set('s2', 3, 35, 10),
    set('s3', 1, 35, 10), set('s3', 2, 35, 10), set('s3', 3, 35, 9),
    set('s4', 1, 40, 8),
  ]
  it('returns the latest completed session as previous performance (ignores in-progress)', () => {
    const p = previousPerformance('hip', sessions, sets)
    expect(p?.session.id).toBe('s3')
    expect(p?.sets.map((s) => s.weight_kg)).toEqual([35, 35, 35])
    expect(previousPerformance('hip', sessions, sets, 's3')?.session.id).toBe('s2')
  })
  it('builds history and PRs', () => {
    const h = exerciseHistory('hip', sessions, sets)
    expect(h.map((p) => p.topKg)).toEqual([30, 35, 35])
    const pr = personalRecord('hip', sessions, sets)
    expect(pr).toMatchObject({ maxKg: 35, maxKgReps: 12 })
  })
  it('flags stalls', () => {
    const h = exerciseHistory('hip', sessions, sets)
    expect(isStalled(h, 'weight')).toBe(false) // 30 → 35 → 35×10 : latest better than first of window
    const h2 = [...h, { ...h[2], sessionId: 'x', week: 4 }]
    expect(isStalled(h2, 'weight')).toBe(true)  // 35×12, 35×10, 35×10 → no progress
  })
  it('compares weeks', () => {
    const c = compareWeeks('hip', 2, exerciseHistory('hip', sessions, sets))
    expect(c.diffKg).toBe(5)
  })
  it('computes weekly completion and next workout', () => {
    const days: ProgramDay[] = [1, 2, 3].map((n) => ({ id: `d${n}`, program_id: 'x', position: n, code: '', name: '', focus: '', weekday: n * 2 - 1 }))
    const ss = [sess('a', 5, '2026-11-30', 'completed', 'd1'), sess('b', 5, '2026-12-02', 'in_progress', 'd2')]
    expect(weekStatus(5, days, ss).done).toBe(1)
    expect(nextWorkout(5, days, ss)?.id).toBe('d2')
    expect(nextWorkout(6, days, ss)?.id).toBe('d1')
  })
})
