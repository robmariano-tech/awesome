import { beforeAll, describe, expect, it } from 'vitest'
import { averageCycle, cycleStatus, phaseForDay, phaseOn, PHASES, type CycleData } from '../src/lib/cycle'
import { setLang } from '../src/lib/i18n'

beforeAll(() => setLang('pt'))
const data = (starts: string[], cycle = 28, period = 5): CycleData => ({
  settings: { tracking: true, cycle_length: cycle, period_length: period, contraception: null, share: true },
  periods: starts.map((s, i) => ({ id: String(i), start_date: s, end_date: null })),
})
const d = (iso: string) => new Date(`${iso}T12:00:00`)

describe('menstrual cycle', () => {
  it('phases for a 28-day cycle: 1–5 menstrual, 6–12 follicular, 13–15 ovulatory, 16–28 luteal', () => {
    const at = (day: number) => phaseForDay(day, 28, 5)
    expect([1, 5].map(at)).toEqual(['menstrual', 'menstrual'])
    expect([6, 12].map(at)).toEqual(['follicular', 'follicular'])
    expect([13, 14, 15].map(at)).toEqual(['ovulatory', 'ovulatory', 'ovulatory'])
    expect([16, 28].map(at)).toEqual(['luteal', 'luteal'])
    // a 32-day cycle ovulates later (~day 18)
    expect(phaseForDay(18, 32, 5)).toBe('ovulatory')
    expect(phaseForDay(14, 32, 5)).toBe('follicular')
  })
  it('average cycle from logged starts ignores implausible gaps', () => {
    expect(averageCycle(data(['2026-09-01', '2026-09-31', '2026-10-30']).periods, 28)).toBe(30)
    expect(averageCycle(data(['2026-09-01', '2026-09-05']).periods, 28)).toBe(28)
    expect(averageCycle(data(['2026-11-01']).periods, 27)).toBe(27)
  })
  it('status: day, phase, PMS window, next period and late period', () => {
    const c = data(['2026-11-10'])
    expect(cycleStatus(c, d('2026-11-10'))).toMatchObject({ day: 1, phase: 'menstrual', nextPeriod: '2026-12-08', daysToNext: 28, late: false })
    expect(cycleStatus(c, d('2026-12-01'))).toMatchObject({ day: 22, phase: 'luteal', latePhase: false })
    expect(cycleStatus(c, d('2026-12-05'))).toMatchObject({ day: 26, latePhase: true })
    expect(cycleStatus(c, d('2026-12-12'))).toMatchObject({ day: 33, late: true })
    expect(cycleStatus(c, d('2026-11-01'))).toBeNull() // before the first log
    expect(cycleStatus({ ...c, settings: { ...c.settings, tracking: false } }, d('2026-11-15'))).toBeNull()
  })
  it('phase of a past workout date', () => {
    const c = data(['2026-10-13', '2026-11-10'])
    expect(phaseOn(c, '2026-11-20T18:00:00Z')!.phase).toBe('follicular')
    expect(phaseOn(c, '2026-11-03')!.phase).toBe('luteal')
  })
  it('every phase has guidance for the athlete and the coach', () => {
    expect(PHASES.map((p) => p.phase)).toEqual(['menstrual', 'follicular', 'ovulatory', 'luteal'])
    for (const p of PHASES) { expect(p.adapt.length).toBeGreaterThan(0); expect(p.short && p.coach && p.body && p.training).toBeTruthy() }
  })
})
