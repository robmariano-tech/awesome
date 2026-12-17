// node:sqlite as D1 and a folder as R2 — for local runs and tests only.
import { DatabaseSync } from 'node:sqlite'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { Bucket, Db, Stmt } from '../hsApi'

export function nodeEnv(dbFile: string, bucketDir: string): { db: Db; bucket: Bucket } {
  const root = path.resolve(import.meta.dirname, '../..')
  const sqlite = new DatabaseSync(dbFile)
  sqlite.exec('PRAGMA foreign_keys = ON')
  sqlite.exec(readFileSync(path.join(root, 'worker/schema.sql'), 'utf8'))
  sqlite.exec(readFileSync(path.join(root, 'worker/schema_0003.sql'), 'utf8'))
  sqlite.exec(readFileSync(path.join(root, 'worker/schema_0004.sql'), 'utf8'))
  sqlite.exec(readFileSync(path.join(root, 'worker/schema_0005.sql'), 'utf8'))
  sqlite.exec(readFileSync(path.join(root, 'worker/schema_0006.sql'), 'utf8'))
  sqlite.exec(readFileSync(path.join(root, 'worker/schema_0007.sql'), 'utf8'))
  sqlite.exec(readFileSync(path.join(root, 'worker/schema_0008.sql'), 'utf8'))
  sqlite.exec(readFileSync(path.join(root, 'worker/schema_0009.sql'), 'utf8'))
  sqlite.exec(readFileSync(path.join(root, 'worker/schema_0010.sql'), 'utf8'))
  sqlite.exec(readFileSync(path.join(root, 'worker/schema_0011.sql'), 'utf8'))
  sqlite.exec(readFileSync(path.join(root, 'worker/schema_0012.sql'), 'utf8'))
  sqlite.exec(readFileSync(path.join(root, 'worker/schema_0013.sql'), 'utf8'))

  const norm = (v: unknown) => (typeof v === 'boolean' ? (v ? 1 : 0) : v === undefined ? null : v)
  function stmt(sql: string, args: unknown[] = []): Stmt & { exec(): unknown } {
    const s = {
      bind: (...a: unknown[]) => stmt(sql, a),
      async first<T>() { return (sqlite.prepare(sql).get(...(args.map(norm) as never[])) ?? null) as T },
      async all<T>() { return { results: sqlite.prepare(sql).all(...(args.map(norm) as never[])) as T[] } },
      async run() { const r = sqlite.prepare(sql).run(...(args.map(norm) as never[])); return { meta: { changes: Number(r.changes) } } },
      exec() { return sqlite.prepare(sql).run(...(args.map(norm) as never[])) },
    }
    return s
  }
  const db: Db = {
    prepare: (sql) => stmt(sql),
    async batch(stmts) {
      sqlite.exec('BEGIN')
      try { for (const s of stmts) (s as ReturnType<typeof stmt>).exec(); sqlite.exec('COMMIT') } catch (e) { sqlite.exec('ROLLBACK'); throw e }
      return []
    },
  }
  mkdirSync(bucketDir, { recursive: true })
  const bucket: Bucket = {
    async put(key, value, opts) {
      const f = path.join(bucketDir, key); mkdirSync(path.dirname(f), { recursive: true })
      const buf = value instanceof ArrayBuffer ? Buffer.from(value) : Buffer.from(await new Response(value).arrayBuffer())
      writeFileSync(f, buf); writeFileSync(f + '.type', opts?.httpMetadata?.contentType ?? '')
    },
    async get(key, opts) {
      const f = path.join(bucketDir, key)
      if (!existsSync(f)) return null
      const all = readFileSync(f)
      const part = opts?.range ? all.subarray(opts.range.offset, opts.range.length != null ? opts.range.offset + opts.range.length : undefined) : all
      return { body: new Blob([part]).stream(), size: all.length, httpMetadata: { contentType: readFileSync(f + '.type', 'utf8') } }
    },
    async head(key) {
      const f = path.join(bucketDir, key)
      if (!existsSync(f)) return null
      return { size: readFileSync(f).length, httpMetadata: { contentType: readFileSync(f + '.type', 'utf8') } }
    },
    async delete(key) { const f = path.join(bucketDir, key); rmSync(f, { force: true }); rmSync(f + '.type', { force: true }) },
  }
  return { db, bucket }
}
