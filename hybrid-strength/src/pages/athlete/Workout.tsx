import {
  Check, ChevronDown, Clock, CloudOff, CloudUpload, Info, Loader2, MessageSquare, Timer, TrendingUp, Trash2,
} from 'lucide-react'
import { exName } from '../../lib/exerciseText'
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { BlockHeader } from '../../components/BlockHeader'
import { blockOf, hasBlocks } from '../../lib/blocks'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { ExerciseImage } from '../../components/ExerciseImage'
import { useRestTimer } from '../../components/RestTimer'
import { ErrorBox, PageHeader, Spinner } from '../../components/ui'
import { acceptLoad, deleteSession, updateSession } from '../../lib/api'
import { useAthleteData } from '../../lib/AthleteDataContext'
import {
  avgWeight, feedbackFor, fmtKg, formatRest, previousPerformance, recommend, repsLabel, rirLabel,
  timeUnit,
} from '../../lib/progression'
import { confirmDialog } from '../../components/ConfirmDialog'
import { INTENSITY, type Intensity } from '../../lib/intensity'
import { dropSession, enqueue, fbKey, flush, hasPending, pendingForSession, setKey, subscribeSync, type SyncState } from '../../lib/syncQueue'
import type { Exercise, ProgramExercise, SetRecord } from '../../lib/types'
import { locale, tr } from '../../lib/i18n'

interface Cell { weight: string; reps: string; completed: boolean }
interface Fb { rir: number | null; technique_ok: boolean }

const parseNum = (s: string): number | null => {
  const v = s.replace(',', '.').trim()
  if (v === '') return null
  const n = Number(v)
  return Number.isFinite(n) && n >= 0 ? n : null
}
const showNum = (n: number | null | undefined) => (n == null ? '' : String(n).replace('.', ','))

export function WorkoutPage() {
  const { sessionId } = useParams()
  const { data, loading, error, reload, readOnly } = useAthleteData()
  if (readOnly) return <Navigate to="/" replace />
  if (loading) return <Spinner />
  if (error || !data) return <ErrorBox message={error ?? tr('Sem dados')} onRetry={reload} />
  const session = data.sessions.find((s) => s.id === sessionId)
  if (!session) return <ErrorBox message={tr('Sessão de treino não encontrada.')} />
  if (session.status === 'completed') return <Navigate to={`/historico/${session.id}`} replace />
  return <Tracker key={session.id} sessionId={session.id} />
}

function Tracker({ sessionId }: { sessionId: string }) {
  const { data, pesForDay, exerciseById, phase, reload, setData } = useAthleteData()
  const nav = useNavigate()
  const timer = useRestTimer()
  const session = data!.sessions.find((s) => s.id === sessionId)!
  const day = data!.days.find((d) => d.id === session.program_day_id)!
  const pes = pesForDay(day.id)
  const showBlocks = hasBlocks(pes.map((p) => blockOf(exerciseById(p.exercise_id))))

  // ---------- initial state: server rows + unsynced local writes + smart defaults ----------
  const initial = useMemo(() => {
    const cells: Record<string, Cell> = {}
    const fbs: Record<string, Fb> = {}
    const server = data!.sets.filter((s) => s.session_id === sessionId)
    const pending = pendingForSession(sessionId)
    for (const pe of pes) {
      const ex = exerciseById(pe.exercise_id)
      const prev = ex ? previousPerformance(ex.id, data!.sessions, data!.sets, sessionId) : null
      let lastThisSession: number | null = null
      for (let n = 1; n <= pe.sets; n++) {
        const k = `${pe.id}:${n}`
        const p = pending.find((w) => w.kind === 'set' && w.row.program_exercise_id === pe.id && (w.row as SetRecord).set_number === n)
        const r = (p?.row as SetRecord | undefined) ?? server.find((s) => s.program_exercise_id === pe.id && s.set_number === n)
        if (r) {
          cells[k] = { weight: showNum(r.weight_kg), reps: showNum(r.reps), completed: r.completed }
          if (r.weight_kg != null) lastThisSession = r.weight_kg
          continue
        }
        const prevSet = prev?.sets.find((s) => s.set_number === n) ?? prev?.sets[prev.sets.length - 1]
        const planned = pe.set_loads?.[n - 1] ?? null
        const w = ex?.tracking === 'weight' ? (planned ?? lastThisSession ?? pe.target_load_kg ?? prevSet?.weight_kg ?? null) : null
        cells[k] = { weight: showNum(w), reps: '', completed: false }
      }
      const pf = pending.find((w) => w.kind === 'fb' && w.row.program_exercise_id === pe.id)?.row as Fb | undefined
      const sf = data!.feedback.find((f) => f.session_id === sessionId && f.program_exercise_id === pe.id)
      fbs[pe.id] = pf ? { rir: pf.rir, technique_ok: pf.technique_ok } : sf ? { rir: sf.rir, technique_ok: sf.technique_ok } : { rir: null, technique_ok: true }
    }
    return { cells, fbs }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId])

  const [cells, setCells] = useState(initial.cells)
  const [fbs, setFbs] = useState(initial.fbs)
  // reopen the exercise that was half done; otherwise the first one not finished yet
  const [open, setOpen] = useState<string | null>(() => {
    const done = (pe: (typeof pes)[number]) => Array.from({ length: pe.sets }, (_, i) => !!initial.cells[`${pe.id}:${i + 1}`]?.completed)
    return pes.find((pe) => { const d = done(pe); return d.some(Boolean) && !d.every(Boolean) })?.id
      ?? pes.find((pe) => !done(pe).every(Boolean))?.id ?? pes[0]?.id ?? null
  })
  const [sync, setSync] = useState<SyncState>({ pending: 0, syncing: false, error: null, lastSyncedAt: null })
  const [notes, setNotes] = useState(session.athlete_notes)
  const [finishing, setFinishing] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [online, setOnline] = useState(navigator.onLine)

  useEffect(() => subscribeSync(setSync), [])
  useEffect(() => { void flush() }, [])
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false)
    window.addEventListener('online', on); window.addEventListener('offline', off)
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off) }
  }, [])

  function persistSet(pe: ProgramExercise, ex: Exercise, n: number, c: Cell) {
    enqueue({
      kind: 'set',
      key: setKey({ session_id: sessionId, program_exercise_id: pe.id, set_number: n }),
      row: {
        session_id: sessionId, athlete_id: data!.athleteId, program_exercise_id: pe.id, exercise_id: ex.id,
        set_number: n, weight_kg: ex.tracking === 'weight' ? parseNum(c.weight) : null, reps: parseNum(c.reps) != null ? Math.round(parseNum(c.reps)!) : null,
        completed: c.completed,
      },
    })
  }

  function persistFb(pe: ProgramExercise, f: Fb) {
    enqueue({
      kind: 'fb',
      key: fbKey({ session_id: sessionId, program_exercise_id: pe.id }),
      row: { session_id: sessionId, athlete_id: data!.athleteId, program_exercise_id: pe.id, rir: f.rir, technique_ok: f.technique_ok },
    })
  }

  const totalSets = pes.reduce((a, p) => a + p.sets, 0)
  const doneSets = Object.entries(cells).filter(([k, c]) => c.completed && pes.some((p) => k.startsWith(p.id + ':'))).length

  const [askIntensity, setAskIntensity] = useState(false)

  async function finish(intensity: Intensity | null) {
    setAskIntensity(false)
    setFinishing(true); setErr(null)
    try {
      await flush()
      if (hasPending()) throw new Error(tr('Não foi possível sincronizar todas as séries. Verifique a conexão e tente novamente — nada foi perdido.'))
      const s = await updateSession(sessionId, { status: 'completed', completed_at: new Date().toISOString(), athlete_notes: notes, ...(intensity ? { intensity } : {}) })
      timer.stop()
      setData((d) => ({ ...d, sessions: d.sessions.map((x) => (x.id === s.id ? s : x)) }))
      await reload()
      nav(`/?treino=${sessionId}`, { replace: true })
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
      setFinishing(false)
    }
  }

  async function discard() {
    if (!(await confirmDialog(tr('Descartar este treino? Todas as séries registradas nesta sessão serão apagadas.'), 'Descartar'))) return
    try {
      await deleteSession(sessionId)
      dropSession(sessionId)
      timer.stop()
      await reload()
      nav('/treinos', { replace: true })
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <div className="animate-in">
      <PageHeader
        back="/treinos"
        title={tr(day.name)}
        subtitle={tr('Semana {n} · {focus}', { n: session.week_number, focus: tr(day.focus) })}
        right={<SyncBadge sync={sync} online={online} />}
      />

      <div className="card-glow mb-4 p-4">
        <div className="flex items-center justify-between text-sm">
          <span className="text-mist-300">{tr('Meta da semana:')} <b className="text-pink-brand">{rirLabel(phase)}</b></span>
          <span className="font-semibold">{doneSets}/{totalSets} {tr('séries')}</span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-black/30">
          <div className="h-full rounded-full bg-gradient-to-r from-violet-brand to-pink-brand transition-all" style={{ width: `${totalSets ? (doneSets / totalSets) * 100 : 0}%` }} />
        </div>
      </div>

      <div className="space-y-3">
        {pes.map((pe, idx) => {
          const ex = exerciseById(pe.exercise_id)
          if (!ex) return null
          const block = blockOf(ex), header = showBlocks && (idx === 0 || blockOf(exerciseById(pes[idx - 1].exercise_id)) !== block)
          return (
            <Fragment key={pe.id}>
            {header && <BlockHeader block={block} />}
            <ExerciseTracker
              sessionId={sessionId}
              index={idx}
              pe={pe}
              ex={ex}
              open={open === pe.id}
              onToggle={() => setOpen(open === pe.id ? null : pe.id)}
              cells={cells}
              fb={fbs[pe.id]}
              onCell={(n, c, opts) => {
                const k = `${pe.id}:${n}`
                setCells((m) => {
                  const out = { ...m, [k]: c }
                  // carry a new weight forward to later, not-yet-done sets that were empty or had the old value
                  const old = m[k]?.weight
                  if (c.weight !== old) {
                    for (let j = n + 1; j <= pe.sets; j++) {
                      const kj = `${pe.id}:${j}`
                      if (!out[kj].completed && (out[kj].weight === '' || out[kj].weight === old)) out[kj] = { ...out[kj], weight: c.weight }
                    }
                  }
                  return out
                })
                persistSet(pe, ex, n, c)
                if (opts?.justCompleted) {
                  const isLastSetOfEx = n === pe.sets
                  const isLastEx = idx === pes.length - 1
                  if (!(isLastSetOfEx && isLastEx) && pe.rest_seconds > 0) timer.start(pe.rest_seconds, tr('Descanso · {name}', { name: exName(ex) }))
                }
              }}
              onFb={(f) => { setFbs((m) => ({ ...m, [pe.id]: f })); persistFb(pe, f) }}
              onNext={() => setOpen(pes[idx + 1]?.id ?? null)}
              onAcceptLoad={async (kg) => {
                await acceptLoad(pe.id, kg)
                setData((d) => ({ ...d, programExercises: d.programExercises.map((p) => (p.id === pe.id ? { ...p, target_load_kg: kg } : p)) }))
                setCells((m) => {
                  const out = { ...m }
                  for (let n = 1; n <= pe.sets; n++) {
                    const k = `${pe.id}:${n}`
                    if (!out[k].completed) { out[k] = { ...out[k], weight: showNum(kg) } }
                  }
                  return out
                })
              }}
            />
            </Fragment>
          )
        })}
      </div>

      <div className="card mt-5 p-4">
        <label className="label flex items-center gap-1.5" htmlFor="notes"><MessageSquare className="h-3.5 w-3.5" /> {tr('Como foi o treino? (opcional)')}</label>
        <textarea
          id="notes" className="input min-h-20 py-3" value={notes} onChange={(e) => setNotes(e.target.value)}
          onBlur={() => { if (notes !== session.athlete_notes) void updateSession(sessionId, { athlete_notes: notes }).catch(() => undefined) }}
          placeholder={tr('Energia, dores, sensações, observações para o treinador…')}
        />
      </div>

      {err && <div className="mt-4"><ErrorBox message={err} /></div>}

      <div className="mt-5 space-y-3">
        <button className="btn btn-primary w-full text-base" onClick={() => setAskIntensity(true)} disabled={finishing}>
          {finishing ? <Loader2 className="h-5 w-5 animate-spin" /> : <Check className="h-5 w-5" />}
          {tr('Salvar treino')} {doneSets < totalSets && `(${doneSets}/${totalSets})`}
        </button>
        <button className="btn btn-danger w-full" onClick={discard}><Trash2 className="h-4 w-4" /> {tr('Descartar treino')}</button>
      </div>

      {askIntensity && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="intensity-title">
          <div className="card w-full max-w-sm p-5 animate-in" data-testid="intensity-dialog">
            <p id="intensity-title" className="h-display text-center text-lg font-semibold">{tr('Qual foi a intensidade do treino hoje?')}</p>
            <div className="mt-4 grid gap-2">
              {INTENSITY.map((x) => (
                <button key={x.key} className="flex min-h-14 items-center gap-3 rounded-2xl border border-ink-600 bg-ink-800 px-4 text-left text-base font-semibold hover:border-pink-brand" onClick={() => void finish(x.key)}>
                  <span className="text-2xl" aria-hidden>{x.emoji}</span>{tr(x.label)}
                </button>
              ))}
            </div>
            <div className="mt-3 flex justify-between text-sm">
              <button className="text-mist-400 underline" onClick={() => setAskIntensity(false)}>{tr('Voltar ao treino')}</button>
              <button className="text-mist-400 underline" onClick={() => void finish(null)}>{tr('Pular')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function SyncBadge({ sync, online }: { sync: SyncState; online: boolean }) {
  if (!online || sync.error) {
    return <span className="chip !border-warn/40 !text-warn" title={sync.error ?? ''}><CloudOff className="h-3.5 w-3.5" /> {sync.pending ? tr('{n} p/ enviar', { n: sync.pending }) : tr('Offline')}</span>
  }
  if (sync.syncing || sync.pending) return <span className="chip"><CloudUpload className="h-3.5 w-3.5 animate-pulse" /> {tr('Salvando…')}</span>
  return <span className="chip !border-ok/30 !text-ok"><Check className="h-3.5 w-3.5" /> {tr('Salvo')}</span>
}

function ExerciseTracker(props: {
  sessionId: string; index: number; pe: ProgramExercise; ex: Exercise; open: boolean; onToggle: () => void
  cells: Record<string, Cell>; fb: Fb
  onCell: (n: number, c: Cell, opts?: { justCompleted?: boolean }) => void
  onFb: (f: Fb) => void; onNext: () => void; onAcceptLoad: (kg: number) => Promise<void>
}) {
  const { sessionId, index, pe, ex, open, onToggle, cells, fb, onCell, onFb, onNext, onAcceptLoad } = props
  const { data, phase } = useAthleteData()
  const timer = useRestTimer()
  const [rowErr, setRowErr] = useState<Record<number, string>>({})
  const [accepting, setAccepting] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const prev = previousPerformance(ex.id, data!.sessions, data!.sets, sessionId)
  const prevFb = prev ? feedbackFor(data!.feedback, prev.session.id, prev.sets[0].program_exercise_id) : undefined
  const rec = prev ? recommend(pe, ex, prev.sets, prevFb, phase) : null
  const showAccept = rec?.kind === 'increase' && rec.suggestedKg != null && (pe.target_load_kg == null || pe.target_load_kg < rec.suggestedKg)

  const rows = Array.from({ length: pe.sets }, (_, i) => i + 1)
  const doneCount = rows.filter((n) => cells[`${pe.id}:${n}`]?.completed).length
  const allDone = doneCount === pe.sets

  useEffect(() => {
    if (open && ref.current) ref.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [open])

  function toggleDone(n: number) {
    const c = cells[`${pe.id}:${n}`]
    if (c.completed) { onCell(n, { ...c, completed: false }); return }
    const reps = parseNum(c.reps)
    if (reps == null || reps <= 0) { setRowErr((e) => ({ ...e, [n]: ex.tracking === 'time' ? (timeUnit(ex) === 'min' ? tr('Informe os minutos') : tr('Informe os segundos')) : tr('Informe as repetições') })); return }
    if (ex.tracking === 'weight' && parseNum(c.weight) == null) { setRowErr((e) => ({ ...e, [n]: tr('Informe a carga (kg)') })); return }
    setRowErr((e) => { const o = { ...e }; delete o[n]; return o })
    onCell(n, { ...c, completed: true }, { justCompleted: true })
  }

  return (
    <div ref={ref} className={`card scroll-mt-20 overflow-hidden transition ${open ? 'border-violet-brand/50' : ''} ${allDone && !open ? 'opacity-75' : ''}`}>
      <button className="flex w-full items-center gap-3 p-3 text-left" onClick={onToggle} aria-expanded={open}>
        <ExerciseImage exercise={ex} compact />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] text-mist-400">{tr('Exercício')} {index + 1}</p>
          <p className="leading-tight font-semibold">{exName(ex)}</p>
          <p className="mt-1 text-xs text-mist-300">{ex.category === 'cardio' && pe.sets === 1 ? repsLabel(pe, ex.tracking, timeUnit(ex)) : `${pe.sets} × ${repsLabel(pe, ex.tracking, timeUnit(ex))}`}{pe.rest_seconds > 0 && <> · <Clock className="inline h-3 w-3" /> {formatRest(pe.rest_seconds)}</>}</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${allDone ? 'bg-ok/15 text-ok' : 'bg-ink-700 text-mist-300'}`}>{doneCount}/{pe.sets}</span>
          <ChevronDown className={`h-4 w-4 text-mist-400 transition ${open ? 'rotate-180' : ''}`} />
        </div>
      </button>

      {open && (
        <div className="border-t border-ink-700/70 px-3 pt-3 pb-4">
          {/* Previous performance */}
          <div className="rounded-2xl bg-ink-950/60 p-3 text-sm">
            {prev ? (
              <>
                <p className="text-xs text-mist-400">{tr('Último treino (')}{new Date(prev.session.completed_at ?? prev.session.started_at).toLocaleDateString(locale())}):</p>
                <p className="mt-1 font-medium">
                  {prev.sets.map((s) => (ex.tracking === 'weight' ? `${showNum(s.weight_kg)}×${s.reps}` : ex.tracking === 'time' ? `${s.reps}${timeUnit(ex)}` : `${s.reps}`)).join('  ·  ')}
                </p>
                {ex.tracking === 'weight' && <p className="text-xs text-mist-400">{tr('Média anterior:')} {fmtKg(avgWeight(prev.sets))}</p>}
              </>
            ) : (
              <p className="text-mist-400">{tr('Primeira vez com este exercício. Escolha uma carga em que você termine com')} {rirLabel(phase)}.</p>
            )}
            {ex.tracking === 'weight' && pe.set_loads?.some((x) => x != null) ? (
              <p className="mt-1 text-xs text-pink-brand" data-testid="planned-loads">{tr('Carga planejada:')} {pe.set_loads.slice(0, pe.sets).map((x, i) => `${tr('S{n}', { n: i + 1 })} ${x != null ? fmtKg(x) : '—'}`).join(' · ')}</p>
            ) : pe.target_load_kg != null && ex.tracking === 'weight' && <p className="mt-1 text-xs text-pink-brand">{tr('Carga planejada:')} {fmtKg(pe.target_load_kg)}</p>}
            {pe.coach_notes && <p className="mt-2 text-xs text-violet-brand">{tr('Treinador:')} {pe.coach_notes}</p>}
          </div>

          {rec && rec.kind !== 'none' && (
            <div className={`mt-2 flex items-start gap-2 rounded-2xl p-3 text-sm ${rec.kind === 'increase' ? 'bg-violet-deep/50' : 'bg-ink-800'}`}>
              <TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-pink-brand" />
              <div className="flex-1">
                <p className="font-medium">{rec.title}</p>
                <p className="text-xs text-mist-300">{rec.detail}</p>
                {showAccept && (
                  <button
                    className="btn btn-primary mt-2 min-h-10 px-4 text-sm" disabled={accepting}
                    onClick={async () => { setAccepting(true); try { await onAcceptLoad(rec.suggestedKg!) } finally { setAccepting(false) } }}
                  >
                    {tr('Confirmar')} {fmtKg(rec.suggestedKg)}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Set rows */}
          <div className="mt-3">
            <div className="grid grid-cols-[52px_1fr_1fr_56px] gap-2 px-1 pb-1 text-[11px] font-medium tracking-wide text-mist-400 uppercase">
              <span>{tr('Série')}</span>
              <span>{ex.tracking === 'weight' ? tr('Carga (kg)') : ''}</span>
              <span>{ex.tracking === 'time' ? (timeUnit(ex) === 'min' ? tr('Minutos') : tr('Segundos')) : tr('Reps')}</span>
              <span className="text-center">{tr('Feito')}</span>
            </div>
            <div className="space-y-2">
              {rows.map((n) => {
                const c = cells[`${pe.id}:${n}`]
                return (
                  <div key={n}>
                    <div className={`grid grid-cols-[52px_1fr_1fr_56px] items-center gap-2 rounded-2xl p-1 ${c.completed ? 'bg-ok/10' : ''}`}>
                      <span className="pl-2 text-sm leading-tight font-semibold text-mist-300">{n}
                        {ex.tracking === 'weight' && pe.set_loads?.[n - 1] != null && <span className="block text-[10px] font-normal text-pink-brand" title={tr('Carga planejada')}>{showNum(pe.set_loads[n - 1])} kg</span>}
                      </span>
                      {ex.tracking === 'weight' ? (
                        <input
                          aria-label={tr('Carga série {n}', { n })} inputMode="decimal" className="input !min-h-12 text-center text-lg font-semibold"
                          value={c.weight} placeholder={tr('kg')}
                          onChange={(e) => onCell(n, { ...c, weight: e.target.value.replace(/[^\d.,]/g, '') })}
                        />
                      ) : (
                        <span className="text-center text-xs text-mist-400">{ex.tracking === 'time' ? (timeUnit(ex) === 'min' ? tr('cardio') : tr('isometria')) : tr('peso corporal')}</span>
                      )}
                      <input
                        aria-label={ex.tracking === 'time' ? (timeUnit(ex) === 'min' ? tr('Minutos série {n}', { n }) : tr('Segundos série {n}', { n })) : tr('Repetições série {n}', { n })} inputMode="numeric"
                        className="input !min-h-12 text-center text-lg font-semibold" value={c.reps}
                        placeholder={pe.reps_min === pe.reps_max ? String(pe.reps_min) : `${pe.reps_min}–${pe.reps_max}`}
                        onChange={(e) => onCell(n, { ...c, reps: e.target.value.replace(/\D/g, '').slice(0, 3) })}
                      />
                      <button
                        aria-label={c.completed ? tr('Desmarcar série {n}', { n }) : tr('Marcar série {n} como feita', { n })} aria-pressed={c.completed}
                        onClick={() => toggleDone(n)}
                        className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border transition ${c.completed ? 'border-ok bg-ok text-ink-950' : 'border-ink-600 bg-ink-800 text-mist-400 hover:border-violet-brand'}`}
                      >
                        <Check className="h-6 w-6" strokeWidth={3} />
                      </button>
                    </div>
                    {rowErr[n] && <p className="px-2 pt-1 text-xs text-warn">{rowErr[n]}</p>}
                  </div>
                )
              })}
            </div>
            {pe.per_side && <p className="mt-2 px-1 text-xs text-mist-400">{tr('Repetições contadas por lado / perna.')}</p>}
          </div>

          <div className="mt-3 flex gap-2">
            {pe.rest_seconds > 0 && (
              <button className="btn btn-ghost min-h-11 flex-1 text-sm" onClick={() => timer.start(pe.rest_seconds, tr('Descanso · {name}', { name: exName(ex) }))}>
                <Timer className="h-4 w-4" /> {tr('Descanso')} {formatRest(pe.rest_seconds)}
              </button>
            )}
            <Link to={`/exercicios/${ex.slug}`} className="btn btn-ghost min-h-11 px-4 text-sm"><Info className="h-4 w-4" /> {tr('Técnica')}</Link>
          </div>
          <Link to={`/ia?relatar=${pe.id}`} className="mt-2 block text-center text-xs text-mist-400 underline decoration-dotted hover:text-white">{tr('Sentiu dor, desconforto ou não gostou deste exercício?')}</Link>

          {allDone && (
            <div className="mt-4 rounded-2xl border border-ink-700 p-3">
              {ex.tracking !== 'time' && (
                <>
                  <p className="text-sm font-medium">{tr('Quantas repetições sobraram na última série?')} <span className="text-xs text-mist-400">{tr('(RIR · meta')} {rirLabel(phase)})</span></p>
                  <div className="mt-2 grid grid-cols-5 gap-2">
                    {[0, 1, 2, 3, 4].map((r) => (
                      <button
                        key={r} onClick={() => onFb({ ...fb, rir: fb.rir === r ? null : r })} aria-pressed={fb.rir === r}
                        className={`h-11 rounded-xl border text-sm font-semibold ${fb.rir === r ? 'border-pink-brand bg-pink-brand/20 text-white' : 'border-ink-600 bg-ink-800 text-mist-300'}`}
                      >{r === 4 ? '4+' : r}</button>
                    ))}
                  </div>
                </>
              )}
              <p className="mt-3 text-sm font-medium">{tr('A técnica ficou boa em todas as séries?')}</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {[true, false].map((v) => (
                  <button
                    key={String(v)} onClick={() => onFb({ ...fb, technique_ok: v })} aria-pressed={fb.technique_ok === v}
                    className={`h-11 rounded-xl border text-sm font-semibold ${fb.technique_ok === v ? 'border-violet-brand bg-violet-brand/20 text-white' : 'border-ink-600 bg-ink-800 text-mist-300'}`}
                  >{v ? 'Sim' : tr('Não')}</button>
                ))}
              </div>
              <button className="btn btn-ghost mt-3 min-h-11 w-full text-sm" onClick={onNext}>{tr('Próximo exercício')}</button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
