import { describe, expect, it } from 'vitest'
import { getLang, setLang, tr } from '../src/lib/i18n'
import { EN } from '../src/lib/i18n.en'
import { expectedShare, waterGoalMl, waterStatus } from '../src/lib/water'

describe('water goal', () => {
  it('uses 35 ml/kg, +500 ml on training days, clamped 1.5–4.5 L', () => {
    expect(waterGoalMl(62, false)).toBe(2150)          // 62 × 35 = 2170 → 2150
    expect(waterGoalMl(62, true)).toBe(2650)
    expect(waterGoalMl(62, true, 'lose_fat')).toBe(2900)
    expect(waterGoalMl(null, false)).toBe(2000)        // no weight recorded
    expect(waterGoalMl(30, false)).toBe(1500)          // floor
    expect(waterGoalMl(150, true)).toBe(4500)          // ceiling
  })
  it('spreads the goal over 7:00–21:00 and flags when behind', () => {
    const at = (h: number) => new Date(2026, 10, 30, h, 0)
    expect(expectedShare(at(6))).toBe(0)
    expect(expectedShare(at(14))).toBe(0.5)
    expect(expectedShare(at(22))).toBe(1)
    expect(waterStatus(0, 2000, at(6)).status).toBe('early')
    expect(waterStatus(1000, 2000, at(14)).status).toBe('on_track')
    const behind = waterStatus(200, 2000, at(14))
    expect(behind.status).toBe('behind')
    expect(behind.missingNow).toBe(800)
    expect(waterStatus(2100, 2000, at(9)).status).toBe('done')
  })
})

describe('i18n', () => {
  it('translates with placeholders and falls back to Portuguese', () => {
    const before = getLang()
    setLang('en')
    expect(tr('Semana {n} · {focus}', { n: 3, focus: 'Glutes' })).toBe('Week 3 · Glutes')
    expect(tr('Texto que não existe no dicionário')).toBe('Texto que não existe no dicionário')
    setLang('pt')
    expect(tr('Semana {n} · {focus}', { n: 3, focus: 'Glúteos' })).toBe('Semana 3 · Glúteos')
    setLang(before)
  })
  it('keeps every placeholder in the English text', () => {
    for (const [pt, en] of Object.entries(EN)) {
      const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',')
      expect(ph(en), pt).toBe(ph(pt))
    }
  })
})
