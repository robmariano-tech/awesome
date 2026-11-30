// Local stand-in for the Cloudflare Worker: node:sqlite as D1, a folder as R2,
// dist-web/ as static assets. Used by the e2e / API tests.
//   npx tsx worker/dev/server.ts [port] [dbfile]
import { createServer } from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { handleApi } from '../hsApi'
import { nodeEnv } from './nodeEnv'

const root = path.resolve(import.meta.dirname, '../..')
const port = Number(process.argv[2] ?? 8790)
const dbFile = process.argv[3] ?? ':memory:'
const { db, bucket } = nodeEnv(dbFile, path.join(root, 'test-results/r2'))

const dist = path.join(root, 'dist-web')
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json', '.json': 'application/json' }

createServer(async (req, res) => {
  const url = `http://${req.headers.host}${req.url}`
  const chunks: Buffer[] = []
  for await (const c of req) chunks.push(c as Buffer)
  const body = chunks.length ? Buffer.concat(chunks) : undefined
  const request = new Request(url, { method: req.method, headers: req.headers as Record<string, string>, body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body })
  let response = await handleApi(request, { DB: db, STORAGE: bucket })
  if (!response) {
    const p = decodeURIComponent(new URL(url).pathname)
    let f = path.join(dist, p)
    if (!f.startsWith(dist) || !existsSync(f) || statSync(f).isDirectory()) f = path.join(dist, 'index.html')
    response = new Response(readFileSync(f), { headers: { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream' } })
  }
  const headers: Record<string, string | string[]> = {}
  response.headers.forEach((v, k) => { headers[k] = v })
  res.writeHead(response.status, headers)
  res.end(Buffer.from(await response.arrayBuffer()))
}).listen(port, () => console.log(`hybrid-strength web dev server on http://localhost:${port}`))
