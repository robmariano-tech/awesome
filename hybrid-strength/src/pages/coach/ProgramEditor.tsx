import { ArrowDown, ArrowUp, Check, Plus, Trash2 } from 'lucide-react'
import { exName } from '../../lib/exerciseText'
import { useState } from 'react'
import { alertDialog, confirmDialog } from '../../components/ConfirmDialog'
import { ErrorBox, Section } from '../../components/ui'
import { TemplatePicker } from '../../components/TemplatePicker'
import {
  acknowledgeAthleteChange,
  addProgramExercise, canUseTemplates, deleteProgramExercise, updateProgram, updateProgramDay, updateProgramExercise,
} from '../../lib/api'
import { useAthleteData } from '../../lib/AthleteDataContext'
import { WEEKDAYS_PT, weekdayName } from '../../lib/progression'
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
  const { data, setData, pesForDay } = useAthleteData()
  const pes = pesForDay(day.id)
  const [adding, setAdding] = useState('')

  const patchDay = (patch: Partial<ProgramDay>) => run(`day-${day.id}`, async () => {
    await updateProgramDay(day.id, patch)
    setData((x) => ({ ...x, days: x.days.map((dd) => (dd.id === day.id ? { ...dd, ...patch } : dd)) }))
  })

  const move = (pe: ProgramExercise, dir: -1 | 1) => {
    const i = pes.findIndex((p) => p.id === pe.id), j = i + dir
    if (j < 0 || j >= pes.length) return
    const other = pes[j]
    void run(`pe-${pe.id}`, async () => {
      await updateProgramExercise(pe.id, { position: other.position })
      await updateProgramExercise(other.id, { position: pe.position })
      setData((x) => ({ ...x, programExercises: x.programExercises.map((p) => p.id === pe.id ? { ...p, position: other.position } : p.id === other.id ? { ...p, position: pe.position } : p) }))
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

        <div className="space-y-3">
          {pes.map((pe, i) => (
            <PERow key={pe.id + pe.position} pe={pe} first={i === 0} last={i === pes.length - 1} onMove={(dir) => move(pe, dir)} run={run} saved={saved === `pe-${pe.id}`} />
          ))}
        </div>

        <div className="flex gap-2">
          <select className="input" value={adding} onChange={(e) => setAdding(e.target.value)} aria-label={tr('Adicionar exercício')}>
            <option value="">{tr('+ Adicionar exercício…')}</option>
            <ExerciseOptions exercises={data!.exercises} />
          </select>
          <button className="btn btn-ghost px-4" disabled={!adding} onClick={() => run(`day-${day.id}`, async () => {
            const row = await addProgramExercise({
              day_id: day.id, exercise_id: adding, position: (pes[pes.length - 1]?.position ?? 0) + 1,
              sets: 3, reps_min: 10, reps_max: 12, per_side: false, rest_seconds: 90, target_load_kg: null, coach_notes: '',
            })
            setData((x) => ({ ...x, programExercises: [...x.programExercises, row] }))
            setAdding('')
          })}><Plus className="h-4 w-4" /></button>
        </div>
      </div>
    </Section>
  )
}

function PERow({ pe, first, last, onMove, run, saved }: {
  pe: ProgramExercise; first: boolean; last: boolean; onMove: (d: -1 | 1) => void
  run: (k: string, fn: () => Promise<void>) => Promise<void>; saved: boolean
}) {
  const { data, setData, exerciseById } = useAthleteData()
  const [f, setF] = useState({
    exercise_id: pe.exercise_id, sets: String(pe.sets), reps_min: String(pe.reps_min), reps_max: String(pe.reps_max),
    rest_seconds: String(pe.rest_seconds), target_load_kg: pe.target_load_kg == null ? '' : String(pe.target_load_kg).replace('.', ','),
    per_side: pe.per_side, coach_notes: pe.coach_notes,
  })
  const ex = exerciseById(f.exercise_id)
  const dirty = f.exercise_id !== pe.exercise_id || Number(f.sets) !== pe.sets || Number(f.reps_min) !== pe.reps_min || Number(f.reps_max) !== pe.reps_max
    || Number(f.rest_seconds) !== pe.rest_seconds || (f.target_load_kg === '' ? null : Number(f.target_load_kg.replace(',', '.'))) !== pe.target_load_kg
    || f.per_side !== pe.per_side || f.coach_notes !== pe.coach_notes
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
    if (!(sets >= 1 && sets <= 10) || !(rmin >= 1) || !(rmax >= rmin) || !(rest >= 0 && rest <= 600) || (load != null && !(load >= 0))) {
      void alertDialog(tr('Valores inválidos: séries 1–10, reps mín ≤ máx, descanso 0–600 s.')); return
    }
    await run(`pe-${pe.id}`, async () => {
      const row = await updateProgramExercise(pe.id, { exercise_id: f.exercise_id, sets, reps_min: rmin, reps_max: rmax, rest_seconds: rest, target_load_kg: load, per_side: f.per_side, coach_notes: f.coach_notes })
      setData((x) => ({ ...x, programExercises: x.programExercises.map((p) => (p.id === pe.id ? row : p)) }))
    })
  }

  return (
    <div className={`rounded-2xl border bg-ink-950/40 p-3 ${pe.athlete_change ? 'border-warn/50' : 'border-ink-700'}`}>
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
        <select className="input !min-h-11 flex-1 font-medium" value={f.exercise_id} onChange={(e) => setF({ ...f, exercise_id: e.target.value })} aria-label={tr('Exercício')}>
          <ExerciseOptions exercises={data!.exercises} keep={f.exercise_id} />
        </select>
        <button className="flex h-10 w-10 items-center justify-center rounded-xl bg-ink-800 disabled:opacity-30" disabled={first} onClick={() => onMove(-1)} aria-label={tr('Subir')}><ArrowUp className="h-4 w-4" /></button>
        <button className="flex h-10 w-10 items-center justify-center rounded-xl bg-ink-800 disabled:opacity-30" disabled={last} onClick={() => onMove(1)} aria-label={tr('Descer')}><ArrowDown className="h-4 w-4" /></button>
      </div>
      <div className="mt-3 grid grid-cols-5 gap-2">
        {num('sets', tr('Séries'))}
        {num('reps_min', ex?.tracking === 'time' ? tr('Seg mín') : tr('Reps mín'))}
        {num('reps_max', ex?.tracking === 'time' ? tr('Seg máx') : tr('Reps máx'))}
        {num('rest_seconds', 'Desc.', 's')}
        {num('target_load_kg', tr('Carga'), 'kg')}
      </div>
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
          if (!(await confirmDialog(hasLogs ? tr('Este exercício já tem séries registradas. Remover também apagará esse histórico. Continuar?') : tr('Remover exercício do treino?'), 'Remover'))) return
          await run(`pe-${pe.id}`, async () => {
            await deleteProgramExercise(pe.id)
            setData((x) => ({ ...x, programExercises: x.programExercises.filter((p) => p.id !== pe.id), sets: x.sets.filter((s) => s.program_exercise_id !== pe.id) }))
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
  const cats: ExerciseCategory[] = ['gym', 'bodyweight', 'functional', 'home']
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
