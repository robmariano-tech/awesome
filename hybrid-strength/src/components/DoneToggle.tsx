import { CheckCircle2, Circle, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { canMarkDone, markDayDone, unmarkDayDone } from '../lib/api'
import { useAthleteData } from '../lib/AthleteDataContext'
import { tr } from '../lib/i18n'
import type { ProgramDay } from '../lib/types'
import { alertDialog, confirmDialog } from './ConfirmDialog'

/**
 * Round button that ticks a workout of the week as done (or undoes the tick).
 * Undo is only offered when no set was logged, so recorded training is never lost.
 */
export function DoneToggle({ day, week, size = 'md', fallback }: { day: ProgramDay; week: number; size?: 'md' | 'lg'; fallback?: React.ReactNode }) {
  const { data, setData } = useAthleteData()
  const [busy, setBusy] = useState(false)
  if (!data) return null
  const session = data.sessions.find((s) => s.program_day_id === day.id && s.week_number === week && s.status === 'completed')
  const icon = size === 'lg' ? 'h-6 w-6' : 'h-5 w-5'
  if (!canMarkDone) return <>{fallback ?? (session ? <CheckCircle2 className={`${icon} text-ok`} /> : <Circle className={`${icon} text-mist-400`} />)}</>
  const name = tr(day.name)

  async function toggle() {
    if (busy || !data) return
    if (session) {
      if (data.sets.some((r) => r.session_id === session.id)) {
        await alertDialog(tr('Este treino tem séries registradas e não pode ser desmarcado.'))
        return
      }
      if (!(await confirmDialog(tr('Desmarcar “{name}” como feito?', { name }), tr('Desmarcar')))) return
      setBusy(true)
      try {
        await unmarkDayDone(session.id)
        setData((d) => ({ ...d, sessions: d.sessions.filter((s) => s.id !== session.id) }))
      } catch (e) {
        await alertDialog(e instanceof Error ? e.message : String(e))
      } finally { setBusy(false) }
      return
    }
    setBusy(true)
    try {
      const s = await markDayDone({ athleteId: data.athleteId, dayId: day.id, week })
      setData((d) => ({ ...d, sessions: [...d.sessions.filter((x) => x.id !== s.id), s] }))
    } catch (e) {
      await alertDialog(e instanceof Error ? e.message : String(e))
    } finally { setBusy(false) }
  }

  const box = size === 'lg' ? 'h-12 w-12 rounded-2xl' : 'h-10 w-10 rounded-xl'
  return (
    <button
      type="button"
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); void toggle() }}
      disabled={busy}
      aria-pressed={!!session}
      aria-label={session ? tr('{name}: feito. Toque para desmarcar', { name }) : tr('Marcar {name} como feito', { name })}
      data-testid="done-toggle"
      className={`flex shrink-0 items-center justify-center border transition active:scale-95 ${box} ${session ? 'border-ok/40 bg-ok/15 text-ok' : 'border-ink-600 bg-black/20 text-mist-400 hover:border-violet-brand/60 hover:text-violet-brand'}`}
    >
      {busy ? <Loader2 className={`${icon} animate-spin`} /> : session ? <CheckCircle2 className={icon} /> : <Circle className={icon} />}
    </button>
  )
}
