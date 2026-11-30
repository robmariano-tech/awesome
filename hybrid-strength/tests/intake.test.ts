import { beforeAll, describe, expect, it } from 'vitest'
import { setLang } from '../src/lib/i18n'
import { EMPTY_INTAKE, intakeFlags, intakeMessage, needsMedicalClearance, recommendTemplate, stepErrors, type IntakeAnswers } from '../src/lib/intake'
import { PROGRAM_TEMPLATES } from '../src/lib/programTemplates'

beforeAll(() => setLang('pt'))
const base: IntakeAnswers = {
  ...EMPTY_INTAKE, age: 30, height_cm: 175, weight_kg: 80, activity: 'light', sleep_hours: 7, stress: 2,
  heart: 'no', chest_pain: 'no', dizziness: 'no', chronic: 'no', medication: 'no', injuries: 'no', surgery: 'no', pregnancy: 'no', doctor_restriction: 'no', smoker: 'no',
  experience: '6to24m', days_per_week: 3, session_minutes: 60, place: 'gym', goal_type: 'gain_muscle', goal_1m: 'Treinar 3x', goal_3m: '+2 kg de massa',
}

describe('initial questionnaire', () => {
  it('validates each step', () => {
    expect(stepErrors('about', EMPTY_INTAKE).length).toBe(4)
    expect(stepErrors('health', { ...base, heart: null })).toEqual(['Responda Sim ou Não em todas as perguntas de saúde.'])
    expect(stepErrors('health', { ...base, injuries: 'yes' })).toEqual(['Marque onde é a lesão ou dor.'])
    for (const s of ['about', 'health', 'training', 'goals'] as const) expect(stepErrors(s, base)).toEqual([])
  })
  it('PAR-Q style flags: risk answers ask for medical clearance; injuries/sleep are attention points', () => {
    expect(intakeFlags(base)).toEqual([])
    expect(needsMedicalClearance({ ...base, chest_pain: 'yes' })).toBe(true)
    const f = intakeFlags({ ...base, injuries: 'yes', injury_areas: ['knee'], injury_detail: 'LCA 2022', medication: 'yes', medication_detail: 'Losartana', sleep_hours: 5 })
    expect(f.map((x) => x.level)).toEqual(['attention', 'attention', 'attention'])
    expect(f[1].text).toContain('Joelho')
    expect(f[1].text).toContain('LCA 2022')
    expect(f[0].text).toContain('Losartana')
    expect(needsMedicalClearance({ ...base, injuries: 'yes', injury_areas: ['knee'] })).toBe(false)
  })
  it('suggests a program that exists', () => {
    const ids = new Set(PROGRAM_TEMPLATES.map((t) => t.id))
    const cases: [Partial<IntakeAnswers>, string][] = [
      [{ place: 'outdoor' }, 'outdoor_12'], [{ place: 'home', experience: 'none' }, 'home'], [{ place: 'home' }, 'home_12'],
      [{ goal_type: 'lose_fat' }, 'fat_loss_12'], [{ experience: 'none' }, 'full_body'], [{ goal_type: 'performance' }, 'strength'],
      [{ days_per_week: 4 }, 'hypertrophy_12'], [{}, 'hypertrophy'],
    ]
    for (const [p, want] of cases) {
      const got = recommendTemplate({ ...base, ...p })
      expect(got, JSON.stringify(p)).toBe(want)
      expect(ids.has(got)).toBe(true)
    }
  })
  it('coach message has the goals and the attention points', () => {
    const m = intakeMessage({ ...base, heart: 'yes' })
    expect(m).toContain('Treinar 3x')
    expect(m).toContain('+2 kg de massa')
    expect(m).toContain('Pontos de atenção')
  })
})
