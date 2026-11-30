// Access to the claude.ai artifact runtime (db, user, assets capabilities).
/* eslint-disable @typescript-eslint/no-explicit-any */

type Use = (name: string) => Promise<any>

function claudeUse(name: string): Promise<any> {
  const c = (window as unknown as { claude?: { use?: Use } }).claude
  if (!c?.use) {
    // runtime not injected yet: wait a little for it
    return new Promise((resolve) => {
      const start = Date.now()
      const t = setInterval(() => {
        const cc = (window as unknown as { claude?: { use?: Use } }).claude
        if (cc?.use) { clearInterval(t); resolve(cc.use(name)) }
        else if (Date.now() - start > 10_000) { clearInterval(t); resolve(null) }
      }, 100)
    })
  }
  return c.use(name)
}

export interface DocSnap { id: string; exists: boolean; data(): Record<string, unknown> | undefined }
export interface DocRef {
  id: string; path: string
  get(): Promise<DocSnap>
  set(d: Record<string, unknown>): Promise<void>
  update(d: Record<string, unknown>): Promise<void>
  delete(): Promise<void>
  acquire(o: { holder: string; ttlMs?: number }): Promise<{ acquired: boolean }>
}
export interface Query {
  where(f: string, op: string, v: unknown): Query
  orderBy(f: string, dir?: 'asc' | 'desc'): Query
  limit(n: number): Query
  get(): Promise<{ docs: DocSnap[] }>
}
export interface Coll extends Query { doc(id?: string): DocRef }
export interface DB { doc(p: string): DocRef; collection(p: string): Coll }

let dbP: Promise<DB | null> | null = null
let userP: Promise<any> | null = null
let assetsP: Promise<any> | null = null

export const getDb = () => (dbP ??= claudeUse('db'))
export const getUser = () => (userP ??= claudeUse('user'))
export const getAssets = () => (assetsP ??= claudeUse('assets'))

export async function db(): Promise<DB> {
  const d = await getDb()
  if (!d) throw new Error('Banco de dados indisponível. Abra o link logada na sua conta Claude.')
  return d
}

/** Retry once on a transient error, and translate error codes to Portuguese. */
export async function call<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn()
  } catch (e: any) {
    if (e?.code === 'unavailable') {
      await new Promise((r) => setTimeout(r, 400 + Math.random() * 600))
      try { return await fn() } catch (e2: any) { throw translate(e2) }
    }
    throw translate(e)
  }
}

function translate(e: any): Error {
  const code = e?.code as string | undefined
  if (code === 'invalid_argument') return new Error('Sem permissão para salvar. Peça ao treinador para compartilhar a página com você como Editora.')
  if (code === 'quota_exceeded') return new Error('O espaço de armazenamento do app está cheio.')
  if (code === 'resource_exhausted') return new Error('Muitas ações seguidas. Aguarde alguns segundos e tente de novo.')
  if (code === 'revoked') return new Error('O acesso a esta página foi alterado. Recarregue a página.')
  if (code) return new Error(`Erro de conexão (${code}). Tente novamente.`)
  return e instanceof Error ? e : new Error(String(e?.message ?? e))
}

/** Read every document of a collection (paged by id). */
export async function getAll<T>(collection: string): Promise<T[]> {
  const d = await db()
  const snap = await call(() => d.collection(collection).limit(1000).get())
  const out = snap.docs.filter((s) => s.exists).map((s) => ({ ...(s.data() as object), id: s.id }) as T)
  if (snap.docs.length === 1000) {
    // very unlikely here; fetch the rest ordered by id
    let last = snap.docs[snap.docs.length - 1].id
    for (;;) {
      const more = await call(() => d.collection(collection).where('id', '>', last).orderBy('id').limit(1000).get())
      out.push(...more.docs.map((s) => ({ ...(s.data() as object), id: s.id }) as T))
      if (more.docs.length < 1000) break
      last = more.docs[more.docs.length - 1].id
    }
  }
  return out
}

export function newId(): string {
  const c = globalThis.crypto
  if (c?.randomUUID) return c.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

/* eslint-disable @typescript-eslint/no-explicit-any */
let sampleP: Promise<any> | null = null
/** Claude "sample" capability (AI). null outside the claude.ai artifact or when unavailable. */
export const getSample = (): Promise<any> => {
  if (import.meta.env.MODE !== 'artifact') return Promise.resolve(null)
  return (sampleP ??= claudeUse('sample'))
}
