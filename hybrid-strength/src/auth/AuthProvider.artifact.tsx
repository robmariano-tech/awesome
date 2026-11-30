// claude.ai artifact identity: the artifact OWNER is the coach; the person the
// owner shares it with as Editor is the athlete (claimed on her first visit).
import type { Session } from '@supabase/supabase-js'
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { ATHLETE_ID, COACH_ID, DEFAULT_PROFILE, alignProgramStartIfUnused, readProfileDoc, writeProfileDoc } from '../lib/api.artifact'
import { getDb, getUser, newId, db as dbOrThrow } from '../lib/claudeRuntime'
import type { Profile } from '../lib/types'

interface AuthCtx {
  session: Session | null
  profile: Profile | null
  loading: boolean
  error: string | null
  recovery: boolean
  refreshProfile: () => Promise<void>
  signOut: () => Promise<void>
  clearRecovery: () => void
}

const Ctx = createContext<AuthCtx | null>(null)

async function resolveIdentity(): Promise<{ profile: Profile; email: string }> {
  const [user, db] = await Promise.all([getUser(), getDb()])
  if (!user || !db) {
    throw new Error('Para usar o app, abra este link logada na sua conta Claude (claude.ai). Se ainda não tem, crie uma conta gratuita e abra o link de novo.')
  }
  const me = await user.me()
  if (me.isOwner) {
    const p = await readProfileDoc()
    return { profile: { id: COACH_ID, role: 'coach', full_name: p?.coach_name || me.name || 'Treinador', created_at: '' }, email: me.email ?? '' }
  }
  if (!me.id) throw new Error('Não foi possível identificar sua conta. Entre no claude.ai e abra o link novamente.')
  const canWrite = (await user.canEdit()) || (await user.can('data.write')) === true
  let p = await readProfileDoc()
  if (!p?.athleteUserId) {
    if (!canWrite) throw new Error('Você ainda não tem acesso para registrar treinos. Peça ao seu treinador para compartilhar esta página com o seu e-mail como “Editor”.')
    // claim the athlete slot (first non-owner who opens it)
    const d = await dbOrThrow()
    const lease = await d.doc('app/profile').acquire({ holder: newId(), ttlMs: 5000 })
    p = await readProfileDoc()
    if (lease.acquired && !p?.athleteUserId) {
      p = { ...(p ?? DEFAULT_PROFILE), athleteUserId: me.id, full_name: p?.full_name || me.name || '' }
      await writeProfileDoc(p)
      try { await alignProgramStartIfUnused() } catch { /* not critical */ }
    } else if (!p?.athleteUserId) {
      throw new Error('Configurando seu acesso… recarregue a página em alguns segundos.')
    }
  }
  if (p!.athleteUserId !== me.id) throw new Error('Este app está configurado para outra atleta.')
  return { profile: { id: ATHLETE_ID, role: 'athlete', full_name: p!.full_name || me.name || 'Atleta', created_at: '' }, email: me.email ?? '' }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const r = await resolveIdentity()
      setProfile(r.profile)
      setSession({ user: { id: r.profile.id, email: r.email } } as unknown as Session)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setSession({ user: { id: 'none', email: '' } } as unknown as Session)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  return (
    <Ctx.Provider value={{
      session, profile, loading, error, recovery: false,
      refreshProfile: load, signOut: async () => undefined, clearRecovery: () => undefined,
    }}>{children}</Ctx.Provider>
  )
}

export function useAuth(): AuthCtx {
  const c = useContext(Ctx)
  if (!c) throw new Error('useAuth outside AuthProvider')
  return c
}
