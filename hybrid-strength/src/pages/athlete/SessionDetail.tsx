import { Check, Pencil, PartyPopper, TrendingUp } from 'lucide-react'
import { intensityOf } from '../../lib/intensity'
import { exName } from '../../lib/exerciseText'
import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Diff, ErrorBox, PageHeader, Spinner, Stat, fmtDate } from '../../components/ui'
import { acceptLoad, updateSession } from '../../lib/api'
import { useAthleteData } from '../../lib/AthleteDataContext'
import {
  avgWeight, feedbackFor, fmtKg, maxWeight, phaseForWeek, previousPerformance, recommend, repsLabel, setsFor, volume,
  timeUnit,
} from '../../lib/progression'
import { locale, tr } from '../../lib/i18n'

export function SessionDetail() {
  const { sessionId } = useParams()
  const [params] = useSearchParams()
  const { data, loading, error, reload, setData, exerciseById, pesForDay, readOnly, base } = useAthleteData()
  const nav = useNavigate()
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  if (loading) return <Spinner />
  if (error || !data) return <ErrorBox message={error ?? tr('Sem dados')} onRetry={reload} />
  const session = data.sessions.find((s) => s.id === sessionId)
  if (!session) return <ErrorBox message={tr('Treino não encontrado.')} />
  const archived = !!data.program && session.program_id !== data.program.id
  const day = data.days.find((d) => d.id === session.program_day_id) ?? data.archivedDays?.find((d) => d.id === session.program_day_id)
  // archived list = old plans + exercises taken out of the current plan after they were logged
  const oldPes = (data.archivedProgramExercises ?? []).filter((p) => !!day && p.day_id === day.id).sort((a, b) => a.position - b.position)
  const pes = !day ? [] : archived ? oldPes : [...pesForDay(day.id), ...oldPes]
  const phase = phaseForWeek(session.week_number, data.phases)
  const all = data.sets.filter((s) => s.session_id === session.id && s.completed)
  const isSummary = params.get('resumo') === '1'
  const date = session.completed_at ?? session.started_at
  const mins = session.completed_at ? Math.round((new Date(session.completed_at).getTime() - new Date(session.started_at).getTime()) / 60000) : null

  // exercises that were logged in this session (program may have changed since)
  const loggedPeIds = Array.from(new Set(data.sets.filter((s) => s.session_id === session.id).map((s) => s.program_exercise_id)))
  const peList = [...pes.filter((p) => loggedPeIds.includes(p.id)), ...pes.filter((p) => !loggedPeIds.includes(p.id))]

  async function reopen() {
    setBusy('reopen')
    try {
      const s = await updateSession(session!.id, { status: 'in_progress', completed_at: null })
      setData((d) => ({ ...d, sessions: d.sessions.map((x) => (x.id === s.id ? s : x)) }))
      nav(`/treino/${s.id}`)
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); setBusy(null) }
  }

  return (
    <div className="animate-in">
      <PageHeader back={base ? `${base}/historico` : '/treinos'} title={day?.name ?? tr('Treino')} subtitle={tr('{date} · Semana {n}', { date: fmtDate(date, { weekday: 'long', day: '2-digit', month: 'long' }), n: session.week_number })} />

      {isSummary && (
        <div className="card-glow mb-4 flex items-center gap-3 p-5">
          <PartyPopper className="h-8 w-8 text-pink-brand" />
          <div>
            <p className="h-display text-xl font-semibold">{tr('Treino concluído!')}</p>
            <p className="text-sm text-mist-300">{tr('Tudo salvo. Confira abaixo as sugestões para o próximo treino.')}</p>
          </div>
        </div>
      )}
      {session.status === 'in_progress' && <p className="mb-4 rounded-2xl bg-warn/10 p-3 text-sm text-warn">{tr('Este treino ainda está em andamento.')}</p>}

      <div className="grid grid-cols-3 gap-3">
        <Stat label={tr('Séries')} value={all.length} />
        <Stat label={tr('Volume')} value={`${Math.round(volume(all)).toLocaleString(locale())}`} hint={tr('kg × reps')} />
        <Stat label={tr('Duração')} value={mins != null ? `${mins} min` : '—'} />
      </div>

      {intensityOf(session.intensity) && (
        <div className="card mt-4 flex items-center gap-3 p-4 text-sm" data-testid="session-intensity">
          <span className="text-2xl" aria-hidden>{intensityOf(session.intensity)!.emoji}</span>
          <div><p className="text-xs text-mist-400">{tr('Intensidade percebida')}</p><p className="font-semibold">{tr(intensityOf(session.intensity)!.label)}</p></div>
        </div>
      )}
      {session.athlete_notes && (
        <div className="card mt-4 p-4 text-sm"><p className="text-xs text-mist-400">{tr('Observações do treino')}</p><p className="mt-1 whitespace-pre-line">{session.athlete_notes}</p></div>
      )}

      <div className="mt-5 space-y-3">
        {peList.map((pe) => {
          const ex = exerciseById(pe.exercise_id)
          if (!ex) return null
          const ss = setsFor(data.sets, session.id, pe.id)
          const fb = feedbackFor(data.feedback, session.id, pe.id)
          const prev = previousPerformance(ex.id, data.sessions.filter((s) => (s.completed_at ?? s.started_at) < date), data.sets, session.id)
          const rec = session.status === 'completed' ? recommend(pe, ex, ss, fb, phase) : null
          const isLatest = !data.sessions.some((s) => s.status === 'completed' && s.id !== session.id && (s.completed_at ?? '') > (session.completed_at ?? '') && data.sets.some((r) => r.session_id === s.id && r.exercise_id === ex.id))
          const canAccept = isLatest && rec?.kind === 'increase' && rec.suggestedKg != null && (pe.target_load_kg == null || pe.target_load_kg < rec.suggestedKg)
          return (
            <div key={pe.id} className="card p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{exName(ex)}</p>
                  <p className="text-xs text-mist-400">{tr('Prescrição:')} {pe.sets} × {repsLabel(pe, ex.tracking, timeUnit(ex))}</p>
                </div>
                {fb && (
                  <span className="chip shrink-0">{fb.rir != null ? `RIR ${fb.rir === 4 ? '4+' : fb.rir}` : 'RIR —'} · {fb.technique_ok ? tr('técnica ok') : tr('técnica a melhorar')}</span>
                )}
              </div>
              {ss.length ? (
                <ul className="mt-3 space-y-1 text-sm">
                  {ss.map((s) => (
                    <li key={s.id} className="flex items-center justify-between rounded-xl bg-ink-950/50 px-3 py-2">
                      <span className="text-mist-400">{tr('Série')} {s.set_number}</span>
                      <span className="font-medium">
                        {ex.tracking === 'weight' ? `${fmtKg(s.weight_kg)} × ${s.reps ?? '—'} reps` : ex.tracking === 'time' ? `${s.reps ?? '—'} ${timeUnit(ex)}` : `${s.reps ?? '—'} reps`}
                        {s.completed ? <Check className="ml-1.5 inline h-4 w-4 text-ok" /> : <span className="ml-1.5 text-xs text-warn">{tr('não concluída')}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-2 text-sm text-mist-400">{tr('Não registrado.')}</p>}
              {ex.tracking === 'weight' && ss.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-mist-400">
                  <span>{tr('Média:')} {fmtKg(avgWeight(ss.filter((s) => s.completed)))}</span>
                  {prev && <span>{tr('Anterior:')} {fmtKg(maxWeight(prev.sets))} {tr('→ Atual:')} {fmtKg(maxWeight(ss.filter((s) => s.completed)))} (<Diff value={(maxWeight(ss.filter((s) => s.completed)) ?? 0) - (maxWeight(prev.sets) ?? 0)} />)</span>}
                </div>
              )}
              {rec && rec.kind !== 'none' && isLatest && (
                <div className="mt-3 flex items-start gap-2 rounded-2xl bg-violet-deep/40 p-3 text-sm">
                  <TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-pink-brand" />
                  <div className="flex-1">
                    <p className="font-medium">{tr('Próximo treino:')} {rec.title}</p>
                    <p className="text-xs text-mist-300">{rec.detail}</p>
                    {canAccept && (
                      <button
                        className="btn btn-primary mt-2 min-h-10 px-4 text-sm" disabled={busy === pe.id}
                        onClick={async () => {
                          setBusy(pe.id); setErr(null)
                          try {
                            await acceptLoad(pe.id, rec.suggestedKg!)
                            setData((d) => ({ ...d, programExercises: d.programExercises.map((p) => (p.id === pe.id ? { ...p, target_load_kg: rec.suggestedKg! } : p)) }))
                          } catch (e) { setErr(e instanceof Error ? e.message : String(e)) } finally { setBusy(null) }
                        }}
                      >{tr('Confirmar')} {fmtKg(rec.suggestedKg)} {tr('para o próximo treino')}</button>
                    )}
                    {rec.kind === 'increase' && !canAccept && pe.target_load_kg != null && <p className="mt-1 text-xs text-ok">{tr('✓ Carga planejada:')} {fmtKg(pe.target_load_kg)}</p>}
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>

      {err && <div className="mt-4"><ErrorBox message={err} /></div>}

      {!readOnly && !archived && session.status === 'completed' && (
        <button className="btn btn-ghost mt-5 w-full" onClick={reopen} disabled={busy === 'reopen'}>
          <Pencil className="h-4 w-4" /> {tr('Reabrir para editar')}
        </button>
      )}
    </div>
  )
}
