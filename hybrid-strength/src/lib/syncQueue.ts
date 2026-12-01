// Write-behind queue for workout entries.
// Every edit is stored here first (survives refresh / closing the app / no signal),
// then pushed to Supabase. The database remains the source of truth; this only
// buffers writes that have not been confirmed yet.
import { upsertFeedback, upsertSet } from './api'
import { store } from './storage'
import type { ExerciseFeedback, SetRecord } from './types'

const KEY = 'hs.pendingWrites.v1'

type SetWrite = { kind: 'set'; key: string; row: Omit<SetRecord, 'id'> }
type FbWrite = { kind: 'fb'; key: string; row: Omit<ExerciseFeedback, 'id'> }
export type PendingWrite = SetWrite | FbWrite

type Listener = (state: SyncState) => void
export interface SyncState { pending: number; syncing: boolean; error: string | null; lastSyncedAt: number | null }

let state: SyncState = { pending: 0, syncing: false, error: null, lastSyncedAt: null }
const listeners = new Set<Listener>()

/** Rows confirmed by the server — screens merge them into their in-memory data. */
export type Synced = { kind: 'set'; row: SetRecord } | { kind: 'fb'; row: ExerciseFeedback }
const syncedListeners = new Set<(s: Synced) => void>()
export function onSynced(l: (s: Synced) => void): () => void {
  syncedListeners.add(l)
  return () => { syncedListeners.delete(l) }
}

function read(): Record<string, PendingWrite> {
  try { return JSON.parse(store.get(KEY) || '{}') } catch { return {} }
}
function write(m: Record<string, PendingWrite>) {
  store.set(KEY, JSON.stringify(m))
}
function emit(patch: Partial<SyncState>) {
  state = { ...state, ...patch, pending: Object.keys(read()).length }
  listeners.forEach((l) => l(state))
}

export function subscribeSync(l: Listener): () => void {
  listeners.add(l)
  l({ ...state, pending: Object.keys(read()).length })
  return () => { listeners.delete(l) }
}

export const setKey = (r: Pick<SetRecord, 'session_id' | 'program_exercise_id' | 'set_number'>) =>
  `set:${r.session_id}:${r.program_exercise_id}:${r.set_number}`
export const fbKey = (r: Pick<ExerciseFeedback, 'session_id' | 'program_exercise_id'>) =>
  `fb:${r.session_id}:${r.program_exercise_id}`

/** Pending (unsynced) writes for one session — merged over server data on load. */
export function pendingForSession(sessionId: string): PendingWrite[] {
  return Object.values(read()).filter((w) => w.row.session_id === sessionId)
}

export function enqueue(w: PendingWrite) {
  const m = read()
  m[w.key] = w
  write(m)
  emit({})
  scheduleFlush()
}

let timer: ReturnType<typeof setTimeout> | null = null
export function scheduleFlush(delay = 600) {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => { void flush() }, delay)
}

let flushing: Promise<void> | null = null
export function flush(): Promise<void> {
  if (flushing) return flushing
  flushing = (async () => {
    const m = read()
    const items = Object.values(m)
    if (!items.length) { emit({ syncing: false, error: null }); return }
    emit({ syncing: true })
    let error: string | null = null
    for (const w of items) {
      try {
        const saved: Synced = w.kind === 'set' ? { kind: 'set', row: await upsertSet(w.row) } : { kind: 'fb', row: await upsertFeedback(w.row) }
        syncedListeners.forEach((l) => l(saved))
        const cur = read()
        // Only drop it if it was not edited again meanwhile
        if (JSON.stringify(cur[w.key]) === JSON.stringify(w)) { delete cur[w.key]; write(cur) }
      } catch (e) {
        error = e instanceof Error ? e.message : String(e)
        break
      }
    }
    emit({ syncing: false, error, lastSyncedAt: error ? state.lastSyncedAt : Date.now() })
    if (error) scheduleFlush(5000)
  })().finally(() => { flushing = null })
  return flushing
}

/** Drop queued writes of a deleted session. */
export function dropSession(sessionId: string) {
  const m = read()
  for (const k of Object.keys(m)) if (m[k].row.session_id === sessionId) delete m[k]
  write(m)
  emit({})
}

export function hasPending(): boolean {
  return Object.keys(read()).length > 0
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => scheduleFlush(100))
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') scheduleFlush(100) })
}
