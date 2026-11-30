import { AlertTriangle, ArrowLeft, ArrowRight, Check, ClipboardList } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Logo } from '../../components/ui'
import { getIntake, saveIntake, sendMessage } from '../../lib/api'
import { tr } from '../../lib/i18n'
import {
  ACTIVITY_LABEL, EMPTY_INTAKE, EQUIPMENT, EXPERIENCE_LABEL, HEALTH_QUESTIONS, INJURY_AREAS, PLACE_LABEL, STEPS,
  intakeMessage, needsMedicalClearance, stepErrors, type Activity, type Experience, type IntakeAnswers, type Place, type YesNo,
} from '../../lib/intake'
import { GOALS } from '../Profile'

/** Initial questionnaire (anamnesis) — 4 short steps. `onDone` is called after saving. */
export function IntakePage({ athleteId, onDone, onLater }: { athleteId: string; onDone: () => void; onLater?: () => void }) {
  const [a, setA] = useState<IntakeAnswers>(EMPTY_INTAKE)
  const [loaded, setLoaded] = useState(false)
  const [editing, setEditing] = useState(false)
  const [step, setStep] = useState(0)
  const [errs, setErrs] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const top = useRef<HTMLDivElement>(null)

  useEffect(() => {
    getIntake(athleteId).then((r) => { if (r) { setA({ ...EMPTY_INTAKE, ...r.answers }); setEditing(true) } }).catch(() => undefined).finally(() => setLoaded(true))
  }, [athleteId])

  const set = <K extends keyof IntakeAnswers>(k: K, v: IntakeAnswers[K]) => setA((x) => ({ ...x, [k]: v }))
  const go = (n: number) => { setStep(n); setErrs([]); top.current?.scrollIntoView({ behavior: 'smooth' }) }
  const cur = STEPS[step]

  async function next() {
    const e = stepErrors(cur.id, a)
    if (e.length) { setErrs(e); return }
    if (step < STEPS.length - 1) { go(step + 1); return }
    setBusy(true); setErrs([])
    try {
      await saveIntake(a)
      if (!editing) await sendMessage(athleteId, 'athlete', intakeMessage(a)).catch(() => undefined)
      onDone()
    } catch (x) { setErrs([(x as Error).message]); setBusy(false) }
  }

  if (!loaded) return null
  return (
    <div className="mx-auto max-w-xl px-4 pt-6 pb-16" ref={top}>
      <div className="mb-5 flex items-center justify-between"><Logo size="sm" />{onLater && !editing && <button className="text-sm text-mist-400 underline" onClick={onLater}>{tr('Responder depois')}</button>}</div>
      <div className="flex items-center gap-2"><ClipboardList className="h-6 w-6 text-pink-brand" /><h1 className="h-display text-2xl font-semibold">{tr('Questionário inicial')}</h1></div>
      <p className="mt-1 text-sm text-mist-300">{tr('Leva uns 2 minutos. Com estas respostas seu treinador monta um treino seguro e do seu jeito. Só seu treinador vê.')}</p>

      <div className="mt-4 grid grid-cols-4 gap-1.5" aria-label={tr('Progresso')}>
        {STEPS.map((s, i) => (
          <button key={s.id} type="button" onClick={() => i < step && go(i)} className="text-left">
            <div className={`h-1.5 rounded-full ${i <= step ? 'bg-gradient-to-r from-violet-brand to-pink-brand' : 'bg-ink-700'}`} />
            <p className={`mt-1 text-[11px] ${i === step ? 'font-semibold text-white' : 'text-mist-400'}`}>{i + 1}. {tr(s.title)}</p>
          </button>
        ))}
      </div>

      <div className="card mt-5 space-y-5 p-4" data-testid={`intake-step-${cur.id}`}>
        {cur.id === 'about' && (
          <>
            <div className="grid grid-cols-3 gap-3">
              <Num label={tr('Idade')} value={a.age} onChange={(v) => set('age', v)} id="i-age" />
              <Num label={tr('Altura (cm)')} value={a.height_cm} onChange={(v) => set('height_cm', v)} id="i-height" />
              <Num label={tr('Peso (kg)')} value={a.weight_kg} onChange={(v) => set('weight_kg', v)} id="i-weight" decimal />
            </div>
            <Q label={tr('Como é sua rotina no dia a dia?')}>
              <Choice<Activity> value={a.activity} onChange={(v) => set('activity', v)} options={Object.entries(ACTIVITY_LABEL) as [Activity, string][]} cols={1} />
            </Q>
            <div className="grid grid-cols-2 gap-3">
              <Num label={tr('Horas de sono por noite')} value={a.sleep_hours} onChange={(v) => set('sleep_hours', v)} id="i-sleep" decimal />
              <Q label={tr('Nível de estresse (1 a 5)')}>
                <Choice<number> value={a.stress} onChange={(v) => set('stress', v)} options={[1, 2, 3, 4, 5].map((n) => [n, String(n)])} cols={5} />
              </Q>
            </div>
          </>
        )}

        {cur.id === 'health' && (
          <>
            {HEALTH_QUESTIONS.map((q) => (
              <div key={q.key}>
                <YesNoRow label={tr(q.q)} value={a[q.key]} onChange={(v) => set(q.key, v)} name={q.key} />
                {a[q.key] === 'yes' && q.detail && (
                  <input className="input mt-2" placeholder={tr(q.detailHint!)} value={a[q.detail]} maxLength={300} onChange={(e) => set(q.detail!, e.target.value)} aria-label={tr(q.detailHint!)} />
                )}
                {a[q.key] === 'yes' && q.key === 'injuries' && (
                  <div className="mt-2 space-y-2">
                    <Chips values={a.injury_areas} onChange={(v) => set('injury_areas', v)} options={INJURY_AREAS} />
                    <input className="input" placeholder={tr('Conte rapidamente: o que foi, quando, se ainda dói…')} value={a.injury_detail} maxLength={500} onChange={(e) => set('injury_detail', e.target.value)} aria-label={tr('Detalhes da lesão')} />
                  </div>
                )}
              </div>
            ))}
            {needsMedicalClearance(a) && (
              <p className="flex gap-2 rounded-xl border border-warn/40 bg-warn/10 px-3 py-2 text-sm"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn" />{tr('Por segurança, recomendamos uma liberação médica antes de treinos intensos. Seu treinador vai ajustar o início do programa.')}</p>
            )}
          </>
        )}

        {cur.id === 'training' && (
          <>
            <Q label={tr('Experiência com musculação / treino de força')}>
              <Choice<Experience> value={a.experience} onChange={(v) => set('experience', v)} options={Object.entries(EXPERIENCE_LABEL) as [Experience, string][]} cols={2} />
            </Q>
            <Q label={tr('Quantos dias por semana você pode treinar?')}>
              <Choice<number> value={a.days_per_week} onChange={(v) => set('days_per_week', v)} options={[2, 3, 4, 5, 6].map((n) => [n, String(n)])} cols={5} />
            </Q>
            <Q label={tr('Quanto tempo por treino?')}>
              <Choice<number> value={a.session_minutes} onChange={(v) => set('session_minutes', v)} options={[[30, '30 min'], [45, '45 min'], [60, '60 min'], [75, '75+ min']]} cols={4} />
            </Q>
            <Q label={tr('Onde você vai treinar?')}>
              <Choice<Place> value={a.place} onChange={(v) => set('place', v)} options={Object.entries(PLACE_LABEL) as [Place, string][]} cols={4} />
            </Q>
            {a.place && a.place !== 'gym' && (
              <Q label={tr('Equipamentos que você tem')}>
                <Chips values={a.equipment} onChange={(v) => set('equipment', v)} options={EQUIPMENT} />
              </Q>
            )}
            <Txt label={tr('Exercícios que você gosta')} value={a.likes} onChange={(v) => set('likes', v)} id="i-likes" />
            <Txt label={tr('Exercícios que você não gosta ou não consegue fazer')} value={a.dislikes} onChange={(v) => set('dislikes', v)} id="i-dislikes" />
            <Txt label={tr('Outras atividades (corrida, esportes, lutas…)')} value={a.other_sports} onChange={(v) => set('other_sports', v)} id="i-sports" />
          </>
        )}

        {cur.id === 'goals' && (
          <>
            <Q label={tr('Objetivo principal')}>
              <Choice<NonNullable<IntakeAnswers['goal_type']>> value={a.goal_type} onChange={(v) => set('goal_type', v)} options={GOALS} cols={2} />
            </Q>
            <Txt label={tr('O que você quer alcançar em 1 mês?')} placeholder={tr('Ex.: treinar 3× por semana sem faltar, aprender a técnica do agachamento')} value={a.goal_1m} onChange={(v) => set('goal_1m', v)} id="i-g1" area />
            <Txt label={tr('E em 3 meses?')} placeholder={tr('Ex.: perder 4 kg, fazer 10 flexões, entrar na calça 38')} value={a.goal_3m} onChange={(v) => set('goal_3m', v)} id="i-g3" area />
            <Q label={tr('Motivação hoje (1 a 10)')}>
              <Choice<number> value={a.motivation} onChange={(v) => set('motivation', v)} options={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => [n, String(n)])} cols={10} />
            </Q>
            <div className="grid grid-cols-2 gap-3">
              <Num label={tr('Refeições por dia')} value={a.meals_per_day} onChange={(v) => set('meals_per_day', v)} id="i-meals" />
              <Num label={tr('Água por dia (litros)')} value={a.water_liters} onChange={(v) => set('water_liters', v)} id="i-water" decimal />
            </div>
            <Txt label={tr('Alimentação: restrições, alergias, dieta (opcional)')} value={a.diet_notes} onChange={(v) => set('diet_notes', v)} id="i-diet" />
            <Txt label={tr('Algo mais que seu treinador deve saber? (opcional)')} value={a.notes} onChange={(v) => set('notes', v)} id="i-notes" area />
          </>
        )}
      </div>

      {errs.length > 0 && <ul className="mt-3 space-y-1 rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-200" role="alert">{errs.map((e) => <li key={e}>• {e}</li>)}</ul>}

      <div className="mt-4 flex gap-2">
        {step > 0 && <button className="btn btn-ghost px-4" onClick={() => go(step - 1)}><ArrowLeft className="h-4 w-4" /> {tr('Voltar')}</button>}
        <button className="btn btn-primary flex-1" onClick={() => void next()} disabled={busy}>
          {step < STEPS.length - 1 ? <>{tr('Continuar')} <ArrowRight className="h-4 w-4" /></> : busy ? tr('Salvando…') : <><Check className="h-4 w-4" /> {editing ? tr('Salvar respostas') : tr('Concluir')}</>}
        </button>
      </div>
    </div>
  )
}

function Q({ label, children }: { label: string; children: ReactNode }) {
  return <div><p className="label">{label}</p>{children}</div>
}

function Choice<T extends string | number>({ value, onChange, options, cols }: { value: T | null; onChange: (v: T) => void; options: [T, string][]; cols: number }) {
  const grid = { 1: 'grid-cols-1', 2: 'grid-cols-2', 4: 'grid-cols-4', 5: 'grid-cols-5', 10: 'grid-cols-5 sm:grid-cols-10' }[cols] ?? 'grid-cols-2'
  return (
    <div role="radiogroup" className={`grid gap-2 ${grid}`}>
      {options.map(([v, l]) => (
        <button type="button" key={String(v)} role="radio" aria-checked={value === v} onClick={() => onChange(v)}
          className={`min-h-11 rounded-xl border px-2 text-sm font-medium ${value === v ? 'border-pink-brand bg-pink-brand/15 text-white' : 'border-ink-600 bg-ink-800 text-mist-300'}`}>{tr(l)}</button>
      ))}
    </div>
  )
}

function Chips({ values, onChange, options }: { values: string[]; onChange: (v: string[]) => void; options: [string, string][] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map(([k, l]) => {
        const on = values.includes(k)
        return <button type="button" key={k} aria-pressed={on} onClick={() => onChange(on ? values.filter((x) => x !== k) : [...values, k])}
          className={`rounded-full border px-3 py-1.5 text-sm ${on ? 'border-pink-brand bg-pink-brand/15 text-white' : 'border-ink-600 text-mist-300'}`}>{tr(l)}</button>
      })}
    </div>
  )
}

function YesNoRow({ label, value, onChange, name }: { label: string; value: YesNo; onChange: (v: YesNo) => void; name: string }) {
  return (
    <div className="flex items-start gap-3" data-testid={`q-${name}`}>
      <p className="flex-1 text-sm leading-snug">{label}</p>
      <div role="radiogroup" aria-label={label} className="flex shrink-0 gap-1">
        {(['no', 'yes'] as const).map((v) => (
          <button type="button" key={v} role="radio" aria-checked={value === v} onClick={() => onChange(v)}
            className={`min-h-10 w-14 rounded-xl border text-sm font-medium ${value === v ? (v === 'yes' ? 'border-warn bg-warn/15 text-white' : 'border-ok bg-ok/15 text-white') : 'border-ink-600 bg-ink-800 text-mist-300'}`}>{v === 'yes' ? tr('Sim') : tr('Não')}</button>
        ))}
      </div>
    </div>
  )
}

function Num({ label, value, onChange, id, decimal }: { label: string; value: number | null; onChange: (v: number | null) => void; id: string; decimal?: boolean }) {
  const [txt, setTxt] = useState(value == null ? '' : String(value).replace('.', ','))
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <input id={id} inputMode={decimal ? 'decimal' : 'numeric'} className="input" value={txt}
        onChange={(e) => {
          const t = e.target.value.replace(decimal ? /[^\d.,]/g : /\D/g, '')
          setTxt(t)
          const n = Number(t.replace(',', '.'))
          onChange(t === '' || !Number.isFinite(n) ? null : n)
        }} />
    </div>
  )
}

function Txt({ label, value, onChange, id, placeholder, area }: { label: string; value: string; onChange: (v: string) => void; id: string; placeholder?: string; area?: boolean }) {
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      {area
        ? <textarea id={id} className="input min-h-20 py-2" value={value} maxLength={500} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
        : <input id={id} className="input" value={value} maxLength={300} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />}
    </div>
  )
}
