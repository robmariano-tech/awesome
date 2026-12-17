import { describe, expect, it } from 'vitest'
import exercises from '../src/data/exercises.json'
import templates from '../src/data/programTemplates.json'

const cat = new Map(exercises.map((e) => [e.id, e.category]))

describe('HYBRID standard: every workout has 8 exercises', () => {
  for (const t of templates.templates) {
    for (const d of t.days) {
      it(`${t.id} / ${d.code}: mobility + 6 main + 15 min cardio`, () => {
        const xs = [...d.exercises].sort((a, b) => a.position - b.position)
        expect(xs).toHaveLength(8)
        expect(cat.get(xs[0].slug)).toBe('mobility')
        for (const x of xs.slice(1, 7)) expect(['mobility', 'cardio']).not.toContain(cat.get(x.slug))
        expect(cat.get(xs[7].slug)).toBe('cardio')
        expect([xs[7].sets, xs[7].reps_min, xs[7].reps_max]).toEqual([1, 15, 15])
        expect(new Set(xs.map((x) => x.slug)).size).toBe(8)
      })
    }
  }
})

describe('worker exercise list is in sync with the library', () => {
  it('ids and categories match src/data/exercises.json', async () => {
    const w = await import('../worker/exerciseIds')
    expect([...w.EXERCISE_IDS]).toEqual(exercises.map((e) => e.id))
    expect(w.EXERCISE_CATEGORY).toEqual(Object.fromEntries(exercises.map((e) => [e.id, e.category])))
  })
})
