// Minimal stand-in for the claude.ai artifact runtime, for local tests only.
// Persists to localStorage so reloads behave like a real database.
(() => {
  const KEY = '__mockdb'
  const load = () => JSON.parse(localStorage.getItem(KEY) || '{}')
  const save = (m) => localStorage.setItem(KEY, JSON.stringify(m))
  const role = () => localStorage.getItem('__mockrole') || 'athlete' // 'athlete' | 'coach' | 'viewer'
  const delay = () => new Promise((r) => setTimeout(r, 15))
  const canWrite = () => role() !== 'viewer'
  const err = (code) => Object.assign(new Error(code), { code })
  const snap = (path, body) => ({ id: path.split('/').pop(), exists: !!body, data: () => (body ? JSON.parse(JSON.stringify(body)) : undefined), metadata: { fromCache: false, hasPendingWrites: false } })
  function docRef(path) {
    if (path.split('/').length % 2) throw new TypeError('document path needs even segments: ' + path)
    return {
      id: path.split('/').pop(), path,
      async get() { await delay(); return snap(path, load()[path]) },
      async set(d) { await delay(); if (!canWrite()) throw err('invalid_argument'); if (JSON.stringify(d).length > 262144) throw err('invalid_argument'); const m = load(); m[path] = d; save(m) },
      async update(d) { await delay(); const m = load(); if (!m[path]) throw err('invalid_argument'); m[path] = { ...m[path], ...d }; save(m) },
      async delete() { await delay(); if (!canWrite()) throw err('invalid_argument'); const m = load(); delete m[path]; save(m) },
      async acquire() { await delay(); return { acquired: true } },
      collection(sub) { return collRef(path + '/' + sub) },
    }
  }
  function query(coll, filters, order, lim) {
    return {
      where(f, op, v) { return query(coll, [...filters, [f, op, v]], order, lim) },
      orderBy(f, dir = 'asc') { return query(coll, filters, [f, dir], lim) },
      limit(n) { return query(coll, filters, order, n) },
      async get() {
        await delay()
        const m = load()
        let rows = Object.keys(m).filter((p) => p.startsWith(coll + '/') && p.split('/').length === coll.split('/').length + 1).sort().map((p) => [p, m[p]])
        for (const [f, op, v] of filters) rows = rows.filter(([, b]) => op === '==' ? b[f] === v : op === '>' ? b[f] > v : op === '!=' ? b[f] !== v : true)
        if (order) rows.sort((a, b) => (a[1][order[0]] > b[1][order[0]] ? 1 : -1) * (order[1] === 'desc' ? -1 : 1))
        if (lim) rows = rows.slice(0, lim)
        const docs = rows.map(([p, b]) => snap(p, b))
        return { docs, size: docs.length, empty: !docs.length, docChanges: () => [], metadata: { fromCache: false, hasPendingWrites: false } }
      },
    }
  }
  function collRef(path) {
    const q = query(path, [], null, null)
    return { ...q, path, doc: (id) => docRef(path + '/' + (id || Math.random().toString(36).slice(2))), async add(d) { const r = docRef(path + '/' + Math.random().toString(36).slice(2)); await r.set(d); return r } }
  }
  const db = { doc: docRef, collection: collRef }
  const user = {
    async me() { const r = role(); return { id: r === 'coach' ? 'u_owner' : r === 'athlete' ? 'u_sister' : 'u_viewer', name: r === 'coach' ? 'Rob' : 'Juliana Mariano', email: null, isOwner: r === 'coach', canEdit: r !== 'viewer', avatarUrl: '', color: '#a66cff' } },
    async isOwner() { return role() === 'coach' },
    async canEdit() { return role() !== 'viewer' },
    async can(n) { return n === 'data.write' ? role() !== 'viewer' : null },
    async id() { return (await this.me()).id },
  }
  const blobs = {}
  const assets = {
    async upload(blob) { const id = 'a' + Math.random().toString(36).slice(2); blobs[id] = URL.createObjectURL(blob); return { id, url: blobs[id], sizeBytes: blob.size, contentType: blob.type } },
    async delete() {},
    async list() { return { assets: [], usage: {} } },
  }
  const caps = { db, user, assets }
  setTimeout(() => { window.claude = { use: async (n) => (role() === 'signedout' ? null : caps[n] ?? null) } }, 50)
})()
