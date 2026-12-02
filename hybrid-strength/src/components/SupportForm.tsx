import { AlertTriangle, ArrowRightLeft, CheckCircle2, LifeBuoy, MessageCircle } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { athleteSwapExercise, sendMessage } from '../lib/api'
import { useAthleteData } from '../lib/AthleteDataContext'
import { AREA_LABEL, ISSUE_LABEL, reportMessage, safetyAdvice, suggestAlternatives, type Area, type Issue, type Suggestion } from '../lib/alternatives'
import { exName } from '../lib/exerciseText'
import { tr } from '../lib/i18n'
import type { Exercise } from '../lib/types'
import { ExerciseImage } from './ExerciseImage'

const AREAS: Area[] = ['knee', 'lower_back', 'shoulder', 'hip', 'wrist_elbow', 'ankle', 'neck', 'other']
const ISSUES: Issue[] = ['pain', 'discomfort', 'dislike']

/**
 * "Something bothered me": the client reports pain, discomfort or dislike for an
 * exercise of the plan → safety advice, Coach IA replacement suggestions (one tap to
 * swap) and a message in the coach's chat.
 */
export function SupportForm() {
  const { data, setData } = useAthleteData()
  const d = data!
  const [params] = useSearchParams()
  const ref = useRef<HTMLDivElement>(null)
  const days = useMemo(() => [...d.days].sort((a, b) => a.position - b.position), [d.days])
  const exById = useMemo(() => new Map(d.exercises.map((e) => [e.id, e])), [d.exercises])
  const preset = params.get('relatar')
  const [peId, setPeId] = useState<string>(preset && d.programExercises.some((p) => p.id === preset) ? preset : '')
  const [issue, setIssue] = useState<Issue>('pain')
  const [area, setArea] = useState<Area | ''>('')
  const [intensity, setIntensity] = useState(5)
  const [note, setNote] = useState('')
  const [notify, setNotify] = useState(true)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [result, setResult] = useState<{ peId: string; ex: Exercise; advice: string | null; sugg: Suggestion[]; sent: boolean } | null>(null)
  const [swapped, setSwapped] = useState<Exercise | null>(null)

  useEffect(() => { if (preset) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }, [preset])

  const pe = d.programExercises.find((p) => p.id === peId)
  const day = pe ? d.days.find((x) => x.id === pe.day_id) : undefined
  const inProgress = !!pe && d.sessions.some((s) => s.status === 'in_progress' && s.program_day_id === pe.day_id)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!pe) { setErr(tr('Escolha o exercício.')); return }
    if (issue !== 'dislike' && !area) { setErr(tr('Diga onde você sentiu.')); return }
    const ex = exById.get(pe.exercise_id)!
    setBusy(true); setErr(null); setSwapped(null)
    const sameDay = new Set(d.programExercises.filter((p) => p.day_id === pe.day_id).map((p) => p.exercise_id))
    const sugg = suggestAlternatives(ex, d.exercises.filter((e) => !e.hidden), { issue, area: issue === 'dislike' ? null : (area as Area), exclude: sameDay })
    let sent = false
    try {
      if (notify) {
        await sendMessage(d.athleteId, 'athlete', reportMessage({ exercise: ex, dayName: day ? tr(day.name) : undefined, issue, area: area || null, intensity: issue === 'dislike' ? null : intensity, note }))
        sent = true
      }
      setResult({ peId: pe.id, ex, advice: safetyAdvice(issue, issue === 'dislike' ? null : intensity), sugg, sent })
    } catch (x) { setErr((x as Error).message) } finally { setBusy(false) }
  }

  async function swap(to: Exercise) {
    if (!result) return
    setBusy(true); setErr(null)
    try {
      const row = await athleteSwapExercise(result.peId, to.id)
      setData((x) => ({ ...x, programExercises: x.programExercises.map((p) => (p.id === row.id ? row : p)) }))
      if (result.sent) await sendMessage(d.athleteId, 'athlete', `🔁 ${tr('Troquei')} ${result.ex.name_pt} ${tr('por')} ${to.name_pt} ${tr('(sugestão do Coach IA) — confira no meu programa.')}`)
      setSwapped(to)
    } catch (x) { setErr((x as Error).message) } finally { setBusy(false) }
  }

  return (
    <div ref={ref} id="relatar" className="card p-4">
      <div className="flex items-center gap-2"><LifeBuoy className="h-5 w-5 text-pink-brand" /><p className="font-semibold">{tr('Algum exercício incomodou?')}</p></div>
      <p className="mt-1 text-sm text-mist-400">{tr('Conte o que aconteceu: o Coach IA sugere outro exercício para os mesmos músculos e seu treinador recebe o aviso no chat.')}</p>

      <form onSubmit={submit} className="mt-3 space-y-3">
        <div>
          <label className="label" htmlFor="sup-ex">{tr('Exercício')}</label>
          <select id="sup-ex" className="input" value={peId} onChange={(e) => { setPeId(e.target.value); setResult(null); setSwapped(null) }}>
            <option value="">{tr('Escolha…')}</option>
            {days.map((dd) => (
              <optgroup key={dd.id} label={tr(dd.name)}>
                {d.programExercises.filter((p) => p.day_id === dd.id).sort((a, b) => a.position - b.position).map((p) => {
                  const ex = exById.get(p.exercise_id)
                  return ex ? <option key={p.id} value={p.id}>{exName(ex)}</option> : null
                })}
              </optgroup>
            ))}
          </select>
        </div>
        <div role="radiogroup" aria-label={tr('O que aconteceu?')} className="grid grid-cols-3 gap-2">
          {ISSUES.map((i) => (
            <button type="button" key={i} role="radio" aria-checked={issue === i} onClick={() => setIssue(i)}
              className={`rounded-xl border px-2 py-2 text-sm font-medium ${issue === i ? 'border-pink-brand bg-pink-brand/15 text-white' : 'border-ink-700 text-mist-300'}`}>{tr(ISSUE_LABEL[i])}</button>
          ))}
        </div>
        {issue !== 'dislike' && (
          <>
            <div>
              <label className="label" htmlFor="sup-area">{tr('Onde?')}</label>
              <select id="sup-area" className="input" value={area} onChange={(e) => setArea(e.target.value as Area)}>
                <option value="">{tr('Escolha…')}</option>
                {AREAS.map((a) => <option key={a} value={a}>{tr(AREA_LABEL[a])}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="sup-int">{tr('Intensidade')}: <b className="text-white">{intensity}/10</b></label>
              <input id="sup-int" type="range" min={1} max={10} value={intensity} onChange={(e) => setIntensity(Number(e.target.value))} className="w-full accent-pink-500" />
            </div>
          </>
        )}
        <div>
          <label className="label" htmlFor="sup-note">{tr('Detalhes (opcional)')}</label>
          <textarea id="sup-note" className="input min-h-20 py-2" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder={tr('Ex.: dói ao descer, só do lado direito, desde a semana passada…')} />
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className="h-4 w-4 accent-pink-500" /> {tr('Avisar meu treinador no chat')}</label>
        {err && <p className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-200" role="alert">{err}</p>}
        <button className="btn btn-primary w-full" disabled={busy}>{busy ? tr('Aguarde…') : tr('Ver sugestões')}</button>
      </form>

      {result && (
        <div className="mt-4 space-y-3" data-testid="support-result">
          {result.sent && <p className="flex items-center gap-2 text-sm text-ok"><MessageCircle className="h-4 w-4" />{tr('Seu treinador recebeu o aviso no chat.')} <Link to="/mensagens" className="underline">{tr('Abrir chat')}</Link></p>}
          {result.advice && <p className="flex gap-2 rounded-xl border border-warn/40 bg-warn/10 px-3 py-2 text-sm text-mist-100"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn" />{result.advice}</p>}
          {swapped ? (
            <p className="flex items-center gap-2 rounded-xl bg-ok/10 px-3 py-2 text-sm text-ok"><CheckCircle2 className="h-4 w-4" />{tr('Pronto! {a} foi trocado por {b} no seu programa.', { a: exName(result.ex), b: exName(swapped) })}</p>
          ) : (
            <>
              <p className="text-sm font-semibold">{result.sugg.length ? tr('Sugestões do Coach IA') : tr('Não encontrei uma alternativa segura na biblioteca — fale com seu treinador antes de continuar este exercício.')}</p>
              {inProgress && result.sugg.length > 0 && <p className="text-xs text-warn">{tr('Termine ou descarte o treino em andamento deste dia para trocar o exercício.')}</p>}
              {result.sugg.map((s) => (
                <div key={s.exercise.id} className="flex items-center gap-3 rounded-2xl border border-ink-700 p-3" data-testid="suggestion">
                  <Link to={`/exercicios/${s.exercise.slug}`}><ExerciseImage exercise={s.exercise} compact /></Link>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold leading-tight">{exName(s.exercise)}</p>
                    <ul className="mt-1 text-xs text-mist-400">{s.reasons.map((r) => <li key={r}>• {r}</li>)}</ul>
                  </div>
                  <button className="btn btn-ghost min-h-9 shrink-0 px-3 text-xs" disabled={busy || inProgress} onClick={() => void swap(s.exercise)}>
                    <ArrowRightLeft className="h-4 w-4" /> {tr('Trocar')}
                  </button>
                </div>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  )
}
