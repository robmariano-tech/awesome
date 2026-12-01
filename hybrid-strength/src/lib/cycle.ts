// Menstrual cycle: phase from the logged period starts + training guidance per phase.
// Effects of the cycle on performance are small and very individual (research is mixed),
// so the guidance is "train by how you feel" with practical adjustments, never a rule.
import { parseLocalDate, toISODate } from './progression'
import { tr } from './i18n'

export type Contraception = 'none' | 'pill' | 'hormonal_iud' | 'copper_iud' | 'implant' | 'other'
export interface CycleSettings { tracking: boolean; cycle_length: number; period_length: number; contraception: Contraception | null; share: boolean; updated_at?: string }
export interface CyclePeriod { id: string; start_date: string; end_date: string | null }
export interface CycleData { settings: CycleSettings; periods: CyclePeriod[] }

export type Phase = 'menstrual' | 'follicular' | 'ovulatory' | 'luteal'

export const CONTRACEPTION_LABEL: Record<Contraception, string> = {
  none: 'Nenhum', pill: 'Pílula', hormonal_iud: 'DIU hormonal', copper_iud: 'DIU de cobre', implant: 'Implante / injeção', other: 'Outro',
}
/** Hormonal methods flatten (or suppress) the natural hormone swings. */
export const isHormonal = (c: Contraception | null) => c === 'pill' || c === 'hormonal_iud' || c === 'implant'

const DAY = 86_400_000
const diffDays = (a: string, b: string) => Math.round((parseLocalDate(a).getTime() - parseLocalDate(b).getTime()) / DAY)

/** Average cycle length from the logged starts (plausible gaps 21–45 days); falls back to the setting. */
export function averageCycle(periods: CyclePeriod[], fallback: number): number {
  const starts = [...periods].map((p) => p.start_date).sort()
  const gaps: number[] = []
  for (let i = 1; i < starts.length; i++) {
    const g = diffDays(starts[i], starts[i - 1])
    if (g >= 21 && g <= 45) gaps.push(g)
  }
  const recent = gaps.slice(-6)
  return recent.length ? Math.round(recent.reduce((a, b) => a + b, 0) / recent.length) : fallback
}

/** Phase for a given day of the cycle (1 = first day of the period). */
export function phaseForDay(day: number, cycleLength: number, periodLength: number): Phase {
  const ovulation = cycleLength - 14 // luteal phase is the more constant part (~14 days)
  if (day <= periodLength) return 'menstrual'
  if (day >= ovulation - 1 && day <= ovulation + 1) return 'ovulatory'
  if (day < ovulation - 1) return 'follicular'
  return 'luteal'
}

export interface CycleStatus {
  day: number
  length: number
  phase: Phase
  /** last ~5 days before the next period (PMS window) */
  latePhase: boolean
  nextPeriod: string
  daysToNext: number
  /** period is later than expected */
  late: boolean
}

/** Status on a date (default today). Null when no period was logged on or before that date. */
export function cycleStatus(data: CycleData | null, on: Date = new Date()): CycleStatus | null {
  if (!data?.settings.tracking || !data.periods.length) return null
  const today = toISODate(on)
  const last = [...data.periods].map((p) => p.start_date).filter((d) => d <= today).sort().at(-1)
  if (!last) return null
  const length = averageCycle(data.periods, data.settings.cycle_length)
  const day = diffDays(today, last) + 1
  const late = day > length
  const shown = late ? length : day
  const next = toISODate(new Date(parseLocalDate(last).getTime() + length * DAY))
  return {
    day, length, phase: phaseForDay(shown, length, data.settings.period_length),
    latePhase: !late && day > length - 5, nextPeriod: next, daysToNext: diffDays(next, today), late,
  }
}

export interface PhaseGuide { phase: Phase; emoji: string; name: string; days: string; body: string; training: string; adapt: string[]; short: string; coach: string }

export const PHASES: PhaseGuide[] = [
  {
    phase: 'menstrual', emoji: '🩸', name: 'Menstrual', days: 'Dias 1–5 (durante a menstruação)',
    body: 'Estrogênio e progesterona estão no ponto mais baixo. Podem aparecer cólica, cansaço, dor nas costas, inchaço e mais sensibilidade à dor.',
    training: 'A força não costuma cair de forma importante — muita gente treina normalmente. O que faz diferença são os sintomas de cada dia.',
    adapt: [
      'Treine pelo que você sente: com cólica ou cansaço, mantenha o treino com 1–2 repetições a mais em reserva (RIR) ou uma série a menos.',
      'Movimento costuma aliviar a cólica: aquecimento mais longo, caminhada leve e mobilidade ajudam.',
      'Capriche em água, sono e alimentos com ferro (carne, feijão, lentilha, folhas verde-escuras).',
    ],
    short: 'Treine pelo que sente: com cólica ou cansaço, deixe 1–2 repetições a mais em reserva.',
    coach: 'Manter o plano; se houver sintomas, permitir RIR +1–2 ou uma série a menos.',
  },
  {
    phase: 'follicular', emoji: '🌱', name: 'Folicular', days: 'Depois da menstruação até perto da ovulação',
    body: 'O estrogênio sobe. Energia, humor, disposição e recuperação tendem a melhorar.',
    training: 'Boa fase para progredir: subir carga, buscar recordes e fazer os treinos mais intensos da semana.',
    adapt: [
      'Aproveite para confirmar os aumentos de carga sugeridos pelo app.',
      'Mantenha o RIR planejado e foque em técnica — ótima fase para aprender e aperfeiçoar exercícios.',
    ],
    short: 'Boa fase para progredir: aproveite para subir carga e buscar recordes.',
    coach: 'Bom momento para progressão de carga e treinos mais exigentes.',
  },
  {
    phase: 'ovulatory', emoji: '✨', name: 'Ovulatória', days: '~3 dias no meio do ciclo',
    body: 'Pico de estrogênio e LH. Muitas pessoas se sentem no auge da força e da disposição.',
    training: 'Dá para treinar pesado. Alguns estudos sugerem ligamentos um pouco mais frouxos nesses dias.',
    adapt: [
      'Aqueça bem e capriche no controle em saltos, aterrissagens e mudanças de direção.',
      'Pode buscar cargas altas — sempre com boa execução.',
    ],
    short: 'Força em alta: pode treinar pesado, com aquecimento e técnica caprichados.',
    coach: 'Pode treinar pesado; reforçar aquecimento e controle em saltos/aterrissagens.',
  },
  {
    phase: 'luteal', emoji: '🌙', name: 'Lútea', days: 'Da ovulação até a próxima menstruação (~14 dias)',
    body: 'A progesterona fica alta: a temperatura do corpo e a frequência cardíaca sobem, o esforço parece maior, a fome aumenta e o corpo retém mais líquido. Nos últimos dias (TPM) podem vir inchaço, irritação, sono pior e menos energia.',
    training: 'O mesmo peso pode parecer mais pesado e treinos longos ou no calor rendem menos. É normal a percepção de esforço subir.',
    adapt: [
      'Mantenha o treino de força. Se o esforço estiver alto, segure a carga em vez de subir e descanse um pouco mais entre as séries.',
      'Nos dias de TPM vale tirar uma série dos exercícios acessórios, se precisar.',
      'Beba mais água; a balança pode subir 0,5–2 kg só por retenção. Compare o peso de mês a mês na mesma fase.',
    ],
    short: 'O esforço parece maior: segure a carga se precisar, descanse mais e beba mais água.',
    coach: 'Esperar percepção de esforço maior; manter carga em vez de subir, descanso maior; retenção pode subir o peso.',
  },
]
export const guideFor = (p: Phase) => PHASES.find((x) => x.phase === p)!

export const CYCLE_DISCLAIMER = 'Cada corpo é diferente: os estudos mostram efeitos pequenos e muito individuais. Use o app para descobrir o seu padrão — compare a intensidade percebida e as cargas em cada fase. Pílula, DIU hormonal e implante mudam ou suprimem essas variações. Cólica muito forte, ciclo muito irregular ou ausência de menstruação: procure um(a) ginecologista.'

/** Phase label for a past date (used next to logged workouts). */
export function phaseOn(data: CycleData | null, isoDate: string): PhaseGuide | null {
  const st = cycleStatus(data, parseLocalDate(isoDate.slice(0, 10)))
  return st && !st.late ? guideFor(st.phase) : null
}

export const phaseLabel = (g: PhaseGuide) => `${g.emoji} ${tr('Fase')} ${tr(g.name).toLowerCase()}`
