// "Coach IA": personalised tips. Uses Claude (artifact `sample` capability) when
// available, and always has rule-based tips as a fallback.
import { getSample } from './claudeRuntime'
import { getLang, locale, tr } from './i18n'
import {
  exerciseHistory, feedbackFor, fmtKg, isStalled, nextWorkout, phaseForWeek, recommend, rirLabel, setsFor, toISODate,
} from './progression'
import type { AthleteData } from './types'
import { waterGoalMl } from './water'

export interface Tip { title: string; text: string; kind: 'training' | 'recovery' | 'nutrition' | 'hydration' | 'motivation' }

function latestWeight(d: AthleteData): number | null {
  const m = [...d.measurements].reverse().find((x) => x.weight_kg != null)
  return m?.weight_kg ?? null
}

/** Exercises (by name) whose last session earned a load increase / that are stalled. */
function progressSignals(d: AthleteData, week: number) {
  const phase = phaseForWeek(week, d.phases)
  const ready: string[] = [], stalled: string[] = []
  for (const pe of d.programExercises) {
    const ex = d.exercises.find((e) => e.id === pe.exercise_id)
    if (!ex) continue
    const hist = exerciseHistory(ex.id, d.sessions, d.sets)
    const last = hist[hist.length - 1]
    if (last) {
      const ss = setsFor(d.sets, last.sessionId, pe.id)
      const rec = recommend(pe, ex, ss.length ? ss : d.sets.filter((s) => s.session_id === last.sessionId && s.exercise_id === ex.id), feedbackFor(d.feedback, last.sessionId, pe.id), phase)
      if (rec.kind === 'increase' && (pe.target_load_kg == null || (rec.suggestedKg ?? 0) > pe.target_load_kg)) ready.push(ex.name_pt)
    }
    if (isStalled(hist, ex.tracking)) stalled.push(ex.name_pt)
  }
  return { ready: [...new Set(ready)], stalled: [...new Set(stalled)], phase }
}

/** Rule-based tips — always available, no AI needed. */
export function ruleTips(d: AthleteData, week: number): Tip[] {
  const tips: Tip[] = []
  const { ready, stalled, phase } = progressSignals(d, week)
  const days = [...d.days].sort((a, b) => a.position - b.position)
  const next = nextWorkout(week, days, d.sessions)
  const w = latestWeight(d)

  if (next) tips.push({ kind: 'training', title: tr('Próximo treino: {name}', { name: tr(next.name) }), text: tr('Foco em {focus}. Meta de esforço desta semana: {rir} — termine cada série sentindo que ainda faria essa quantidade de repetições com boa técnica.', { focus: tr(next.focus), rir: rirLabel(phase) }) })
  if (ready.length) tips.push({ kind: 'training', title: tr('Hora de subir a carga'), text: tr('Você completou o topo da faixa em: {list}. Confirme o aumento sugerido na tela do treino.', { list: ready.slice(0, 4).join(', ') }) })
  if (stalled.length) tips.push({ kind: 'training', title: tr('Exercícios estagnados'), text: tr('{list} não evoluíram nas últimas sessões. Tente +1 repetição antes de subir peso, desça mais devagar (3 s) e confira se está dormindo bem.', { list: stalled.slice(0, 3).join(', ') }) })
  if (w) {
    const lo = Math.round(w * 1.6), hi = Math.round(w * 2.0)
    tips.push({ kind: 'nutrition', title: tr('Proteína do dia'), text: tr('Para ganhar força e preservar músculo, mire em {lo}–{hi} g de proteína por dia, divididos em 3–4 refeições.', { lo, hi }) })
  } else {
    tips.push({ kind: 'nutrition', title: tr('Registre seu peso'), text: tr('Com o seu peso registrado em Corpo, o app calcula sua meta de água e de proteína.') })
  }
  tips.push({ kind: 'hydration', title: tr('Água'), text: tr('Sua meta hoje é de {l} L. Leve uma garrafa para o treino e beba 500 ml até 2 h antes.', { l: (waterGoalMl(w, !!next && next.weekday === new Date().getDay(), d.athlete.goal_type) / 1000).toLocaleString(locale()) }) })
  tips.push({ kind: 'recovery', title: tr('Cardio na medida certa'), text: tr('Faça o treino de força primeiro. Se quiser cardio, 20–30 min leves depois do treino ou nos dias livres — caminhar 8–10 mil passos por dia já ajuda muito na perda de gordura.') })
  tips.push({ kind: 'recovery', title: tr('Sono'), text: tr('Durma 7–9 h. É durante o sono que o músculo se recupera e a força aparece no próximo treino.') })
  return tips
}

function contextText(d: AthleteData, week: number): string {
  const { ready, stalled, phase } = progressSignals(d, week)
  const last = [...d.sessions].filter((s) => s.status === 'completed').slice(-3).map((s) => {
    const day = d.days.find((x) => x.id === s.program_day_id) ?? d.archivedDays?.find((x) => x.id === s.program_day_id)
    const ex = [...d.programExercises, ...(d.archivedProgramExercises ?? [])].filter((p) => p.day_id === s.program_day_id).map((pe) => {
      const e = d.exercises.find((x) => x.id === pe.exercise_id)
      const ss = setsFor(d.sets, s.id, pe.id).filter((x) => x.completed)
      return ss.length ? `${e?.name_en ?? pe.exercise_id}: ${ss.map((x) => `${x.weight_kg ?? 0}kg×${x.reps}`).join(', ')}` : null
    }).filter(Boolean)
    return `${(s.completed_at ?? s.started_at).slice(0, 10)} ${day?.name ?? ''} — ${ex.join('; ')}${s.athlete_notes ? ` (notes: ${s.athlete_notes})` : ''}`
  })
  const ms = d.measurements.slice(-4).map((m) => `${m.measured_on}: weight ${m.weight_kg ?? '-'} kg, waist ${m.waist_cm ?? '-'} cm, hip ${m.hip_cm ?? '-'} cm, thigh ${m.thigh_cm ?? '-'} cm`)
  const today = toISODate(new Date())
  const water = d.water.find((x) => x.day === today)?.ml ?? 0
  const plan = [...d.days].sort((a, b) => a.position - b.position).map((day) => `${day.name} (${day.focus}): ` + d.programExercises.filter((p) => p.day_id === day.id).sort((a, b) => a.position - b.position).map((pe) => {
    const e = d.exercises.find((x) => x.id === pe.exercise_id)
    return `${e?.name_en ?? pe.exercise_id} ${pe.sets}x${pe.reps_min}-${pe.reps_max}`
  }).join(', '))
  return [
    `Athlete: age ${d.athlete.age ?? '?'}, height ${d.athlete.height_cm ?? '?'} cm, level ${d.athlete.training_level ?? '?'}, injuries: ${d.athlete.injuries ?? 'none'}, goal: ${d.athlete.goal_type ?? d.athlete.goal ?? 'strength + body composition'}.`,
    `Program: ${d.program?.weeks ?? 8}-week block "${d.program?.name ?? ''}", week ${week}, phase "${phase?.label ?? ''}", target effort ${rirLabel(phase)} (reps in reserve). ${d.days.length} sessions/week.`,
    `Plan: ${plan.join(' | ')}`,
    `Last sessions: ${last.length ? last.join(' | ') : 'none yet'}`,
    `Ready for load increase: ${ready.join(', ') || 'none'}. Stalled: ${stalled.join(', ') || 'none'}.`,
    `Body measurements: ${ms.length ? ms.join(' | ') : 'none recorded'}.`,
    `Water today: ${water} ml of ${waterGoalMl(latestWeight(d), false, d.athlete.goal_type)} ml goal.`,
  ].join('\n')
}

const RULES = () => `You are a friendly, evidence-based strength coach assistant inside a strength training app called HYBRID STRENGTH.
Answer in ${getLang() === 'en' ? 'English' : 'Brazilian Portuguese'}. Be concise, warm and practical.
Never give medical diagnoses or extreme diets; for pain, injury or medical questions tell them to stop and talk to a health professional and their coach.
Never change their training plan yourself — suggest and tell them to confirm with their coach.`

export async function isAiAvailable(): Promise<boolean> {
  return (await getSample()) != null
}

/** 3–5 personalised tips from Claude. Throws {code} on failure. */
export async function aiTips(d: AthleteData, week: number): Promise<Tip[]> {
  const sample = await getSample()
  if (!sample) throw Object.assign(new Error('unavailable'), { code: 'not_granted' })
  const prompt = `${RULES()}

Here is their current data:
${contextText(d, week)}

Give 4 personalised, specific tips for this week (training technique/progression, recovery, nutrition, hydration).
Reply with ONLY a JSON array like [{"title":"short title","text":"1-3 sentences","kind":"training|recovery|nutrition|hydration|motivation"}].`
  const out = await sample.json(prompt, { cache: { gcTime: 3_600_000 } })
  if (!Array.isArray(out)) throw Object.assign(new Error('bad'), { code: 'invalid_json' })
  return out.filter((x: unknown) => x && typeof (x as Tip).title === 'string' && typeof (x as Tip).text === 'string').slice(0, 6) as Tip[]
}

export interface ChatTurn { role: 'user' | 'assistant'; content: string }

/** Ask the AI coach a question, streaming the answer. */
export async function aiAsk(d: AthleteData, week: number, history: ChatTurn[], onText: (t: string) => void, signal: AbortSignal): Promise<string> {
  const sample = await getSample()
  if (!sample) throw Object.assign(new Error('unavailable'), { code: 'not_granted' })
  const intro: ChatTurn = { role: 'user', content: `${RULES()}\n\nTheir data:\n${contextText(d, week)}\n\nThe conversation follows. Keep answers under 150 words unless they ask for detail. You can suggest exercises from a library of 200 (gym, bodyweight, functional, home).` }
  const { text } = await sample([intro, ...history.slice(-10)], { cache: false, signal, onText: ({ text: t }: { text: string }) => onText(t), modelTier: 'quick' })
  return text
}

export { fmtKg }
