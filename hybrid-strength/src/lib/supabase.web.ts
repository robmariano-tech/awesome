// Self-hosted web version (Higgsfield / Cloudflare): the same `supabase.auth`
// surface the auth screens use, backed by the app's own /api/auth/* endpoints
// (HttpOnly session cookie — no keys in the browser).

export const isConfigured = true

interface WebUser { id: string; email: string; must_change?: boolean }
interface WebSession { user: WebUser }
type AuthEvent = 'SIGNED_IN' | 'SIGNED_OUT' | 'USER_UPDATED' | 'PASSWORD_RECOVERY'
type Listener = (event: AuthEvent, session: WebSession | null) => void

const listeners = new Set<Listener>()
let current: WebSession | null = null
const emit = (e: AuthEvent, s: WebSession | null) => { for (const l of listeners) l(e, s) }

export async function apiFetch(path: string, body?: unknown): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  const res = await fetch(`/api/${path}`, body === undefined
    ? { credentials: 'same-origin' }
    : { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-hs': '1' }, body: JSON.stringify(body) })
  let data: Record<string, unknown> = {}
  try { data = await res.json() } catch { /* empty */ }
  return { ok: res.ok, status: res.status, data }
}

const err = (data: Record<string, unknown>) => new Error(String(data.error ?? 'Erro de conexão'))

function afterSignIn(user: WebUser) {
  current = { user }
  // a temporary password (set by the coach) must be replaced right away
  setTimeout(() => {
    emit('SIGNED_IN', current)
    if (user.must_change) emit('PASSWORD_RECOVERY', current)
  }, 0)
  return current
}

export const supabase = {
  auth: {
    async getSession() {
      try {
        const r = await apiFetch('auth/session')
        const user = r.data.user as WebUser | null
        current = user ? { user } : null
        if (user?.must_change) setTimeout(() => emit('PASSWORD_RECOVERY', current), 0)
      } catch { /* offline: keep whatever we had */ }
      return { data: { session: current }, error: null }
    },
    onAuthStateChange(cb: Listener) {
      listeners.add(cb)
      return { data: { subscription: { unsubscribe: () => { listeners.delete(cb) } } } }
    },
    async signInWithPassword({ email, password }: { email: string; password: string }) {
      const r = await apiFetch('auth/login', { email, password })
      if (!r.ok) return { data: { session: null, user: null }, error: err(r.data) }
      const s = afterSignIn(r.data.user as WebUser)
      return { data: { session: s, user: s.user }, error: null }
    },
    async signUp({ email, password, options }: { email: string; password: string; options?: { data?: Record<string, string>; emailRedirectTo?: string } }) {
      const r = await apiFetch('auth/signup', { email, password, full_name: options?.data?.full_name ?? '', invite: options?.data?.invite ?? '' })
      if (!r.ok) return { data: { session: null, user: null }, error: err(r.data) }
      const s = afterSignIn(r.data.user as WebUser)
      return { data: { session: s, user: s.user }, error: null }
    },
    async signOut() {
      try { await apiFetch('auth/logout', {}) } catch { /* offline */ }
      current = null
      emit('SIGNED_OUT', null)
      return { error: null }
    },
    async resetPasswordForEmail(_email: string, _opts?: unknown) {
      return { data: null, error: new Error('ASK_COACH_RESET') }
    },
    async updateUser({ password }: { password: string }) {
      const r = await apiFetch('auth/password', { password })
      if (!r.ok) return { data: null, error: err(r.data) }
      if (current) current = { user: { ...current.user, must_change: false } }
      setTimeout(() => emit('USER_UPDATED', current), 0)
      return { data: { user: current?.user ?? null }, error: null }
    },
  },
}
