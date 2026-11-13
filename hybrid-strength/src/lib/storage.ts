// localStorage that never throws (sandboxed frames may block it) — falls back to memory.
const mem = new Map<string, string>()
export const store = {
  get(k: string): string | null {
    try { return window.localStorage.getItem(k) } catch { return mem.get(k) ?? null }
  },
  set(k: string, v: string): void {
    try { window.localStorage.setItem(k, v) } catch { mem.set(k, v) }
  },
}
export const IS_ARTIFACT = import.meta.env.MODE === 'artifact'
