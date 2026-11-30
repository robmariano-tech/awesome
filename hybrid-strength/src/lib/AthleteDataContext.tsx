import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { loadAthleteData } from './api'
import { currentWeek, phaseForWeek } from './progression'
import type { AthleteData, Exercise, ProgramExercise, ProgramPhase } from './types'

interface Ctx {
  data: AthleteData | null
  loading: boolean
  error: string | null
  reload: () => Promise<void>
  setData: (fn: (d: AthleteData) => AthleteData) => void
  week: number
  phase: ProgramPhase | undefined
  exerciseById: (id: string) => Exercise | undefined
  pesForDay: (dayId: string) => ProgramExercise[]
  readOnly: boolean
  /** '' for the athlete app, '/coach/atleta/<id>' inside the coach area */
  base: string
}

const C = createContext<Ctx | null>(null)

export function AthleteDataProvider({ athleteId, readOnly = false, base = '', initialData, children }: { athleteId: string; readOnly?: boolean; base?: string; initialData?: AthleteData; children: ReactNode }) {
  const [data, setDataState] = useState<AthleteData | null>(initialData ?? null)
  const [loading, setLoading] = useState(!initialData)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    if (initialData) return
    try {
      setError(null)
      setDataState(await loadAthleteData(athleteId))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [athleteId, initialData])

  useEffect(() => { if (initialData) return; setLoading(true); void reload() }, [reload, initialData])

  const setData = useCallback((fn: (d: AthleteData) => AthleteData) => {
    setDataState((d) => (d ? fn(d) : d))
  }, [])

  const value = useMemo<Ctx>(() => {
    const week = data?.program ? currentWeek(data.program) : 1
    const exMap = new Map((data?.exercises ?? []).map((e) => [e.id, e]))
    return {
      data, loading, error, reload, setData, readOnly, base,
      week,
      phase: phaseForWeek(week, data?.phases ?? []),
      exerciseById: (id) => exMap.get(id),
      pesForDay: (dayId) => (data?.programExercises ?? []).filter((p) => p.day_id === dayId).sort((a, b) => a.position - b.position),
    }
  }, [data, loading, error, reload, setData, readOnly, base])

  return <C.Provider value={value}>{children}</C.Provider>
}

export function useAthleteData(): Ctx {
  const c = useContext(C)
  if (!c) throw new Error('useAthleteData outside provider')
  return c
}
