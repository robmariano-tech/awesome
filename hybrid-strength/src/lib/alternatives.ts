// "Coach IA" exercise substitutions: when an exercise hurts, feels uncomfortable or
// the person simply does not like it, suggest replacements that train the same
// muscles, avoid stressing the sore area and fit where they train (gym / home / outdoor).
// Rule-based — no external AI service is involved.
import { exerciseMuscles, MUSCLE_LABEL, type MuscleKey } from './muscles'
import { tr } from './i18n'
import type { Exercise } from './types'

export type Issue = 'pain' | 'discomfort' | 'dislike'
export type Area = 'knee' | 'lower_back' | 'shoulder' | 'hip' | 'wrist_elbow' | 'ankle' | 'neck' | 'other'

export const AREA_LABEL: Record<Area, string> = {
  knee: 'Joelho', lower_back: 'Lombar', shoulder: 'Ombro', hip: 'Quadril', wrist_elbow: 'Punho / cotovelo',
  ankle: 'Tornozelo', neck: 'Pescoço', other: 'Outro lugar',
}
export const ISSUE_LABEL: Record<Issue, string> = { pain: 'Dor', discomfort: 'Desconforto', dislike: 'Não gostei' }

/** Exercises (by id) that load each area heavily — avoided when that area hurts. */
const STRESS: Record<Area, RegExp | null> = {
  knee: /jump|bound|skipping|lunge|split|step-up|squat|leg-press|calf-press|leg-extension|sled|box|star|scissors|pistol|rope-jumping|mountain/,
  lower_back: /deadlift|good-morning|bent-over|t-bar|swing|clean|hyperextension|back-extension|rollout|ab-roller|jackknife|sit-up|barbell-squat|front-barbell-squat|pull-through|windmill|slam|thruster|pass-between|figure-8/,
  shoulder: /(?<!leg-|calf-)press|dip|push-up|pushup|raise(?!s-with-bands)|upright|flye?s?\b|crossover|butterfly|pullup|pull-up|chin-up|thruster|turkish|windmill|slam|battling|renegade|overhead|arnold|military|lateral-raise|skullcrusher|bench-press|incline|clean|throw|snatch|high-pull|chest-pass/,
  hip: /sumo|plie|adduct|abduct|lateral-bound|split-jump|monster-walk|lunge|split-squat|bulgarian|kickback|step-up/,
  wrist_elbow: /push-up|pushup|dip|skullcrusher|(?<!leg-|hamstring-)curl|plank|renegade|mountain|bench-press|front-barbell|clean|triceps|tricep|kettlebell-figure|spider|chest-pass|throw|slam|clean/,
  ankle: /jump|bound|skipping|rope-jumping|calf|lunge|step-up|sled|star|scissors|box|mountain/,
  neck: /shrug|upright|military|overhead|crunch|sit-up|jackknife|heel-touch|air-bike/,
  other: null,
}

/** Where an exercise can be done: gym equipment vs. home/outdoor (bodyweight, bands, ball, rope). */
function setting(ex: Exercise): 'gym' | 'home' {
  return ex.category === 'gym' ? 'gym' : ex.category === 'home' || ex.category === 'bodyweight' ? 'home' : /kettlebell|medicine|trenó|corda naval|halter/i.test(ex.equipment) ? 'gym' : 'home'
}
const gentle = (ex: Exercise) => /máquina|polia|cabo|elástico|mini band/i.test(ex.equipment) || ex.level === 'Iniciante'

export interface Suggestion { exercise: Exercise; reasons: string[]; score: number }

export function suggestAlternatives(
  current: Exercise, all: Exercise[],
  opts: { issue: Issue; area?: Area | null; exclude?: Set<string>; limit?: number },
): Suggestion[] {
  const block = (e: Exercise) => (e.category === 'mobility' || e.category === 'cardio' ? e.category : 'main')
  if (current.category === 'cardio') {
    // Pain or limitation: prefer low-impact options over running.
    return all.filter((ex) => ex.category === 'cardio' && ex.id !== current.id && !opts.exclude?.has(ex.id))
      .map((ex) => ({ exercise: ex, reasons: [tr('Outro cardio de 15 minutos')], score: /run/.test(ex.id) && opts.issue !== 'dislike' ? 0 : 1 }))
      .sort((a, b) => b.score - a.score || a.exercise.name_pt.localeCompare(b.exercise.name_pt)).slice(0, opts.limit ?? 3)
  }
  const target = exerciseMuscles(current)
  const primary = [...target].filter(([, w]) => w === 1).map(([k]) => k)
  const avoid = opts.issue !== 'dislike' && opts.area ? STRESS[opts.area] : null
  const where = setting(current)
  const out: Suggestion[] = []
  for (const ex of all) {
    if (ex.id === current.id || opts.exclude?.has(ex.id)) continue
    if (block(ex) !== block(current)) continue
    if (avoid && avoid.test(ex.id)) continue
    if (current.tracking === 'time' && ex.tracking !== 'time' && primary.includes('core') === false) continue
    const m = exerciseMuscles(ex)
    const shared: MuscleKey[] = primary.filter((k) => m.get(k) === 1)
    if (!shared.length) continue
    let score = shared.length * 3
    for (const [k, w] of m) if (w === 0.5 && target.has(k)) score += 0.5
    if (setting(ex) === where) score += 2
    if (ex.tracking === current.tracking) score += 1
    if (ex.level === current.level) score += 0.5
    if (opts.issue !== 'dislike' && /jump|bound|throw|slam|clean|snatch/.test(ex.id)) score -= 3
    if (opts.issue !== 'dislike' && gentle(ex)) score += 1.5
    if (opts.issue === 'dislike' && ex.equipment !== current.equipment) score += 1
    const reasons = [tr('Mesmos músculos: {m}', { m: shared.map((k) => tr(MUSCLE_LABEL[k])).join(', ') })]
    if (avoid) reasons.push(tr('Menos carga no(a) {area}', { area: tr(AREA_LABEL[opts.area!]).toLowerCase() }))
    if (opts.issue !== 'dislike' && gentle(ex)) reasons.push(tr('Mais fácil de controlar o movimento'))
    if (setting(ex) === where) reasons.push(where === 'gym' ? tr('Dá para fazer na academia') : tr('Dá para fazer em casa / ao ar livre'))
    out.push({ exercise: ex, reasons, score })
  }
  return out.sort((a, b) => b.score - a.score || a.exercise.name_pt.localeCompare(b.exercise.name_pt)).slice(0, opts.limit ?? 3)
}

/** Safety guidance shown with every pain report. */
export function safetyAdvice(issue: Issue, intensity: number | null): string | null {
  if (issue === 'dislike') return null
  if (issue === 'pain' && (intensity ?? 0) >= 7) return tr('Dor forte: pare este exercício hoje. Se a dor for aguda, com inchaço, formigamento ou não melhorar em alguns dias, procure um médico ou fisioterapeuta.')
  if (issue === 'pain') return tr('Não treine com dor. Pule este exercício hoje ou use a alternativa abaixo, com carga leve. Se a dor continuar, procure um profissional de saúde.')
  return tr('Reduza a carga e a amplitude, priorize a técnica. Se o desconforto virar dor, pare o exercício.')
}

/** Message sent to the coach's chat. */
export function reportMessage(p: { exercise: Exercise; dayName?: string; issue: Issue; area?: Area | null; intensity?: number | null; note?: string; swappedTo?: Exercise | null }): string {
  const parts = [`⚠️ ${tr('Relato no exercício')} ${p.exercise.name_pt}${p.dayName ? ` (${p.dayName})` : ''}: ${tr(ISSUE_LABEL[p.issue])}`]
  if (p.issue !== 'dislike' && p.area) parts[0] += ` — ${tr(AREA_LABEL[p.area]).toLowerCase()}`
  if (p.issue !== 'dislike' && p.intensity != null) parts[0] += ` (${p.intensity}/10)`
  if (p.note?.trim()) parts.push(`${tr('Obs.:')} ${p.note.trim()}`)
  if (p.swappedTo) parts.push(`🔁 ${tr('Troquei por')} ${p.swappedTo.name_pt} ${tr('(sugestão do Coach IA) — confira no meu programa.')}`)
  return parts.join('\n')
}
