import { Camera, ImageIcon, Plus, Trash2, X } from 'lucide-react'
import { ProgressTabs } from '../../components/Layout'
import { useEffect, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { confirmDialog } from '../../components/ConfirmDialog'
import { Diff, Empty, ErrorBox, PageHeader, Section, Spinner, fmtDate } from '../../components/ui'
import { addMeasurement, deleteMeasurement, signedPhotoUrl, uploadProgressPhoto } from '../../lib/api'
import { useAthleteData } from '../../lib/AthleteDataContext'
import { fmtNum, parseLocalDate, toISODate } from '../../lib/progression'
import type { BodyMeasurement } from '../../lib/types'
import { chartTheme } from './Progress'
import { tr } from '../../lib/i18n'

type Metric = 'weight_kg' | 'waist_cm' | 'hip_cm' | 'thigh_cm' | 'chest_cm' | 'arm_cm'
const METRICS: { key: Metric; label: string; unit: string }[] = [
  { key: 'weight_kg', label: 'Peso', unit: 'kg' },
  { key: 'waist_cm', label: 'Cintura', unit: 'cm' },
  { key: 'hip_cm', label: 'Quadril', unit: 'cm' },
  { key: 'thigh_cm', label: 'Coxa', unit: 'cm' },
  { key: 'chest_cm', label: 'Peito', unit: 'cm' },
  { key: 'arm_cm', label: 'Braço', unit: 'cm' },
]

/** Value of `metric` from the latest entry on or before `date`. */
function valueAtOrBefore(ms: BodyMeasurement[], metric: Metric, date: Date): { v: number; on: string } | null {
  const c = ms.filter((m) => m[metric] != null && parseLocalDate(m.measured_on) <= date)
  const m = c[c.length - 1]
  return m ? { v: m[metric] as number, on: m.measured_on } : null
}

export function comparison(ms: BodyMeasurement[], metric: Metric, days: number) {
  const withV = ms.filter((m) => m[metric] != null)
  const latest = withV[withV.length - 1]
  if (!latest) return null
  const ref = new Date(parseLocalDate(latest.measured_on).getTime() - days * 86_400_000)
  const before = valueAtOrBefore(withV.slice(0, -1), metric, ref)
  return { latest: latest[metric] as number, before, diff: before ? Math.round(((latest[metric] as number) - before.v) * 10) / 10 : null }
}

export function BodyPage() {
  const { data, loading, error, reload, readOnly, setData } = useAthleteData()
  const [metric, setMetric] = useState<Metric>('weight_kg')
  const [params] = useSearchParams()
  const [showForm, setShowForm] = useState(params.get('novo') === '1')
  if (loading) return <Spinner />
  if (error || !data) return <ErrorBox message={error ?? tr('Sem dados')} onRetry={reload} />
  const ms = [...data.measurements].sort((a, b) => a.measured_on.localeCompare(b.measured_on) || a.created_at.localeCompare(b.created_at))
  const m = METRICS.find((x) => x.key === metric)!
  const chartData = ms.filter((x) => x[metric] != null).map((x) => ({ d: fmtDate(x.measured_on), v: x[metric] }))

  return (
    <div className="animate-in">
      {!readOnly && <ProgressTabs />}
      <PageHeader
        title={tr('Corpo & medidas')}
        subtitle={tr('Acompanhe a composição corporal — não só a balança')}
        right={!readOnly && <button className="btn btn-primary min-h-11 px-4 text-sm" onClick={() => setShowForm(true)}><Plus className="h-4 w-4" /> {tr('Registrar')}</button>}
      />

      {showForm && !readOnly && (
        <MeasurementForm
          onClose={() => setShowForm(false)}
          onSaved={(row) => { setData((d) => ({ ...d, measurements: [...d.measurements, row] })); setShowForm(false) }}
        />
      )}

      {ms.length === 0 ? (
        <Empty icon={<Camera className="h-7 w-7" />} title={tr('Nenhuma medida registrada')}>
          {readOnly ? tr('Nenhuma medida registrada ainda.') : tr('Registre peso, cintura, quadril e coxa. Sugestão: 1× por semana, pela manhã, em jejum.')}
        </Empty>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {METRICS.map((x) => {
              const w = comparison(ms, x.key, 7), mo = comparison(ms, x.key, 30)
              return (
                <button key={x.key} onClick={() => setMetric(x.key)} className={`card p-4 text-left transition ${metric === x.key ? 'border-violet-brand/60' : ''}`} aria-pressed={metric === x.key}>
                  <p className="text-[11px] tracking-wide text-mist-400 uppercase">{tr(x.label)}</p>
                  <p className="h-display mt-1 text-2xl font-semibold">{w ? `${fmtNum(w.latest)} ${x.unit}` : '—'}</p>
                  <p className="mt-1 text-xs text-mist-400">{tr('Semana:')} <Diff value={w?.diff} unit={x.unit} invert neutral={x.key !== 'weight_kg' && x.key !== 'waist_cm'} /></p>
                  <p className="text-xs text-mist-400">{tr('Mês:')} <Diff value={mo?.diff} unit={x.unit} invert neutral={x.key !== 'weight_kg' && x.key !== 'waist_cm'} /></p>
                </button>
              )
            })}
          </div>

          <div className="card mt-4 p-4">
            <div className="mb-3 flex gap-1 overflow-x-auto">
              {METRICS.map((x) => (
                <button key={x.key} onClick={() => setMetric(x.key)} className={`rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap ${metric === x.key ? 'bg-violet-brand text-white' : 'bg-ink-800 text-mist-300'}`}>{tr(x.label)}</button>
              ))}
            </div>
            {chartData.length > 0 ? (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ left: -14, right: 8, top: 8 }}>
                    <CartesianGrid stroke={chartTheme.grid} vertical={false} />
                    <XAxis dataKey="d" stroke={chartTheme.axis} fontSize={11} tickLine={false} />
                    <YAxis stroke={chartTheme.axis} fontSize={11} tickLine={false} domain={['dataMin - 1', 'dataMax + 1']} />
                    <Tooltip contentStyle={chartTheme.tooltip} formatter={(v) => [`${fmtNum(Number(v))} ${m.unit}`, m.label]} />
                    <Line type="monotone" dataKey="v" stroke="url(#bodyGrad)" strokeWidth={3} dot={{ r: 4, fill: '#f08cc0', strokeWidth: 0 }} />
                    <defs>
                      <linearGradient id="bodyGrad" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#a66cff" /><stop offset="1" stopColor="#f08cc0" /></linearGradient>
                    </defs>
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : <p className="py-10 text-center text-sm text-mist-400">{tr('Sem registros de')} {m.label.toLowerCase()}.</p>}
          </div>

          <Section title={tr('Histórico')}>
            <div className="space-y-2">
              {[...ms].reverse().map((x) => <MeasurementRow key={x.id} m={x} />)}
            </div>
          </Section>
        </>
      )}
    </div>
  )
}

function MeasurementRow({ m }: { m: BodyMeasurement }) {
  const { readOnly, setData } = useAthleteData()
  const [url, setUrl] = useState<string | null>(null)
  const [zoom, setZoom] = useState(false)
  useEffect(() => { if (m.photo_path) void signedPhotoUrl(m.photo_path).then(setUrl) }, [m.photo_path])
  return (
    <div className="card flex items-center gap-3 p-3">
      {m.photo_path ? (
        <button onClick={() => setZoom(true)} className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-ink-800" aria-label={tr('Ver foto')}>
          {url ? <img src={url} alt={tr('Foto de progresso')} className="h-full w-full object-cover" /> : <ImageIcon className="m-auto h-5 w-5 text-mist-400" />}
        </button>
      ) : (
        <div className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl bg-ink-800 text-center">
          <span className="text-sm leading-none font-semibold">{fmtDate(m.measured_on, { day: '2-digit' })}</span>
          <span className="text-[10px] text-mist-400 uppercase">{fmtDate(m.measured_on, { month: 'short' })}</span>
        </div>
      )}
      <div className="min-w-0 flex-1 text-sm">
        <p className="text-xs text-mist-400">{fmtDate(m.measured_on, { day: '2-digit', month: 'long', year: 'numeric' })}</p>
        <p className="mt-0.5">
          {[m.weight_kg != null && `${fmtNum(m.weight_kg)} kg`, m.waist_cm != null && tr('cintura {v}', { v: fmtNum(m.waist_cm) }), m.hip_cm != null && tr('quadril {v}', { v: fmtNum(m.hip_cm) }), m.thigh_cm != null && tr('coxa {v}', { v: fmtNum(m.thigh_cm) }), m.chest_cm != null && tr('peito {v}', { v: fmtNum(m.chest_cm) }), m.arm_cm != null && tr('braço {v}', { v: fmtNum(m.arm_cm) })].filter(Boolean).join(' · ')}
        </p>
        {m.notes && <p className="truncate text-xs text-mist-400">{m.notes}</p>}
      </div>
      {!readOnly && (
        <button
          className="flex h-10 w-10 items-center justify-center rounded-full text-mist-400 hover:bg-red-500/10 hover:text-red-300" aria-label={tr('Excluir medida')}
          onClick={async () => {
            if (!(await confirmDialog(tr('Excluir este registro?'), tr('Excluir')))) return
            await deleteMeasurement(m)
            setData((d) => ({ ...d, measurements: d.measurements.filter((x) => x.id !== m.id) }))
          }}
        ><Trash2 className="h-4 w-4" /></button>
      )}
      {zoom && url && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4" onClick={() => setZoom(false)}>
          <img src={url} alt={tr('Foto de progresso')} className="max-h-full max-w-full rounded-2xl" />
          <button className="absolute top-4 right-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/10" aria-label={tr('Fechar')}><X className="h-5 w-5" /></button>
        </div>
      )}
    </div>
  )
}

function MeasurementForm({ onClose, onSaved }: { onClose: () => void; onSaved: (m: BodyMeasurement) => void }) {
  const { data } = useAthleteData()
  const [f, setF] = useState({ measured_on: toISODate(new Date()), weight_kg: '', waist_cm: '', hip_cm: '', thigh_cm: '', chest_cm: '', arm_cm: '', notes: '' })
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const n = (s: string) => (s.trim() === '' ? null : Number(s.replace(',', '.')))

  async function submit(e: FormEvent) {
    e.preventDefault()
    const vals = { weight_kg: n(f.weight_kg), waist_cm: n(f.waist_cm), hip_cm: n(f.hip_cm), thigh_cm: n(f.thigh_cm), chest_cm: n(f.chest_cm), arm_cm: n(f.arm_cm) }
    if (Object.values(vals).every((v) => v == null) && !file) { setErr(tr('Preencha pelo menos uma medida ou adicione uma foto.')); return }
    if (Object.values(vals).some((v) => v != null && !Number.isFinite(v))) { setErr(tr('Use apenas números (ex.: 62,5).')); return }
    setBusy(true); setErr(null)
    try {
      const photo_path = file ? await uploadProgressPhoto(data!.athleteId, file) : null
      const row = await addMeasurement({ athlete_id: data!.athleteId, measured_on: f.measured_on, ...vals, photo_path, notes: f.notes.trim() })
      onSaved(row)
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      setErr(msg.includes('check constraint') ? tr('Algum valor está fora do intervalo esperado. Confira os números.') : msg)
      setBusy(false)
    }
  }

  const field = (k: Metric, label: string, unit: string) => (
    <div>
      <label className="label" htmlFor={k}>{label} ({unit})</label>
      <input id={k} inputMode="decimal" className="input" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value.replace(/[^\d.,]/g, '') })} placeholder="—" />
    </div>
  )

  return (
    <form onSubmit={submit} className="card mb-5 space-y-4 border-violet-brand/40 p-4 animate-in">
      <div className="flex items-center justify-between">
        <h2 className="h-display text-lg font-semibold">{tr('Nova medida')}</h2>
        <button type="button" onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-full bg-ink-800" aria-label={tr('Fechar')}><X className="h-4 w-4" /></button>
      </div>
      <div>
        <label className="label" htmlFor="measured_on">{tr('Data')}</label>
        <input id="measured_on" type="date" className="input" value={f.measured_on} max={toISODate(new Date())} onChange={(e) => setF({ ...f, measured_on: e.target.value })} required />
      </div>
      <div className="grid grid-cols-2 gap-3">
        {field('weight_kg', tr('Peso'), 'kg')}
        {field('waist_cm', tr('Cintura'), 'cm')}
        {field('hip_cm', tr('Quadril'), 'cm')}
        {field('thigh_cm', tr('Coxa'), 'cm')}
        {field('chest_cm', tr('Peito'), 'cm')}
        {field('arm_cm', tr('Braço'), 'cm')}
      </div>
      <div>
        <label className="label" htmlFor="photo">{tr('Foto de progresso (opcional, privada)')}</label>
        <input id="photo" type="file" accept="image/*" className="block w-full text-sm text-mist-300 file:mr-3 file:rounded-xl file:border-0 file:bg-ink-700 file:px-4 file:py-2.5 file:text-mist-100"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </div>
      <div>
        <label className="label" htmlFor="bm-notes">{tr('Observações')}</label>
        <input id="bm-notes" className="input" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder={tr('Ex.: medida pela manhã, em jejum')} />
      </div>
      <p className="text-xs text-mist-400">{tr('Dica: meça a cintura na altura do umbigo, o quadril na parte mais larga do glúteo e a coxa no ponto médio.')}</p>
      {err && <p className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-200">{err}</p>}
      <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'Salvando…' : 'Salvar medida'}</button>
    </form>
  )
}
