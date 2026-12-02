import { EyeOff, Eye, ImagePlus, Pencil, Trash2, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { confirmDialog } from '../../components/ConfirmDialog'
import { ErrorBox, PageHeader, Spinner } from '../../components/ui'
import { canUseCustomExercises, deleteCustomExercise, saveCustomExercise, setExerciseHidden, uploadExerciseImage } from '../../lib/api'
import { useAthleteData } from '../../lib/AthleteDataContext'
import { tr } from '../../lib/i18n'
import { MUSCLE_LABEL, MUSCLE_ORDER, MUSCLE_STORE, muscleKey, type MuscleKey } from '../../lib/muscles'
import { CATEGORY_LABEL, type CustomExerciseInput, type Exercise, type ExerciseCategory, type Tracking } from '../../lib/types'

const TRACKING_LABEL: Record<Tracking, string> = { weight: 'Com carga (kg × reps)', bodyweight: 'Peso corporal (reps)', time: 'Por tempo (segundos)' }
const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean)
const keysOf = (names: string[]) => names.map(muscleKey).filter((k): k is MuscleKey => !!k)

/** Coach creates or edits one of their own exercises (name, muscles, technique, photos). */
export function CustomExerciseForm() {
  const { slug } = useParams()
  const nav = useNavigate()
  const { data, loading, error } = useAthleteData()
  if (!canUseCustomExercises) return <ErrorBox message={tr('Indisponível nesta versão')} />
  if (loading) return <Spinner />
  if (error || !data) return <ErrorBox message={error ?? tr('Sem dados')} />
  const ex = slug ? data.exercises.find((e) => e.slug === slug && e.custom) : undefined
  if (slug && !ex) return <ErrorBox message={tr('Exercício não encontrado.')} />
  return <Form ex={ex} onSaved={(saved) => nav(`/exercicios/${saved.slug}`, { replace: true })} />
}

function Form({ ex, onSaved }: { ex?: Exercise; onSaved: (e: Exercise) => void }) {
  const [f, setF] = useState(() => ({
    name_pt: ex?.name_pt ?? '',
    name_en: ex && ex.name_en !== ex.name_pt ? ex.name_en : '',
    category: (ex?.category ?? 'gym') as ExerciseCategory,
    equipment: ex?.equipment ?? '',
    tracking: (ex?.tracking ?? 'weight') as Tracking,
    load_increment_kg: String(ex?.load_increment_kg ?? 2.5),
    primary: keysOf(ex?.muscles_primary ?? []),
    secondary: keysOf(ex?.muscles_secondary ?? []),
    description: ex?.description ?? '',
    technique: (ex?.technique ?? []).join('\n'),
    mistakes: (ex?.common_mistakes ?? []).join('\n'),
  }))
  // photos: storage ref + preview url
  const [imgs, setImgs] = useState<{ ref: string; url: string }[]>(() => (ex?.image_refs ?? []).map((ref, i) => ({ ref, url: ex!.images[i] })))
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const toggle = (k: 'primary' | 'secondary', m: MuscleKey) => setF((x) => {
    const other = k === 'primary' ? 'secondary' : 'primary'
    const has = x[k].includes(m)
    return { ...x, [k]: has ? x[k].filter((y) => y !== m) : [...x[k], m], [other]: x[other].filter((y) => y !== m) }
  })

  async function onFile(file: File | undefined) {
    if (!file) return
    setErr(null); setUploading(true)
    try {
      const ref = await uploadExerciseImage(file)
      setImgs((x) => [...x, { ref, url: URL.createObjectURL(file) }])
    } catch (e) { setErr((e as Error).message) } finally { setUploading(false); if (fileRef.current) fileRef.current.value = '' }
  }

  async function save() {
    setErr(null)
    if (f.name_pt.trim().length < 2) { setErr(tr('Dê um nome ao exercício')); return }
    if (!f.primary.length) { setErr(tr('Escolha pelo menos um músculo principal')); return }
    const inc = Number(f.load_increment_kg.replace(',', '.'))
    const d: CustomExerciseInput = {
      name_pt: f.name_pt.trim(), name_en: f.name_en.trim(), category: f.category, equipment: f.equipment.trim(), tracking: f.tracking,
      load_increment_kg: Number.isFinite(inc) && inc >= 0 && inc <= 20 ? inc : 2.5,
      muscles_primary: f.primary.map((k) => MUSCLE_STORE[k]), muscles_secondary: f.secondary.map((k) => MUSCLE_STORE[k]),
      description: f.description.trim(), technique: lines(f.technique).slice(0, 12), common_mistakes: lines(f.mistakes).slice(0, 12),
      images: imgs.map((i) => i.ref),
    }
    setBusy(true)
    try { onSaved(await saveCustomExercise(ex?.id ?? null, d)) } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }

  const chip = (on: boolean) => `rounded-full border px-3 py-1.5 text-xs ${on ? 'border-violet-brand bg-violet-brand/25 text-white' : 'border-ink-600 text-mist-400'}`
  return (
    <div className="animate-in" data-testid="custom-exercise-form">
      <PageHeader back title={ex ? tr('Editar exercício') : tr('Novo exercício')} subtitle={tr('Aparece na biblioteca dos seus clientes e no editor de treinos')} />
      {err && <div className="mb-4"><ErrorBox message={err} /></div>}
      <div className="card space-y-4 p-4">
        <div>
          <label className="label" htmlFor="cx-name">{tr('Nome do exercício')}</label>
          <input id="cx-name" className="input" maxLength={80} value={f.name_pt} onChange={(e) => setF({ ...f, name_pt: e.target.value })} placeholder={tr('Ex.: Agachamento no banco com pausa')} />
        </div>
        <div>
          <label className="label" htmlFor="cx-name-en">{tr('Nome em inglês (opcional)')}</label>
          <input id="cx-name-en" className="input" maxLength={80} value={f.name_en} onChange={(e) => setF({ ...f, name_en: e.target.value })} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="cx-cat">{tr('Categoria')}</label>
            <select id="cx-cat" className="input" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as ExerciseCategory })}>
              {(Object.keys(CATEGORY_LABEL) as ExerciseCategory[]).map((c) => <option key={c} value={c}>{tr(CATEGORY_LABEL[c])}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="cx-eq">{tr('Equipamento')}</label>
            <input id="cx-eq" className="input" maxLength={60} value={f.equipment} onChange={(e) => setF({ ...f, equipment: e.target.value })} placeholder={tr('Ex.: Halteres')} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="cx-track">{tr('Como registrar')}</label>
            <select id="cx-track" className="input" value={f.tracking} onChange={(e) => setF({ ...f, tracking: e.target.value as Tracking })}>
              {(Object.keys(TRACKING_LABEL) as Tracking[]).map((t) => <option key={t} value={t}>{tr(TRACKING_LABEL[t])}</option>)}
            </select>
          </div>
          {f.tracking === 'weight' && (
            <div>
              <label className="label" htmlFor="cx-inc">{tr('Aumento de carga (kg)')}</label>
              <input id="cx-inc" className="input" inputMode="decimal" value={f.load_increment_kg} onChange={(e) => setF({ ...f, load_increment_kg: e.target.value })} />
            </div>
          )}
        </div>

        <div>
          <p className="label">{tr('Músculos principais')}</p>
          <div className="flex flex-wrap gap-1.5">
            {MUSCLE_ORDER.map((m) => <button key={m} type="button" aria-pressed={f.primary.includes(m)} className={chip(f.primary.includes(m))} onClick={() => toggle('primary', m)}>{tr(MUSCLE_LABEL[m])}</button>)}
          </div>
        </div>
        <div>
          <p className="label">{tr('Músculos secundários (opcional)')}</p>
          <div className="flex flex-wrap gap-1.5" data-testid="cx-secondary">
            {MUSCLE_ORDER.map((m) => <button key={m} type="button" aria-pressed={f.secondary.includes(m)} className={chip(f.secondary.includes(m))} onClick={() => toggle('secondary', m)}>{tr(MUSCLE_LABEL[m])}</button>)}
          </div>
        </div>

        <div>
          <p className="label">{tr('Fotos (até 2: posição inicial e final)')}</p>
          <div className="flex flex-wrap gap-3">
            {imgs.map((im, i) => (
              <div key={im.ref} className="relative" data-testid="cx-photo">
                <img src={im.url} alt={i === 0 ? tr('posição inicial') : tr('posição final')} className="h-28 w-36 rounded-2xl object-cover" />
                <span className="absolute bottom-1 left-1 rounded-full bg-black/70 px-2 py-0.5 text-[10px]">{i === 0 ? tr('1 · Posição inicial') : tr('2 · Posição final')}</span>
                <button type="button" className="absolute top-1 right-1 flex h-7 w-7 items-center justify-center rounded-full bg-black/70" aria-label={tr('Remover foto')} onClick={() => setImgs((x) => x.filter((y) => y.ref !== im.ref))}><X className="h-4 w-4" /></button>
              </div>
            ))}
            {imgs.length < 2 && (
              <button type="button" disabled={uploading} onClick={() => fileRef.current?.click()} className="flex h-28 w-36 flex-col items-center justify-center rounded-2xl border border-dashed border-ink-600 text-xs text-mist-300 disabled:opacity-50">
                <ImagePlus className="mb-1 h-6 w-6" />{uploading ? tr('Enviando…') : tr('Adicionar foto')}
              </button>
            )}
          </div>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" data-testid="cx-photo-file" onChange={(e) => void onFile(e.target.files?.[0])} />
          <p className="mt-1 text-xs text-mist-400">{tr('Tire a foto na hora ou escolha da galeria. O vídeo você adiciona depois de salvar, na página do exercício.')}</p>
        </div>

        <div>
          <label className="label" htmlFor="cx-desc">{tr('Descrição')}</label>
          <textarea id="cx-desc" className="input min-h-20" maxLength={1500} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder={tr('Para que serve e o que sentir')} />
        </div>
        <div>
          <label className="label" htmlFor="cx-tech">{tr('Execução correta (um passo por linha)')}</label>
          <textarea id="cx-tech" className="input min-h-28" value={f.technique} onChange={(e) => setF({ ...f, technique: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor="cx-mist">{tr('Erros comuns (um por linha)')}</label>
          <textarea id="cx-mist" className="input min-h-20" value={f.mistakes} onChange={(e) => setF({ ...f, mistakes: e.target.value })} />
        </div>
        <button className="btn btn-primary w-full" disabled={busy || uploading} onClick={() => void save()}>{busy ? tr('Salvando…') : ex ? tr('Salvar alterações') : tr('Criar exercício')}</button>
      </div>
    </div>
  )
}

/** On the exercise page: edit / delete (own exercises) and hide from / show in the library (any exercise). */
export function CoachExerciseActions({ ex }: { ex: Exercise }) {
  const { setData } = useAthleteData()
  const nav = useNavigate()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  if (!canUseCustomExercises) return null
  const mark = (hidden: boolean) => setData((d) => ({ ...d, exercises: d.exercises.map((e) => (e.id === ex.id ? { ...e, hidden } : e)) }))

  async function act(fn: () => Promise<void>) {
    setBusy(true); setErr(null)
    try { await fn() } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }

  return (
    <div className="card mb-4 space-y-2 p-3" data-testid="coach-exercise-actions">
      {ex.hidden && <p className="flex items-center gap-2 text-sm text-warn"><EyeOff className="h-4 w-4" />{tr('Oculto: seus clientes não veem este exercício na biblioteca nem nas trocas. Quem já tem no plano continua vendo.')}</p>}
      {err && <p className="text-sm text-red-300" role="alert">{err}</p>}
      <div className="flex flex-wrap gap-2">
        {ex.custom && <Link to={`/exercicios/${ex.slug}/editar`} className="btn btn-ghost flex-1 text-sm"><Pencil className="h-4 w-4" />{tr('Editar')}</Link>}
        {ex.hidden ? (
          <button className="btn btn-ghost flex-1 text-sm" disabled={busy} onClick={() => void act(async () => { await setExerciseHidden(ex.id, false); mark(false) })}><Eye className="h-4 w-4" />{tr('Mostrar de novo')}</button>
        ) : (
          <button className="btn btn-ghost flex-1 text-sm" disabled={busy} onClick={() => void act(async () => {
            if (!(await confirmDialog(tr('Remover este exercício da biblioteca? Seus clientes deixam de vê-lo na biblioteca e nas trocas. Quem já tem no plano continua vendo. Dá para desfazer.'), tr('Remover')))) return
            await setExerciseHidden(ex.id, true); mark(true)
          })}><EyeOff className="h-4 w-4" />{tr('Remover da biblioteca')}</button>
        )}
        {ex.custom && (
          <button className="btn btn-ghost flex-1 text-sm !text-red-300" disabled={busy} onClick={() => void act(async () => {
            if (!(await confirmDialog(tr('Excluir este exercício de vez? As fotos e vídeos dele também são apagados.'), tr('Excluir')))) return
            const r = await deleteCustomExercise(ex.id)
            if (r === 'hidden') { mark(true); setErr(tr('Este exercício já foi usado por clientes, então ele foi ocultado (o histórico continua guardado).')); return }
            setData((d) => ({ ...d, exercises: d.exercises.filter((e) => e.id !== ex.id) }))
            nav('/exercicios', { replace: true })
          })}><Trash2 className="h-4 w-4" />{tr('Excluir')}</button>
        )}
      </div>
    </div>
  )
}
