import { CalendarHeart } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { canUseCycle, getCycle } from '../lib/api'
import { cycleStatus, guideFor, isHormonal, type CycleData } from '../lib/cycle'
import { tr } from '../lib/i18n'
import { fmtDate } from './ui'

/** Cycle data of one person (null when not tracking / not shared). */
export function useCycle(athleteId: string | undefined): CycleData | null | undefined {
  const [cd, setCd] = useState<CycleData | null | undefined>(canUseCycle ? undefined : null)
  useEffect(() => {
    if (!canUseCycle || !athleteId) return
    getCycle(athleteId).then(setCd).catch(() => setCd(null))
  }, [athleteId])
  return cd
}

/** Home: current phase + tip (only for people who track their cycle). */
export function CycleHomeCard({ athleteId }: { athleteId: string }) {
  const cd = useCycle(athleteId)
  if (!cd?.settings.tracking) return null
  const st = cycleStatus(cd)
  const g = st ? guideFor(st.phase) : null
  return (
    <Link to="/ciclo" className="card flex items-center gap-3 p-4" data-testid="cycle-home">
      <span className="text-2xl" aria-hidden>{g?.emoji ?? '🩸'}</span>
      <div className="flex-1">
        <p className="text-xs text-mist-400">{tr('Ciclo menstrual')}{st ? ` · ${tr('dia {d}', { d: st.day })}` : ''}</p>
        <p className="font-semibold">{g ? `${tr('Fase')} ${tr(g.name).toLowerCase()}` : tr('Registre sua menstruação')}</p>
        {g && <p className="text-sm text-mist-300">{tr(g.short)}</p>}
      </div>
    </Link>
  )
}

/** Coach: the client's current phase and what it means for training (if shared). */
export function CycleCoachCard({ athleteId }: { athleteId: string }) {
  const cd = useCycle(athleteId)
  if (!cd?.settings.tracking) return null
  const st = cycleStatus(cd)
  const g = st ? guideFor(st.phase) : null
  return (
    <div className="card p-4" data-testid="cycle-coach">
      <p className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wide text-mist-400 uppercase"><CalendarHeart className="h-4 w-4 text-pink-brand" />{tr('Ciclo menstrual')}</p>
      {g && st ? (
        <>
          <p className="font-semibold">{g.emoji} {tr('Fase')} {tr(g.name).toLowerCase()} · {tr('dia {d} de ~{n}', { d: st.day, n: st.length })}{st.latePhase ? ` · ${tr('TPM')}` : ''}</p>
          <p className="text-sm text-mist-300">{tr(g.coach)}</p>
          <p className="mt-1 text-xs text-mist-400">{st.late ? tr('Menstruação atrasada em relação à média.') : tr('Próxima menstruação prevista: {date}', { date: fmtDate(st.nextPeriod, { day: '2-digit', month: 'short' }) })}
            {isHormonal(cd.settings.contraception) ? ` · ${tr('usa método hormonal')}` : ''}</p>
        </>
      ) : <p className="text-sm text-mist-400">{tr('Acompanha o ciclo, mas ainda não registrou a menstruação.')}</p>}
    </div>
  )
}
