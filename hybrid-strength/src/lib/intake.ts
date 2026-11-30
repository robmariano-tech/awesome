// Initial questionnaire (anamnesis) filled in by each client after sign-up.
// Health screening follows the PAR-Q+ idea: any "yes" = ask for medical clearance
// before intense training. The coach sees flags, goals and a suggested program.
import { tr } from './i18n'
import type { GoalType } from './types'

export type YesNo = 'yes' | 'no' | null
export type Experience = 'none' | 'lt6m' | '6to24m' | 'gt2y'
export type Place = 'gym' | 'home' | 'outdoor' | 'mixed'
export type Activity = 'sedentary' | 'light' | 'active' | 'very_active'

export interface IntakeAnswers {
  version: 1
  // 1 · about you
  age: number | null
  height_cm: number | null
  weight_kg: number | null
  activity: Activity | null
  sleep_hours: number | null
  stress: number | null // 1–5
  // 2 · health (PAR-Q style)
  heart: YesNo
  chest_pain: YesNo
  dizziness: YesNo
  chronic: YesNo
  chronic_detail: string
  medication: YesNo
  medication_detail: string
  injuries: YesNo
  injury_areas: string[]
  injury_detail: string
  surgery: YesNo
  surgery_detail: string
  pregnancy: YesNo
  doctor_restriction: YesNo
  smoker: YesNo
  // 3 · training
  experience: Experience | null
  days_per_week: number | null
  session_minutes: number | null
  place: Place | null
  equipment: string[]
  likes: string
  dislikes: string
  other_sports: string
  // 4 · goals & habits
  goal_type: GoalType | null
  goal_1m: string
  goal_3m: string
  motivation: number | null // 1–10
  meals_per_day: number | null
  water_liters: number | null
  diet_notes: string
  notes: string
}

export const EMPTY_INTAKE: IntakeAnswers = {
  version: 1, age: null, height_cm: null, weight_kg: null, activity: null, sleep_hours: null, stress: null,
  heart: null, chest_pain: null, dizziness: null, chronic: null, chronic_detail: '', medication: null, medication_detail: '',
  injuries: null, injury_areas: [], injury_detail: '', surgery: null, surgery_detail: '', pregnancy: null, doctor_restriction: null, smoker: null,
  experience: null, days_per_week: null, session_minutes: null, place: null, equipment: [], likes: '', dislikes: '', other_sports: '',
  goal_type: null, goal_1m: '', goal_3m: '', motivation: null, meals_per_day: null, water_liters: null, diet_notes: '', notes: '',
}

export interface IntakeRecord { answers: IntakeAnswers; completed_at: string; updated_at: string }

export const HEALTH_QUESTIONS: { key: 'heart' | 'chest_pain' | 'dizziness' | 'chronic' | 'medication' | 'injuries' | 'surgery' | 'pregnancy' | 'doctor_restriction' | 'smoker'; q: string; detail?: 'chronic_detail' | 'medication_detail' | 'surgery_detail'; detailHint?: string; risk: boolean }[] = [
  { key: 'heart', q: 'Algum médico já disse que você tem problema no coração ou pressão alta?', risk: true },
  { key: 'chest_pain', q: 'Sente dor no peito em repouso ou durante esforço físico?', risk: true },
  { key: 'dizziness', q: 'Já perdeu o equilíbrio por tontura ou desmaiou nos últimos 12 meses?', risk: true },
  { key: 'chronic', q: 'Tem alguma doença crônica (diabetes, asma, tireoide, colesterol alto, outra)?', detail: 'chronic_detail', detailHint: 'Qual? Está controlada?', risk: true },
  { key: 'medication', q: 'Toma algum medicamento regularmente?', detail: 'medication_detail', detailHint: 'Quais e para quê?', risk: false },
  { key: 'injuries', q: 'Tem ou já teve lesão, dor frequente ou problema nas articulações/coluna?', risk: false },
  { key: 'surgery', q: 'Já fez alguma cirurgia?', detail: 'surgery_detail', detailHint: 'Qual e quando?', risk: false },
  { key: 'pregnancy', q: 'Está grávida ou teve parto nos últimos 12 meses? (se não se aplica, responda Não)', risk: true },
  { key: 'doctor_restriction', q: 'Algum médico já recomendou limitar a atividade física?', risk: true },
  { key: 'smoker', q: 'Fuma?', risk: false },
]

export const INJURY_AREAS: [string, string][] = [
  ['knee', 'Joelho'], ['lower_back', 'Lombar'], ['shoulder', 'Ombro'], ['hip', 'Quadril'], ['neck', 'Pescoço'],
  ['wrist_elbow', 'Punho / cotovelo'], ['ankle', 'Tornozelo'], ['other', 'Outro lugar'],
]
export const EQUIPMENT: [string, string][] = [
  ['dumbbells', 'Halteres'], ['bands', 'Elásticos'], ['kettlebell', 'Kettlebell'], ['bar', 'Barra fixa'], ['bench', 'Banco / step'], ['ball', 'Bola suíça'], ['none', 'Nenhum'],
]
export const EXPERIENCE_LABEL: Record<Experience, string> = { none: 'Nunca treinei', lt6m: 'Menos de 6 meses', '6to24m': '6 meses a 2 anos', gt2y: 'Mais de 2 anos' }
export const PLACE_LABEL: Record<Place, string> = { gym: 'Academia', home: 'Em casa', outdoor: 'Ao ar livre', mixed: 'Misto' }
export const ACTIVITY_LABEL: Record<Activity, string> = { sedentary: 'Sentado quase o dia todo', light: 'Pouco ativo', active: 'Ativo (em pé / caminho bastante)', very_active: 'Muito ativo (trabalho físico)' }

export type StepId = 'about' | 'health' | 'training' | 'goals'
export const STEPS: { id: StepId; title: string }[] = [
  { id: 'about', title: 'Sobre você' }, { id: 'health', title: 'Saúde' }, { id: 'training', title: 'Treino' }, { id: 'goals', title: 'Objetivos' },
]

/** Missing required answers for a step (returned as messages). */
export function stepErrors(step: StepId, a: IntakeAnswers): string[] {
  const e: string[] = []
  if (step === 'about') {
    if (a.age == null || a.age < 12 || a.age > 100) e.push(tr('Informe sua idade.'))
    if (a.height_cm == null || a.height_cm < 100 || a.height_cm > 230) e.push(tr('Informe sua altura em cm.'))
    if (a.weight_kg == null || a.weight_kg < 30 || a.weight_kg > 300) e.push(tr('Informe seu peso em kg.'))
    if (!a.activity) e.push(tr('Como é sua rotina no dia a dia?'))
  }
  if (step === 'health') {
    if (HEALTH_QUESTIONS.some((q) => a[q.key] == null)) e.push(tr('Responda Sim ou Não em todas as perguntas de saúde.'))
    if (a.injuries === 'yes' && !a.injury_areas.length) e.push(tr('Marque onde é a lesão ou dor.'))
  }
  if (step === 'training') {
    if (!a.experience) e.push(tr('Qual é sua experiência com treino?'))
    if (!a.days_per_week) e.push(tr('Quantos dias por semana você pode treinar?'))
    if (!a.place) e.push(tr('Onde você vai treinar?'))
  }
  if (step === 'goals') {
    if (!a.goal_type) e.push(tr('Escolha seu objetivo principal.'))
    if (!a.goal_1m.trim()) e.push(tr('Escreva sua meta para 1 mês.'))
    if (!a.goal_3m.trim()) e.push(tr('Escreva sua meta para 3 meses.'))
  }
  return e
}

export interface Flag { level: 'risk' | 'attention'; text: string }

/** Health/attention points for the coach (PAR-Q "yes" = medical clearance recommended). */
export function intakeFlags(a: IntakeAnswers): Flag[] {
  const f: Flag[] = []
  for (const q of HEALTH_QUESTIONS) {
    if (a[q.key] !== 'yes') continue
    if (q.key === 'injuries') {
      const areas = a.injury_areas.map((k) => tr(INJURY_AREAS.find(([x]) => x === k)?.[1] ?? k)).join(', ')
      f.push({ level: 'attention', text: `${tr('Lesão/dor')}: ${areas}${a.injury_detail ? ` — ${a.injury_detail}` : ''}` })
    } else if (q.key === 'smoker') f.push({ level: 'attention', text: tr('Fumante') })
    else {
      const det = q.detail ? a[q.detail] : ''
      f.push({ level: q.risk ? 'risk' : 'attention', text: `${tr(q.q)} ${tr('Sim')}${det ? ` — ${det}` : ''}` })
    }
  }
  if (a.sleep_hours != null && a.sleep_hours < 6) f.push({ level: 'attention', text: tr('Dorme menos de 6 h por noite') })
  if (a.stress != null && a.stress >= 4) f.push({ level: 'attention', text: tr('Estresse alto') })
  return f
}

export const needsMedicalClearance = (a: IntakeAnswers) => intakeFlags(a).some((f) => f.level === 'risk')

/** Suggested ready-made program from place, goal, experience and available days. */
export function recommendTemplate(a: IntakeAnswers): string {
  const days = a.days_per_week ?? 3
  if (a.place === 'outdoor') return 'outdoor_12'
  if (a.place === 'home') return a.experience === 'none' ? 'home' : 'home_12'
  if (a.goal_type === 'lose_fat') return 'fat_loss_12'
  if (a.experience === 'none' || a.experience === 'lt6m') return 'full_body'
  if (a.goal_type === 'performance') return 'strength'
  if (a.goal_type === 'gain_muscle') return days >= 4 ? 'hypertrophy_12' : 'hypertrophy'
  return days >= 4 ? 'hypertrophy_12' : 'full_body'
}

/** Short text sent to the coach's chat when the questionnaire is submitted. */
export function intakeMessage(a: IntakeAnswers): string {
  const flags = intakeFlags(a)
  const lines = [`📋 ${tr('Preenchi o questionário inicial.')}`, `🎯 ${tr('1 mês')}: ${a.goal_1m.trim()}`, `🎯 ${tr('3 meses')}: ${a.goal_3m.trim()}`]
  if (flags.length) lines.push(`⚠️ ${tr('Pontos de atenção')}: ${flags.map((x) => x.text).join(' · ')}`)
  return lines.join('\n')
}
