import { Minus, Pause, Play, Plus, Timer, X } from 'lucide-react'
import { store } from '../lib/storage'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { tr } from '../lib/i18n'

interface TimerState { endsAt: number | null; total: number; label: string; pausedLeft: number | null }
interface TimerCtx {
  start: (seconds: number, label?: string) => void
  stop: () => void
  state: TimerState
}

const KEY = 'hs.restTimer.v1'
const C = createContext<TimerCtx | null>(null)

function beep() {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new AC()
    ;[0, 0.25, 0.5].forEach((t) => {
      const o = ctx.createOscillator(), g = ctx.createGain()
      o.frequency.value = 880
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t)
      g.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + t + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.18)
      o.connect(g).connect(ctx.destination)
      o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.2)
    })
  } catch { /* audio not available */ }
  try { navigator.vibrate?.([200, 100, 200]) } catch { /* ignore */ }
}

export function RestTimerProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<TimerState>(() => {
    try {
      const s = JSON.parse(store.get(KEY) || 'null') as TimerState | null
      if (s && (s.pausedLeft != null || (s.endsAt && s.endsAt > Date.now()))) return s
    } catch { /* ignore */ }
    return { endsAt: null, total: 0, label: '', pausedLeft: null }
  })
  useEffect(() => { store.set(KEY, JSON.stringify(state)) }, [state])

  const start = useCallback((seconds: number, label = tr('Descanso')) => {
    setState({ endsAt: Date.now() + seconds * 1000, total: seconds, label, pausedLeft: null })
  }, [])
  const stop = useCallback(() => setState({ endsAt: null, total: 0, label: '', pausedLeft: null }), [])

  return (
    <C.Provider value={{ start, stop, state }}>
      {children}
      <RestTimerBar state={state} setState={setState} stop={stop} />
    </C.Provider>
  )
}

export function useRestTimer(): TimerCtx {
  const c = useContext(C)
  if (!c) throw new Error(tr('useRestTimer outside provider'))
  return c
}

function RestTimerBar({ state, setState, stop }: { state: TimerState; setState: (s: TimerState) => void; stop: () => void }) {
  const [now, setNow] = useState(Date.now())
  const fired = useRef<number | null>(null)
  const active = state.endsAt != null || state.pausedLeft != null

  useEffect(() => {
    if (!active) return
    const t = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(t)
  }, [active])

  const left = state.pausedLeft != null ? state.pausedLeft : state.endsAt ? Math.max(0, Math.ceil((state.endsAt - now) / 1000)) : 0

  useEffect(() => {
    if (state.endsAt && left === 0 && fired.current !== state.endsAt) {
      fired.current = state.endsAt
      beep()
    }
  }, [left, state.endsAt])

  if (!active) return null
  const done = left === 0 && state.pausedLeft == null
  const pct = state.total ? 1 - left / state.total : 1
  const mm = Math.floor(left / 60), ss = String(left % 60).padStart(2, '0')
  const adjust = (d: number) => {
    if (state.pausedLeft != null) setState({ ...state, pausedLeft: Math.max(0, state.pausedLeft + d), total: Math.max(state.total, state.pausedLeft + d) })
    else if (state.endsAt) {
      const ends = Math.max(Date.now(), state.endsAt + d * 1000)
      setState({ ...state, endsAt: ends, total: Math.max(state.total, Math.ceil((ends - Date.now()) / 1000)) })
    }
  }

  return (
    <div className="no-print fixed inset-x-0 bottom-[76px] z-40 px-3 safe-bottom md:bottom-4" role="timer" aria-live="polite">
      <div className={`mx-auto max-w-xl overflow-hidden rounded-3xl border shadow-2xl backdrop-blur-xl ${done ? 'border-ok/50 bg-emerald-950/90' : 'border-violet-brand/40 bg-ink-850/95'}`}>
        <div className="h-1 bg-ink-700">
          <div className="h-full bg-gradient-to-r from-violet-brand to-pink-brand transition-[width] duration-300" style={{ width: `${pct * 100}%` }} />
        </div>
        <div className="flex items-center gap-3 px-4 py-3">
          <Timer className={`h-5 w-5 shrink-0 ${done ? 'text-ok' : 'text-violet-brand'}`} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs text-mist-400">{done ? tr('Descanso concluído — próxima série!') : state.label}</div>
            <div className="h-display text-2xl font-semibold tabular-nums">{mm}:{ss}</div>
          </div>
          {!done && (
            <>
              <button className="flex h-10 w-10 items-center justify-center rounded-full bg-ink-700 text-mist-100" onClick={() => adjust(-15)} aria-label={tr('Menos 15 segundos')}><Minus className="h-4 w-4" /></button>
              <button className="flex h-10 w-10 items-center justify-center rounded-full bg-ink-700 text-mist-100" onClick={() => adjust(15)} aria-label={tr('Mais 15 segundos')}><Plus className="h-4 w-4" /></button>
              <button
                className="flex h-10 w-10 items-center justify-center rounded-full bg-ink-700 text-mist-100"
                aria-label={state.pausedLeft != null ? tr('Continuar') : 'Pausar'}
                onClick={() => state.pausedLeft != null
                  ? setState({ ...state, endsAt: Date.now() + state.pausedLeft * 1000, pausedLeft: null })
                  : setState({ ...state, pausedLeft: left, endsAt: null })}
              >
                {state.pausedLeft != null ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              </button>
            </>
          )}
          <button className="flex h-10 w-10 items-center justify-center rounded-full bg-ink-700 text-mist-100" onClick={stop} aria-label={tr('Fechar cronômetro')}><X className="h-4 w-4" /></button>
        </div>
      </div>
    </div>
  )
}
