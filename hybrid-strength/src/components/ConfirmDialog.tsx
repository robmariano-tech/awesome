import { useEffect, useState } from 'react'
import { tr } from '../lib/i18n'

interface Req { message: string; okLabel: string; cancel: boolean; resolve: (v: boolean) => void }
let push: ((r: Req) => void) | null = null
const pending: Req[] = []

/** In-app replacement for window.confirm (blocked inside sandboxed pages). */
export function confirmDialog(message: string, okLabel = 'Confirmar'): Promise<boolean> {
  return new Promise((resolve) => {
    const r = { message, okLabel, cancel: true, resolve }
    if (push) push(r); else pending.push(r)
  })
}
/** In-app replacement for window.alert. */
export function alertDialog(message: string): Promise<void> {
  return new Promise((resolve) => {
    const r = { message, okLabel: 'OK', cancel: false, resolve: () => resolve() }
    if (push) push(r); else pending.push(r)
  })
}

export function ConfirmHost() {
  const [queue, setQueue] = useState<Req[]>([])
  useEffect(() => {
    push = (r) => setQueue((q) => [...q, r])
    if (pending.length) setQueue(pending.splice(0))
    return () => { push = null }
  }, [])
  const cur = queue[0]
  if (!cur) return null
  const done = (v: boolean) => { cur.resolve(v); setQueue((q) => q.slice(1)) }
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 p-4 sm:items-center" role="dialog" aria-modal="true">
      <div className="card w-full max-w-sm p-5 animate-in">
        <p className="text-[15px] leading-relaxed">{cur.message}</p>
        <div className="mt-5 flex gap-2">
          {cur.cancel && <button className="btn btn-ghost flex-1" onClick={() => done(false)}>{tr('Cancelar')}</button>}
          <button className="btn btn-primary flex-1" onClick={() => done(true)} autoFocus>{cur.okLabel}</button>
        </div>
      </div>
    </div>
  )
}
