import { beforeAll, describe, expect, it } from 'vitest'
import { setLang } from '../src/lib/i18n'
import exercisesJson from '../src/data/exercises.json'
import { reportMessage, safetyAdvice, suggestAlternatives } from '../src/lib/alternatives'
import { exerciseMuscles } from '../src/lib/muscles'
import type { Exercise } from '../src/lib/types'

const all = exercisesJson as unknown as Exercise[]
const ex = (id: string) => all.find((e) => e.id === id)!
const primaries = (e: Exercise) => [...exerciseMuscles(e)].filter(([, w]) => w === 1).map(([k]) => k)

beforeAll(() => setLang('pt'))

describe('Coach IA alternatives', () => {
  it('knee pain on Bulgarian split squat → same muscles, no lunges/jumps/split squats', () => {
    const s = suggestAlternatives(ex('bulgarian-split-squat'), all, { issue: 'pain', area: 'knee' })
    expect(s).toHaveLength(3)
    for (const x of s) {
      expect(x.exercise.id).not.toMatch(/lunge|jump|split|step-up|barbell-squat/)
      expect(primaries(x.exercise).some((k) => primaries(ex('bulgarian-split-squat')).includes(k))).toBe(true)
    }
  })
  it('lower-back pain on Romanian deadlift → no deadlifts, good mornings or swings', () => {
    const s = suggestAlternatives(ex('romanian-deadlift'), all, { issue: 'pain', area: 'lower_back' })
    expect(s.length).toBeGreaterThan(0)
    for (const x of s) expect(x.exercise.id).not.toMatch(/deadlift|good-morning|swing|hyperextension/)
  })
  it('shoulder pain on a chest press keeps leg press possible but removes presses/dips', () => {
    const s = suggestAlternatives(ex('chest-press'), all, { issue: 'pain', area: 'shoulder', limit: 10 })
    for (const x of s) expect(x.exercise.id).not.toMatch(/bench-press|dip|push-?up|incline/)
  })
  it('home exercise → suggestions you can do at home first', () => {
    const s = suggestAlternatives(ex('squats-with-bands'), all, { issue: 'dislike' })
    expect(s.every((x) => x.exercise.category !== 'gym')).toBe(true)
  })
  it('excludes exercises already in the day and the exercise itself', () => {
    const s = suggestAlternatives(ex('leg-press'), all, { issue: 'dislike', exclude: new Set(['hack-squat', 'barbell-squat']) })
    expect(s.map((x) => x.exercise.id)).not.toContain('leg-press')
    expect(s.map((x) => x.exercise.id)).not.toContain('hack-squat')
  })
  it('safety advice and coach message', () => {
    expect(safetyAdvice('pain', 8)).toMatch(/pare este exercício/)
    expect(safetyAdvice('dislike', null)).toBeNull()
    const m = reportMessage({ exercise: ex('leg-press'), dayName: 'Inferiores A', issue: 'pain', area: 'knee', intensity: 6, note: 'dói ao descer', swappedTo: ex('hip-thrust') })
    expect(m).toContain('Leg Press 45°')
    expect(m).toContain('joelho')
    expect(m).toContain('6/10')
    expect(m).toContain('dói ao descer')
    expect(m).toContain('Elevação Pélvica')
  })
})
