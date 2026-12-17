import { CheckCircle2, LayoutList } from 'lucide-react'
import { useEffect, useState } from 'react'
import { canStandardize, loadExercises, standardizePlans } from '../lib/api'
import { exName } from '../lib/exerciseText'
import { tr } from '../lib/i18n'
import type { Exercise, StandardizeReport } from '../lib/types'

/** Preview for the coach home, loaded together with the client list (no layout jump). */
export function loadStandardizePreview(): Promise<StandardizeReport[] | null> {
  return canStandardize ? standardizePlans(true).catch(() => null) : Promise.resolve(null)
}

/**
 * Coach card: every client's active plan must follow the HYBRID standard —
 * 8 exercises per workout (mobility + 6 strength + 15 min cardio).
 * Shows a preview first; nothing changes until the coach taps "apply".
 */
export function StandardizePlans({ initial }: { initial: StandardizeReport[] | null }) {
  const [report, setReport] = useState<StandardizeReport[] | null>(initial)
  const [names, setNames] = useState<Map<string, Exercise>>(new Map())
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [applied, setApplied] = useState(false)

  useEffect(() => {
    if (!canStandardize) return
    loadExercises().then((xs) => setNames(new Map(xs.map((x) => [x.id, x])))).catch(() => {})
  }, [])

  if (!canStandardize || !report) return null
  const name = (id: string) => { const e = names.get(id); return e ? exName(e) : id }
  const todo = (report ?? []).filter((r) => r.status === 'pending' || r.status === 'in_progress')
  const updated = (report ?? []).filter((r) => r.status === 'updated')
  const busyNow = (report ?? []).filter((r) => r.status === 'in_progress')

  async function apply() {
    setBusy(true); setErr(null)
    try { setReport(await standardizePlans(false)); setApplied(true) } catch (e) { setErr(String((e as Error)?.message ?? e)) } finally { setBusy(false) }
  }

  if (!todo.length && !applied) {
    return (
      <p className="mb-4 flex items-center gap-2 text-xs text-mist-300" data-testid="standard-ok">
        <CheckCircle2 className="h-4 w-4 text-ok" /> {tr('Todos os planos seguem o padrão HYBRID: 8 exercícios por treino.')}
      </p>
    )
  }
  return (
    <div className="card-glow mb-4 p-5" data-testid="standardize-card">
      <div className="flex items-center gap-2"><LayoutList className="h-5 w-5 text-pink-brand" /><p className="h-display text-lg font-semibold">{tr('Padrão HYBRID: 8 exercícios')}</p></div>
      <p className="mt-2 text-sm text-mist-300">{tr('Cada treino: 1 de mobilidade e ativação, 6 do bloco principal (força / objetivo) e 15 minutos de cardio no final.')}</p>
      {err && <p className="mt-2 text-sm text-red-200">{err}</p>}
      {applied ? (
        <div className="mt-3 space-y-1 text-sm" data-testid="standardize-done">
          <p className="text-ok">{tr('{n} plano(s) atualizados.', { n: updated.length })}</p>
          {busyNow.map((r) => <p key={r.athleteId} className="text-warn">{tr('{name}: treino em andamento — tente de novo depois que terminar.', { name: r.name })}</p>)}
        </div>
      ) : (
        <>
          <p className="mt-3 text-sm">{tr('{n} cliente(s) com treinos fora do padrão.', { n: todo.length })}</p>
          <button className="mt-1 text-xs text-violet-brand underline" onClick={() => setOpen(!open)} data-testid="standardize-details">{open ? tr('Ocultar detalhes') : tr('Ver o que muda')}</button>
          {open && (
            <div className="mt-2 space-y-3 text-xs">
              {todo.map((r) => (
                <div key={r.athleteId}>
                  <p className="font-semibold text-white">{r.name} <span className="font-normal text-mist-400">· {r.program}</span></p>
                  {r.status === 'in_progress' && <p className="text-warn">{tr('Treino em andamento — será atualizado depois que terminar.')}</p>}
                  {r.days.map((d) => (
                    <p key={d.dayId} className="text-mist-300">
                      {d.name}: {tr('{before} → 8 exercícios', { before: d.before })}
                      {d.add.length > 0 && <> · <span className="text-ok">+ {d.add.map(name).join(', ')}</span></>}
                      {d.remove.length > 0 && <> · <span className="text-warn">− {d.remove.map(name).join(', ')}</span></>}
                    </p>
                  ))}
                </div>
              ))}
              <p className="text-mist-400">{tr('Cargas, semana atual e histórico são mantidos. Exercícios retirados que já tinham séries registradas continuam no histórico.')}</p>
            </div>
          )}
          <button className="btn btn-primary mt-4 w-full" disabled={busy} onClick={apply} data-testid="standardize-apply">
            {busy ? tr('Atualizando…') : tr('Aplicar a todos os clientes')}
          </button>
        </>
      )}
    </div>
  )
}
