import { ArrowDown, ArrowUp, Check, Plus, Trash2 } from 'lucide-react'
import { exName } from '../../lib/exerciseText'
import { Fragment, useState } from 'react'
import { BlockHeader } from '../../components/BlockHeader'
import { blockOf, defaultPrescription, hasBlocks, isStandardDay, orderByBlock, STANDARD_TOTAL } from '../../lib/blocks'
import { alertDialog, confirmDialog } from '../../components/ConfirmDialog'
import { ErrorBox, Section } from '../../components/ui'
import { TemplatePicker } from '../../components/TemplatePicker'
import {
  acknowledgeAthleteChange,
  addProgramExercise, canUseSetLoads, canUseTemplates, deleteProgramExercise, keepsRemovedHistory, reorderDay, updateProgram, updateProgramDay, updateProgramExercise,
} from '../../lib/api'
import { useAthleteData } from '../../lib/AthleteDataContext'
import { WEEKDAYS_PT, timeUnit, weekdayName } from '../../lib/progression'
import { CATEGORY_LABEL, type Exercise, type ExerciseCategory, type ProgramDay, type ProgramExercise } from '../../lib/types'
import { tr } from '../../lib/i18n'

export function ProgramEditor() {
  const { data, setData } = useAthleteData()
  const [err, setErr] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const d = data!
  if (!d.program) return <ErrorBox message={tr('Sem programa ativo.')} />
  const program = d.program
  const days = [...d.days].sort((a, b) => a.position - b.position)

  const run = async (key: string, fn: () => Promise<void>) => {
    setErr(null)
    try { await fn(); setSaved(key); setTimeout(() => setSaved((s) => (s === key ? null : s)), 1500) }
    catch (e) { setErr(e instanceof Error ? e.message : String(e)) }
  }

  return (
    <div className="animate-in">
      <h1 className="h-display mb-4 text-2xl font-semibold">{tr('Editar programa')}</h1>
      {err && <div className="mb-4"><ErrorBox message={err} /></div>}
      {canUseTemplates && <TemplatePicker />}

      <div className="card grid gap-3 p-4 md:grid-cols-2">
        <div>
          <label className="label" htmlFor="pname">{tr('Nome do programa')}</label>
          <input id="pname" className="input" defaultValue={program.name}
            onBlur={(e) => e.target.value !== program.name && run('prog', async () => {
              await updateProgram(program.id, { name: e.target.value })
              setData((x) => ({ ...x, program: { ...x.program!, name: e.target.value } }))
            })} />
        </div>
        <div>
          <label className="label" htmlFor="pstart">{tr('Data de início (semana 1)')}</label>
          <input id="pstart" type="date" className="input" defaultValue={program.start_date}
            onChange={(e) => e.target.value && run('prog', async () => {
              await updateProgram(program.id, { start_date: e.target.value })
              setData((x) => ({ ...x, program: { ...x.program!, start_date: e.target.value } }))
            })} />
        </div>
        {saved === 'prog' && <p className="text-xs text-ok md:col-span-2">{tr('✓ Salvo')}</p>}
      </div>

      {days.map((day) => <DayEditor key={day.id} day={day} run={run} saved={saved} />)}
    </div>
  )
}

function DayEditor({ day, run, saved }: { day: ProgramDay; run: (k: string, fn: () => Promise<void>) => Promise<void>; saved: string | null }) {
  const { data, setData, pesForDay, exerciseById } = useAthleteData()
  const pes = pesForDay(day.id)
  const blocks = pes.map((p) => blockOf(exerciseById(p.exercise_id)))
  const showBlocks = hasBlocks(blocks)
  const [adding, setAdding] = useState('')

  const patchDay = (patch: Partial<ProgramDay>) => run(`day-${day.id}`, async () => {
    await updateProgramDay(day.id, patch)
    setData((x) => ({ ...x, days: x.days.map((dd) => (dd.id === day.id ? { ...dd, ...patch } : dd)) }))
  })

  // new order is saved for the whole day (positions 1..n), so it always works even if two had the same position
  const move = (pe: ProgramExercise, dir: -1 | 1) => {
    const i = pes.findIndex((p) => p.id === pe.id), j = i + dir
    if (j < 0 || j >= pes.length) return
    const ids = pes.map((p) => p.id)
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    void run(`order-${day.id}`, async () => {
      await reorderDay(day.id, ids)
      const pos = new Map(ids.map((x, k) => [x, k + 1]))
      setData((x) => ({ ...x, programExercises: x.programExercises.map((p) => (pos.has(p.id) ? { ...p, position: pos.get(p.id)! } : p)) }))
    })
  }

  return (
    <Section title={`Dia ${day.position}`}>
      <div className="card space-y-4 p-4">
        <div className="grid gap-3 md:grid-cols-3">
          <div><label className="label">{tr('Nome')}</label><input className="input" defaultValue={tr(day.name)} onBlur={(e) => e.target.value !== day.name && patchDay({ name: e.target.value })} /></div>
          <div><label className="label">{tr('Foco')}</label><input className="input" defaultValue={tr(day.focus)} onBlur={(e) => e.target.value !== day.focus && patchDay({ focus: e.target.value })} /></div>
          <div><label className="label">{tr('Dia da semana')}</label>
            <select className="input" value={day.weekday} onChange={(e) => patchDay({ weekday: Number(e.target.value) })}>
              {WEEKDAYS_PT.map((_, i) => <option key={i} value={i}>{weekdayName(i)}</option>)}
            </select>
          </div>
        </div>
        {saved === `day-${day.id}` && <p className="text-xs text-ok">{tr('✓ Salvo')}</p>}

        {!isStandardDay(blocks) && (
          <p className="rounded-xl border border-warn/30 bg-warn/10 p-3 text-xs text-warn" data-testid="standard-warning">
            {tr('Padrão HYBRID: este treino tem {n} exercício(s). O padrão é {total}: 1 de mobilidade e ativação, 6 do bloco principal e 15 minutos de cardio no final.', { n: pes.length, total: STANDARD_TOTAL })}
          </p>
        )}
        {pes.length > 1 && <p className="text-xs text-mist-400">{tr('Use as setas ↑ ↓ para mudar a ordem dos exercícios. A ordem é salva na hora e o cliente vê o treino nessa sequência.')}{saved === `order-${day.id}` && <span className="ml-2 text-ok">{tr('✓ Ordem salva')}</span>}</p>}
        <div className="space-y-3">
          {pes.map((pe, i) => (
            <Fragment key={pe.id + pe.position}>
              {showBlocks && (i === 0 || blocks[i - 1] !== blocks[i]) && <BlockHeader block={blocks[i]} />}
              <PERow pe={pe} index={i} first={i === 0} last={i === pes.length - 1} onMove={(dir) => move(pe, dir)} run={run} saved={saved === `pe-${pe.id}`} />
            </Fragment>
          ))}
        </div>

        <div className="flex gap-2">
          <select className="input" value={adding} onChange={(e) => setAdding(e.target.value)} aria-label={tr('Adicionar exercício')}>
            <option value="">{tr('+ Adicionar exercício…')}</option>
            <ExerciseOptions exercises={data!.exercises} />
          </select>
          <button className="btn btn-ghost px-4" disabled={!adding} onClick={() => run(`day-${day.id}`, async () => {
            const block = blockOf(exerciseById(adding))
            const row = await addProgramExercise({
              day_id: day.id, exercise_id: adding, position: (pes[pes.length - 1]?.position ?? 0) + 1,
              ...defaultPrescription(block), per_side: false, target_load_kg: null, coach_notes: '',
            })
            // keep the structure: mobility first, cardio last (a new strength exercise goes before the cardio)
            const all = [...pes, row]
            const ordered = orderByBlock(all, (p) => blockOf(exerciseById(p.exercise_id)))
            let rows = all
            if (ordered.some((p, k) => p.id !== all[k].id)) {
              await reorderDay(day.id, ordered.map((p) => p.id))
              const pos = new Map(ordered.map((p, k) => [p.id, k + 1]))
              rows = all.map((p) => ({ ...p, position: pos.get(p.id)! }))
            }
            const byId = new Map(rows.map((p) => [p.id, p]))
            setData((x) => ({ ...x, programExercises: [...x.programExercises.filter((p) => !byId.has(p.id)), ...rows] }))
            setAdding('')
          })}><Plus className="h-4 w-4" /></button>
        </div>
      </div>
    </Section>
  )
}

const loadStr = (n: number | null | undefined) => (n == null ? '' : String(n).replace('.', ','))
const loadNum = (s: string) => (s.trim() === '' ? null : Number(s.replace(',', '.')))

function PERow({ pe, index, first, last, onMove, run, saved }: {
  pe: ProgramExercise; index: number; first: boolean; last: boolean; onMove: (d: -1 | 1) => void
  run: (k: string, fn: () => Promise<void>) => Promise<void>; saved: boolean
}) {
  const { data, setData, exerciseById } = useAthleteData()
  const [f, setF] = useState({
    exercise_id: pe.exercise_id, sets: String(pe.sets), reps_min: String(pe.reps_min), reps_max: String(pe.reps_max),
    rest_seconds: String(pe.rest_seconds), target_load_kg: pe.target_load_kg == null ? '' : String(pe.target_load_kg).replace('.', ','),
    per_side: pe.per_side, coach_notes: pe.coach_notes,
  })
  // planned kg per set (one box per set)
  const [loads, setLoads] = useState<string[]>(() => Array.from({ length: 10 }, (_, i) => loadStr(pe.set_loads?.[i])))
  const ex = exerciseById(f.exercise_id)
  const nSets = Math.min(10, Math.max(1, Number(f.sets) || 1))
  const perSet = canUseSetLoads && ex?.tracking === 'weight'
  const loadsOut = (): (number | null)[] | null => {
    const a = loads.slice(0, nSets).map(loadNum)
    return a.some((x) => x != null) ? a : null
  }
  const loadsDirty = perSet && JSON.stringify(loadsOut()) !== JSON.stringify(pe.set_loads ?? null)
  const dirty = f.exercise_id !== pe.exercise_id || Number(f.sets) !== pe.sets || Number(f.reps_min) !== pe.reps_min || Number(f.reps_max) !== pe.reps_max
    || Number(f.rest_seconds) !== pe.rest_seconds || (f.target_load_kg === '' ? null : Number(f.target_load_kg.replace(',', '.'))) !== pe.target_load_kg
    || f.per_side !== pe.per_side || f.coach_notes !== pe.coach_notes || loadsDirty
  const hasLogs = data!.sets.some((s) => s.program_exercise_id === pe.id)
  const num = (k: keyof typeof f, label: string, suffix?: string) => (
    <div>
      <label className="label !text-[10px]">{label}</label>
      <div className="relative">
        <input inputMode="decimal" className="input !min-h-11 !px-3 text-center" value={f[k] as string} onChange={(e) => setF({ ...f, [k]: e.target.value.replace(/[^\d,.]/g, '') })} aria-label={`${label} ${ex ? exName(ex) : ''}`} />
        {suffix && <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-[10px] text-mist-400">{suffix}</span>}
      </div>
    </div>
  )

  async function save() {
    const sets = Number(f.sets), rmin = Number(f.reps_min), rmax = Number(f.reps_max), rest = Number(f.rest_seconds)
    const load = f.target_load_kg.trim() === '' ? null : Number(f.target_load_kg.replace(',', '.'))
    const sl = perSet ? loadsOut() : undefined
    if (sl && sl.some((x) => x != null && !(x >= 0 && x <= 500))) { void alertDialog(tr('Carga por série inválida (0–500 kg).')); return }
    if (!(sets >= 1 && sets <= 10) || !(rmin >= 1) || !(rmax >= rmin) || !(rest >= 0 && rest <= 600) || (load != null && !(load >= 0))) {
      void alertDialog(tr('Valores inválidos: séries 1–10, reps mín ≤ máx, descanso 0–600 s.')); return
    }
    await run(`pe-${pe.id}`, async () => {
      const row = await updateProgramExercise(pe.id, { exercise_id: f.exercise_id, sets, reps_min: rmin, reps_max: rmax, rest_seconds: rest, target_load_kg: load, per_side: f.per_side, coach_notes: f.coach_notes, ...(perSet ? { set_loads: sl ?? null } : {}) })
      setData((x) => ({ ...x, programExercises: x.programExercises.map((p) => (p.id === pe.id ? row : p)) }))
    })
  }

  return (
    <div className={`rounded-2xl border bg-ink-950/40 p-3 ${pe.athlete_change ? 'border-warn/50' : 'border-ink-700'}`} data-testid="pe-row">
      {pe.athlete_change && (
        <div className="mb-3 flex items-center gap-2 rounded-xl bg-warn/10 px-3 py-2 text-xs text-warn">
          <span className="flex-1">
            {pe.athlete_change === 'swapped'
              ? tr('Trocado no app: {from} → este exercício.', { from: pe.original_exercise_id ? (exerciseById(pe.original_exercise_id) ? exName(exerciseById(pe.original_exercise_id)!) : '—') : '—' })
              : tr('Adicionado no app (fora do seu plano).')}
          </span>
          <button className="rounded-lg bg-warn/20 px-2.5 py-1.5 font-semibold" onClick={() => run(`pe-${pe.id}`, async () => {
            await acknowledgeAthleteChange(pe.id)
            setData((x) => ({ ...x, programExercises: x.programExercises.map((p) => (p.id === pe.id ? { ...p, athlete_change: null, original_exercise_id: null } : p)) }))
          })}>{tr('Aprovar')}</button>
        </div>
      )}
      <div className="flex items-center gap-2">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-deep text-sm font-bold text-violet-brand" title={tr('Ordem')} data-testid="pe-order">{index + 1}</span>
        <select className="input !min-h-11 flex-1 font-medium" value={f.exercise_id} onChange={(e) => setF({ ...f, exercise_id: e.target.value })} aria-label={tr('Exercício')}>
          <ExerciseOptions exercises={data!.exercises} keep={f.exercise_id} />
        </select>
        <button className="flex h-10 w-10 items-center justify-center rounded-xl bg-ink-800 disabled:opacity-30" disabled={first} onClick={() => onMove(-1)} aria-label={tr('Subir')}><ArrowUp className="h-4 w-4" /></button>
        <button className="flex h-10 w-10 items-center justify-center rounded-xl bg-ink-800 disabled:opacity-30" disabled={last} onClick={() => onMove(1)} aria-label={tr('Descer')}><ArrowDown className="h-4 w-4" /></button>
      </div>
      <div className="mt-3 grid grid-cols-5 gap-2">
        {num('sets', tr('Séries'))}
        {num('reps_min', ex?.tracking === 'time' ? (timeUnit(ex) === 'min' ? tr('Min mín') : tr('Seg mín')) : tr('Reps mín'))}
        {num('reps_max', ex?.tracking === 'time' ? (timeUnit(ex) === 'min' ? tr('Min máx') : tr('Seg máx')) : tr('Reps máx'))}
        {num('rest_seconds', 'Desc.', 's')}
        {num('target_load_kg', tr('Carga'), 'kg')}
      </div>
      {perSet && (
        <div className="mt-3 rounded-xl bg-black/20 p-2.5" data-testid="set-loads">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-mist-300">{tr('Carga por série (opcional)')}</p>
            {f.target_load_kg.trim() !== '' && (
              <button type="button" className="text-xs text-pink-brand underline" onClick={() => setLoads((l) => l.map((x, i) => (i < nSets ? f.target_load_kg : x)))}>{tr('Usar {kg} kg em todas', { kg: f.target_load_kg })}</button>
            )}
          </div>
          <div className="mt-2 grid grid-cols-5 gap-2">
            {Array.from({ length: nSets }, (_, i) => (
              <div key={i}>
                <label className="label !mb-0.5 !text-[10px]">{tr('Série {n}', { n: i + 1 })}</label>
                <input inputMode="decimal" className="input !min-h-10 !px-2 text-center text-sm" placeholder="kg" value={loads[i]}
                  aria-label={tr('Carga planejada série {n}', { n: i + 1 }) + (ex ? ` ${exName(ex)}` : '')}
                  onChange={(e) => { const v = e.target.value.replace(/[^\d,.]/g, ''); setLoads((l) => l.map((x, j) => (j === i ? v : x))) }} />
              </div>
            ))}
          </div>
          <p className="mt-1.5 text-[11px] text-mist-400">{tr('Ex.: série 1: 40 kg, série 2: 42,5 kg… O cliente vê a carga de cada série no treino e registra o que fez.')}</p>
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm text-mist-300">
          <input type="checkbox" checked={f.per_side} onChange={(e) => setF({ ...f, per_side: e.target.checked })} className="h-5 w-5 accent-violet-500" /> {tr('Cada lado')}
        </label>
        <input className="input !min-h-10 flex-1 text-sm" placeholder={tr('Observação no exercício')} value={f.coach_notes} onChange={(e) => setF({ ...f, coach_notes: e.target.value })} aria-label={tr('Observação')} />
      </div>
      <div className="mt-3 flex items-center gap-2">
        <button className="btn btn-primary min-h-10 flex-1 text-sm" disabled={!dirty} onClick={save}><Check className="h-4 w-4" /> {tr('Salvar')}</button>
        {saved && <span className="text-xs text-ok">{tr('✓ Salvo')}</span>}
        <button className="btn btn-danger min-h-10 px-3" aria-label={tr('Remover exercício')} onClick={async () => {
          if (!(await confirmDialog(hasLogs ? (keepsRemovedHistory ? tr('Este exercício já tem séries registradas. Ele sai do treino, mas as séries continuam no histórico. Continuar?') : tr('Este exercício já tem séries registradas. Remover também apagará esse histórico. Continuar?')) : tr('Remover exercício do treino?'), 'Remover'))) return
          await run(`pe-${pe.id}`, async () => {
            await deleteProgramExercise(pe.id)
            // logged exercises are only hidden by the server — their sets stay in the history
            setData((x) => keepsRemovedHistory
              ? { ...x, programExercises: x.programExercises.filter((p) => p.id !== pe.id), archivedProgramExercises: hasLogs ? [...(x.archivedProgramExercises ?? []), pe] : x.archivedProgramExercises }
              : { ...x, programExercises: x.programExercises.filter((p) => p.id !== pe.id), sets: x.sets.filter((st) => st.program_exercise_id !== pe.id) })
          })
        }}><Trash2 className="h-4 w-4" /></button>
      </div>
    </div>
  )
}

/** <option>s grouped by category, alphabetical — keeps 200 exercises easy to scan. */
/** Exercises hidden by the coach are left out, except the one already chosen (`keep`). */
function ExerciseOptions({ exercises: all, keep }: { exercises: Exercise[]; keep?: string }) {
  const exercises = all.filter((e) => !e.hidden || e.id === keep)
  const cats: ExerciseCategory[] = ['mobility', 'gym', 'bodyweight', 'functional', 'home', 'cardio']
  return (
    <>
      {cats.map((c) => {
        const list = exercises.filter((e) => (e.category ?? 'gym') === c).sort((a, b) => exName(a).localeCompare(exName(b)))
        if (!list.length) return null
        return (
          <optgroup key={c} label={`${tr(CATEGORY_LABEL[c])} (${list.length})`}>
            {list.map((e) => <option key={e.id} value={e.id}>{exName(e)}</option>)}
          </optgroup>
        )
      })}
    </>
  )
}
