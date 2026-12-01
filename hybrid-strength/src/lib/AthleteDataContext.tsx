import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { loadAthleteData } from './api'
import { onSynced } from './syncQueue'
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

  // keep in-memory workout data in step with what the server confirmed, so leaving the workout
  // screen and coming back shows every saved set (without reloading the app)
  useEffect(() => onSynced((ev) => {
    setDataState((d) => {
      if (!d || ev.row.athlete_id !== d.athleteId) return d
      if (ev.kind === 'set') {
        const r = ev.row
        const i = d.sets.findIndex((s) => s.session_id === r.session_id && s.program_exercise_id === r.program_exercise_id && s.set_number === r.set_number)
        return { ...d, sets: i >= 0 ? d.sets.map((s, j) => (j === i ? r : s)) : [...d.sets, r] }
      }
      const f = ev.row
      const i = d.feedback.findIndex((x) => x.session_id === f.session_id && x.program_exercise_id === f.program_exercise_id)
      return { ...d, feedback: i >= 0 ? d.feedback.map((x, j) => (j === i ? f : x)) : [...d.feedback, f] }
    })
  }), [])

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
