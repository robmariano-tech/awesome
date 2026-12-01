import { Bell, Droplets, Dumbbell, HeartPulse, Loader2, Minus, Plus, Salad, Send, Sparkles, Square, Sun } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ErrorBox, PageHeader, Section, Spinner } from '../../components/ui'
import { SupportForm } from '../../components/SupportForm'
import { aiAsk, aiTips, isAiAvailable, ruleTips, type ChatTurn, type Tip } from '../../lib/aiCoach'
import { canUseCycle, setWater } from '../../lib/api'
import { useAthleteData } from '../../lib/AthleteDataContext'
import { locale, tr } from '../../lib/i18n'
import { toISODate } from '../../lib/progression'
import { waterGoalMl, waterStatus } from '../../lib/water'

const KIND_ICON: Record<Tip['kind'], ReactNode> = {
  training: <Dumbbell className="h-4 w-4" />, recovery: <HeartPulse className="h-4 w-4" />, nutrition: <Salad className="h-4 w-4" />,
  hydration: <Droplets className="h-4 w-4" />, motivation: <Sun className="h-4 w-4" />,
}

const fmtL = (ml: number) => (ml / 1000).toLocaleString(locale(), { maximumFractionDigits: 2 })

/** Today's water: goal from weight + goal + training day, quick add buttons and an in-app reminder. */
export function HydrationCard({ compact = false }: { compact?: boolean }) {
  const { data, setData, readOnly } = useAthleteData()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60_000); return () => clearInterval(t) }, [])
  if (!data) return null
  const today = toISODate(now)
  const weight = [...data.measurements].reverse().find((m) => m.weight_kg != null)?.weight_kg ?? null
  const trainingDay = data.days.some((d) => d.weekday === now.getDay())
  const goal = waterGoalMl(weight, trainingDay, data.athlete.goal_type)
  const ml = data.water.find((w) => w.day === today)?.ml ?? 0
  const pct = Math.min(1, ml / goal)
  const { status, missingNow } = waterStatus(ml, goal, now)

  async function add(delta: number) {
    setBusy(true); setErr(null)
    try {
      const row = await setWater(data!.athleteId, today, Math.max(0, ml + delta))
      setData((d) => ({ ...d, water: [...d.water.filter((w) => w.day !== today), row] }))
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }

  return (
    <div className="card p-4" aria-label={tr('Hidratação')}>
      <div className="flex items-center gap-4">
        <div className="relative h-20 w-14 shrink-0 overflow-hidden rounded-2xl border-2 border-sky-300/40 bg-ink-950" aria-hidden>
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-sky-500 to-sky-300/80 transition-all duration-700" style={{ height: `${pct * 100}%` }} />
          <Droplets className="absolute top-1/2 left-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 text-white/90" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] tracking-wider text-mist-400 uppercase">{tr('Água hoje')}</p>
          <p className="h-display text-2xl font-semibold">{fmtL(ml)} <span className="text-base text-mist-400">/ {fmtL(goal)} L</span></p>
          <p className="text-xs text-mist-400">
            {weight ? tr('Meta: 35 ml × {kg} kg', { kg: weight.toLocaleString(locale()) }) : tr('Meta padrão — registre seu peso para personalizar')}
            {trainingDay ? ' · ' + tr('+500 ml dia de treino') : ''}
          </p>
        </div>
      </div>
      {status === 'behind' && (
        <p className="mt-3 flex items-center gap-2 rounded-xl bg-sky-500/15 px-3 py-2 text-sm text-sky-200" role="status">
          <Bell className="h-4 w-4 shrink-0" /> {tr('Lembrete: beba cerca de {ml} ml agora para ficar em dia.', { ml: missingNow })}
        </p>
      )}
      {status === 'done' && <p className="mt-3 rounded-xl bg-ok/10 px-3 py-2 text-sm text-ok">{tr('Meta de água batida hoje! 💧')}</p>}
      {!readOnly && (
        <div className="mt-3 grid grid-cols-4 gap-2">
          <button className="btn btn-ghost min-h-11 px-0 text-sm" disabled={busy || ml === 0} onClick={() => add(-250)} aria-label={tr('Remover 250 ml')}><Minus className="h-4 w-4" /></button>
          <button className="btn btn-ghost min-h-11 px-0 text-sm" disabled={busy} onClick={() => add(250)}><Plus className="h-4 w-4" />250</button>
          <button className="btn btn-ghost min-h-11 px-0 text-sm" disabled={busy} onClick={() => add(500)}><Plus className="h-4 w-4" />500</button>
          <button className="btn btn-primary min-h-11 px-0 text-sm" disabled={busy} onClick={() => add(750)}><Plus className="h-4 w-4" />750</button>
        </div>
      )}
      {err && <p className="mt-2 text-sm text-red-200">{err}</p>}
      {!compact && <WaterWeek goal={goal} />}
    </div>
  )
}

function WaterWeek({ goal }: { goal: number }) {
  const { data } = useAthleteData()
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - (6 - i)); return d })
  return (
    <div className="mt-4 flex items-end justify-between gap-1.5" aria-label={tr('Últimos 7 dias')}>
      {days.map((d) => {
        const iso = toISODate(d)
        const ml = data!.water.find((w) => w.day === iso)?.ml ?? 0
        const h = Math.max(4, Math.min(1, ml / goal) * 56)
        return (
          <div key={iso} className="flex flex-1 flex-col items-center gap-1">
            <div className={`w-full rounded-md ${ml >= goal ? 'bg-ok' : 'bg-sky-400/70'}`} style={{ height: h }} title={`${fmtL(ml)} L`} />
            <span className="text-[10px] text-mist-400">{d.toLocaleDateString(locale(), { weekday: 'narrow' })}</span>
          </div>
        )
      })}
    </div>
  )
}

export function AiCoachPage() {
  const { data, loading, error, reload, week } = useAthleteData()
  const [ai, setAi] = useState<boolean | null>(null)
  const [aiList, setAiList] = useState<Tip[] | null>(null)
  const [tipBusy, setTipBusy] = useState(false)
  const [tipErr, setTipErr] = useState<string | null>(null)
  useEffect(() => { void isAiAvailable().then(setAi) }, [])
  if (loading) return <Spinner />
  if (error || !data) return <ErrorBox message={error ?? tr('Sem dados')} onRetry={reload} />
  const tips = aiList ?? ruleTips(data, week)

  async function genTips() {
    setTipBusy(true); setTipErr(null)
    try { setAiList(await aiTips(data!, week)) } catch (e) { setTipErr(errorText((e as { code?: string }).code)); if ((e as { code?: string }).code === 'not_granted') setAi(false) } finally { setTipBusy(false) }
  }

  return (
    <div className="animate-in">
      <PageHeader title={tr('Coach IA')} subtitle={tr('Dicas personalizadas, hidratação e respostas para suas dúvidas')} />

      <Section title={tr('Suporte')}>
        <SupportForm />
      </Section>

      <Section title={tr('Hidratação')}>
        <HydrationCard />
      </Section>

      {canUseCycle && (
        <Section title={tr('Ciclo menstrual')}>
          <Link to="/ciclo" className="card flex items-center gap-3 p-4 text-sm"><span className="text-xl" aria-hidden>🌙</span><span className="flex-1">{tr('Veja como cada fase do ciclo influencia força, energia e recuperação — e como adaptar seu treino (opcional).')}</span></Link>
        </Section>
      )}

      <Section title={aiList ? tr('Dicas da IA para você') : tr('Dicas para esta semana')} action={ai ? (
        <button onClick={genTips} disabled={tipBusy} className="btn btn-ghost min-h-9 px-3 text-xs">
          {tipBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4 text-pink-brand" />} {aiList ? tr('Gerar novas') : tr('Personalizar com IA')}
        </button>
      ) : undefined}>
        {tipErr && <p className="mb-2 text-sm text-warn">{tipErr}</p>}
        <div className="space-y-2">
          {tips.map((t, i) => (
            <div key={i} className="card flex gap-3 p-4">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-deep/70 text-violet-brand">{KIND_ICON[t.kind] ?? KIND_ICON.training}</span>
              <div className="min-w-0">
                <p className="font-semibold">{t.title}</p>
                <p className="mt-0.5 text-sm text-mist-300">{t.text}</p>
              </div>
            </div>
          ))}
        </div>
        {!ai && ai !== null && <p className="mt-2 text-xs text-mist-400">{tr('Dicas geradas a partir dos seus treinos e medidas. A IA conversacional funciona na versão do app aberta pelo Claude.')}</p>}
      </Section>

      {ai && <AskAi />}

      <p className="mt-6 text-center text-[11px] text-mist-400">{tr('As dicas não substituem orientação médica ou do seu treinador. Em caso de dor, pare e procure um profissional.')}</p>
      <p className="mt-1 text-center text-[11px]"><Link to="/mensagens" className="text-pink-brand">{tr('Falar com o treinador')}</Link></p>
    </div>
  )
}

function errorText(code?: string): string {
  if (code === 'rate_limited') return tr('Muitas perguntas seguidas. Tente de novo em alguns minutos.')
  if (code === 'not_granted' || code === 'sampling_disabled') return tr('A IA não foi autorizada nesta conta. As dicas abaixo continuam disponíveis.')
  if (code === 'refused') return tr('A IA não pode responder essa pergunta. Tente reformular.')
  if (code === 'cancelled') return ''
  return tr('Não foi possível falar com a IA agora. Tente novamente.')
}

function AskAi() {
  const { data, week } = useAthleteData()
  const [turns, setTurns] = useState<ChatTurn[]>([])
  const [q, setQ] = useState('')
  const [streaming, setStreaming] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const ctl = useRef<AbortController | null>(null)
  const suggestions = [tr('Como melhorar meu hip thrust?'), tr('O que comer antes do treino?'), tr('Que exercício posso fazer em casa para glúteos?')]

  async function ask(question: string, e?: FormEvent) {
    e?.preventDefault()
    const text = question.trim()
    if (!text || streaming !== null) return
    const next: ChatTurn[] = [...turns, { role: 'user', content: text }]
    setTurns(next); setQ(''); setErr(null); setStreaming('')
    ctl.current = new AbortController()
    try {
      const answer = await aiAsk(data!, week, next, setStreaming, ctl.current.signal)
      setTurns([...next, { role: 'assistant', content: answer }])
    } catch (e2) {
      const ex = e2 as { code?: string; text?: string }
      if (ex.text) setTurns([...next, { role: 'assistant', content: ex.text + ' …' }])
      setErr(errorText(ex.code) || null)
    } finally { setStreaming(null) }
  }

  return (
    <Section title={tr('Pergunte à IA')}>
      <div className="card space-y-2 p-3">
        {turns.length === 0 && streaming === null && (
          <div className="flex flex-wrap gap-2">
            {suggestions.map((s) => <button key={s} onClick={() => void ask(s)} className="chip !py-1.5 text-left !text-mist-100">{s}</button>)}
          </div>
        )}
        {turns.map((t, i) => (
          <div key={i} className={`flex ${t.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <p className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm whitespace-pre-line ${t.role === 'user' ? 'bg-violet-brand text-white' : 'bg-ink-700 text-mist-100'}`}>{t.content}</p>
          </div>
        ))}
        {streaming !== null && (
          <div className="flex justify-start"><p className="max-w-[85%] rounded-2xl bg-ink-700 px-3.5 py-2 text-sm whitespace-pre-line text-mist-100">{streaming || tr('Pensando…')}</p></div>
        )}
        {err && <p className="text-sm text-warn">{err}</p>}
      </div>
      <form onSubmit={(e) => void ask(q, e)} className="mt-2 flex gap-2">
        <input className="input flex-1" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('Pergunte sobre treino, técnica, alimentação…')} aria-label={tr('Pergunta para a IA')} maxLength={1000} />
        {streaming !== null
          ? <button type="button" className="btn btn-ghost px-4" onClick={() => ctl.current?.abort()} aria-label={tr('Parar')}><Square className="h-4 w-4" /></button>
          : <button className="btn btn-primary px-4" disabled={!q.trim()} aria-label={tr('Enviar')}><Send className="h-5 w-5" /></button>}
      </form>
    </Section>
  )
}
