import { Check, LayoutTemplate } from 'lucide-react'
import { useState } from 'react'
import { confirmDialog } from './ConfirmDialog'
import { applyProgramTemplate } from '../lib/api'
import { useAthleteData } from '../lib/AthleteDataContext'
import { tr } from '../lib/i18n'
import { PROGRAM_TEMPLATES, templateDescription, templateLevel, templateName, type ProgramTemplate } from '../lib/programTemplates'
import { exName } from '../lib/exerciseText'

export function sessionsBlockTemplate(msg: string) {
  return msg.includes('PROGRAM_HAS_SESSIONS')
    ? tr('Já há treinos registrados neste programa. Para mudar, edite os exercícios abaixo — o histórico fica salvo.')
    : msg
}

/** Coach: replace a client's plan with a ready-made program (only before the first workout). */
export function TemplatePicker() {
  const { data, reload } = useAthleteData()
  const d = data!
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const locked = !!d.program && d.sessions.some((s) => s.program_id === d.program!.id)
  const exById = (id: string) => d.exercises.find((e) => e.id === id)

  async function apply(t: ProgramTemplate) {
    if (!(await confirmDialog(tr('Trocar o programa por "{name}"? Os exercícios atuais serão substituídos.', { name: templateName(t) }), tr('Aplicar')))) return
    setBusy(t.id); setErr(null)
    try { await applyProgramTemplate(d.athleteId, t.id); await reload() }
    catch (e) { setErr(sessionsBlockTemplate(e instanceof Error ? e.message : String(e))) }
    finally { setBusy(null) }
  }

  return (
    <details className="card mb-4 p-4" open={!locked}>
      <summary className="flex cursor-pointer items-center gap-2 font-semibold"><LayoutTemplate className="h-5 w-5 text-pink-brand" />{tr('Modelos de programa')}{locked && <span className="ml-auto text-xs font-normal text-mist-400">{tr('já há treinos registrados')}</span>}</summary>
      <p className="mt-2 text-sm text-mist-400">
        {locked ? tr('Já há treinos registrados neste programa. Para mudar, edite os exercícios abaixo — o histórico fica salvo.') : tr('Escolha um programa pronto de 8 ou 12 semanas. Depois você ainda pode editar cada exercício.')}
      </p>
      {err && <p className="mt-2 rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-200" role="alert">{err}</p>}
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        {PROGRAM_TEMPLATES.map((t) => {
          const current = d.program?.name.startsWith(t.name) ?? false
          return (
            <div key={t.id} className={`rounded-2xl border p-4 ${current ? 'border-pink-brand/60 bg-pink-brand/5' : 'border-ink-700 bg-ink-900/40'}`} data-testid={`template-${t.id}`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{templateName(t)}</p>
                  <p className="text-xs text-mist-400">{templateLevel(t)} · {tr('{w} semanas', { w: t.weeks })} · {tr('{n} treinos/semana', { n: t.days.length })}</p>
                </div>
                {current && <span className="chip flex items-center gap-1 text-xs"><Check className="h-3.5 w-3.5" />{tr('Atual')}</span>}
              </div>
              <p className="mt-2 text-sm text-mist-300">{templateDescription(t)}</p>
              <button type="button" className="mt-2 text-xs text-violet-brand" onClick={() => setOpen(open === t.id ? null : t.id)}>
                {open === t.id ? tr('Ocultar treinos') : tr('Ver treinos')}
              </button>
              {open === t.id && (
                <ul className="mt-2 space-y-2 text-xs text-mist-300">
                  {t.days.map((day) => (
                    <li key={day.code}><b className="text-white">{tr(day.name)}</b> · {tr(day.focus)}<br />
                      {day.exercises.map((x) => { const e = exById(x.slug); return `${e ? exName(e) : x.slug} ${x.sets}×${x.reps_min === x.reps_max ? x.reps_min : `${x.reps_min}–${x.reps_max}`}` }).join(' · ')}
                    </li>
                  ))}
                </ul>
              )}
              {!locked && !current && (
                <button className="btn btn-ghost mt-3 min-h-9 w-full text-sm" disabled={!!busy} onClick={() => void apply(t)}>
                  {busy === t.id ? tr('Aguarde…') : tr('Aplicar este programa')}
                </button>
              )}
            </div>
          )
        })}
      </div>
    </details>
  )
}
