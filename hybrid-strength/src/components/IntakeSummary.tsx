import { AlertTriangle, ClipboardCheck, ClipboardList, ShieldAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { applyProgramTemplate, canUseIntake, canUseTemplates, getIntake } from '../lib/api'
import { useAthleteData } from '../lib/AthleteDataContext'
import { tr } from '../lib/i18n'
import {
  ACTIVITY_LABEL, EQUIPMENT, EXPERIENCE_LABEL, HEALTH_QUESTIONS, INJURY_AREAS, PLACE_LABEL, intakeFlags, recommendTemplate, type IntakeRecord,
} from '../lib/intake'
import { templateById, templateName } from '../lib/programTemplates'
import { GOALS } from '../pages/Profile'
import { confirmDialog } from './ConfirmDialog'
import { fmtDate } from './ui'
import { sessionsBlockTemplate } from './TemplatePicker'

const yes = (v: string | null) => (v === 'yes' ? tr('Sim') : v === 'no' ? tr('Não') : '—')

/** Coach: the client's initial questionnaire — health flags, goals, key answers and a suggested program. */
export function IntakeSummary() {
  const { data, reload } = useAthleteData()
  const d = data!
  const [rec, setRec] = useState<IntakeRecord | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => { if (canUseIntake) getIntake(d.athleteId).then(setRec).catch(() => setRec(null)) }, [d.athleteId])
  if (!canUseIntake || rec === undefined) return null
  if (rec === null) {
    return (
      <div className="card flex items-center gap-3 p-4" data-testid="intake-missing">
        <ClipboardList className="h-5 w-5 text-mist-400" />
        <p className="text-sm text-mist-300">{tr('Questionário inicial ainda não respondido. Ele aparece automaticamente no próximo acesso ao app.')}</p>
      </div>
    )
  }
  const a = rec.answers
  const flags = intakeFlags(a)
  const tpl = templateById(recommendTemplate(a))
  const current = !!tpl && !!d.program && d.program.name.startsWith(tpl.name)
  const label = (list: [string, string][], k: string) => tr(list.find(([x]) => x === k)?.[1] ?? k)

  return (
    <div className="card p-4 space-y-3" data-testid="intake-summary">
      <p className="flex items-center gap-2 text-xs font-semibold tracking-wide text-mist-400 uppercase"><ClipboardCheck className="h-4 w-4 text-pink-brand" />{tr('Questionário inicial')} · {fmtDate(rec.updated_at, { day: '2-digit', month: 'short' })}</p>

      {flags.length > 0 ? (
        <ul className="space-y-1.5">
          {flags.map((f) => (
            <li key={f.text} className={`flex gap-2 rounded-xl px-3 py-2 text-sm ${f.level === 'risk' ? 'border border-red-400/40 bg-red-500/10 text-red-100' : 'border border-warn/30 bg-warn/10'}`}>
              {f.level === 'risk' ? <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-300" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn" />}{f.text}
            </li>
          ))}
          {flags.some((f) => f.level === 'risk') && <li className="text-xs text-red-200">{tr('Recomendado: liberação médica antes de treinos intensos.')}</li>}
        </ul>
      ) : <p className="text-sm text-ok">{tr('Sem alertas de saúde.')}</p>}

      <div className="grid gap-2 text-sm md:grid-cols-2">
        <p><span className="text-mist-400">{tr('Meta 1 mês')}:</span> {a.goal_1m}</p>
        <p><span className="text-mist-400">{tr('Meta 3 meses')}:</span> {a.goal_3m}</p>
        <p><span className="text-mist-400">{tr('Objetivo')}:</span> {a.goal_type ? tr(GOALS.find(([k]) => k === a.goal_type)?.[1] ?? '') : '—'}{a.motivation ? ` · ${tr('motivação')} ${a.motivation}/10` : ''}</p>
        <p><span className="text-mist-400">{tr('Experiência')}:</span> {a.experience ? tr(EXPERIENCE_LABEL[a.experience]) : '—'}</p>
        <p><span className="text-mist-400">{tr('Disponibilidade')}:</span> {a.days_per_week ?? '—'} {tr('dias/semana')}{a.session_minutes ? ` · ${a.session_minutes} min` : ''}</p>
        <p><span className="text-mist-400">{tr('Local')}:</span> {a.place ? tr(PLACE_LABEL[a.place]) : '—'}{a.equipment.length ? ` (${a.equipment.map((k) => label(EQUIPMENT, k)).join(', ')})` : ''}</p>
      </div>

      {tpl && canUseTemplates && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-violet-brand/10 px-3 py-2 text-sm">
          <span className="flex-1">{tr('Programa sugerido pelas respostas')}: <b>{templateName(tpl)}</b></span>
          {current ? <span className="chip text-xs">{tr('Atual')}</span> : (
            <button className="btn btn-ghost min-h-9 px-3 text-xs" disabled={busy} onClick={async () => {
              if (!(await confirmDialog(tr('Aplicar "{name}" para este cliente?', { name: templateName(tpl) }), tr('Aplicar')))) return
              setBusy(true); setMsg(null)
              try { await applyProgramTemplate(d.athleteId, tpl.id); await reload(); setMsg(tr('✓ Novo plano aplicado: {name}', { name: templateName(tpl) })) } catch (e) { setMsg(sessionsBlockTemplate((e as Error).message)) } finally { setBusy(false) }
            }}>{tr('Aplicar')}</button>
          )}
        </div>
      )}
      {msg && <p className="text-sm text-ok" role="status">{msg}</p>}

      <details className="text-sm">
        <summary className="cursor-pointer text-violet-brand">{tr('Ver todas as respostas')}</summary>
        <dl className="mt-2 grid gap-x-4 gap-y-1.5 md:grid-cols-2">
          <Row k={tr('Idade / altura / peso')} v={`${a.age ?? '—'} · ${a.height_cm ?? '—'} cm · ${a.weight_kg ?? '—'} kg`} />
          <Row k={tr('Rotina')} v={a.activity ? tr(ACTIVITY_LABEL[a.activity]) : '—'} />
          <Row k={tr('Sono / estresse')} v={`${a.sleep_hours ?? '—'} h · ${a.stress ?? '—'}/5`} />
          {HEALTH_QUESTIONS.map((q) => <Row key={q.key} k={tr(q.q)} v={`${yes(a[q.key])}${q.detail && a[q.detail] ? ` — ${a[q.detail]}` : ''}${q.key === 'injuries' && a.injuries === 'yes' ? ` — ${a.injury_areas.map((x) => label(INJURY_AREAS, x)).join(', ')}${a.injury_detail ? `: ${a.injury_detail}` : ''}` : ''}`} />)}
          <Row k={tr('Gosta de')} v={a.likes || '—'} />
          <Row k={tr('Não gosta / não consegue')} v={a.dislikes || '—'} />
          <Row k={tr('Outras atividades')} v={a.other_sports || '—'} />
          <Row k={tr('Refeições / água')} v={`${a.meals_per_day ?? '—'} · ${a.water_liters ?? '—'} L`} />
          <Row k={tr('Alimentação')} v={a.diet_notes || '—'} />
          <Row k={tr('Observações')} v={a.notes || '—'} />
        </dl>
      </details>
    </div>
  )
}

function Row({ k, v }: { k: string; v: string }) {
  return <div><dt className="text-xs text-mist-400">{k}</dt><dd>{v}</dd></div>
}
