import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const PORT = 41000 + Math.floor(Math.random() * 3000)
const BASE = `http://127.0.0.1:${PORT}`

let child

// Boot the real server once for the whole file. PORT is injected through the
// environment so the suite never collides with a developer's running instance.
before(async () => {
  child = spawn(process.execPath, ['server.mjs'], {
    cwd: root,
    env: { ...process.env, PORT: String(PORT), GITHUB_TOKEN: '' },
    stdio: 'ignore',
  })

  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (child.exitCode !== null) break
    try {
      const res = await fetch(`${BASE}/healthz`)
      if (res.ok) return
    } catch {
      // server not listening yet
    }
    await delay(100)
  }
  throw new Error('server did not become ready within 10s')
})

after(() => child?.kill())

test('GET /healthz reports liveness as JSON', async () => {
  const res = await fetch(`${BASE}/healthz`)
  assert.equal(res.status, 200)
  assert.match(res.headers.get('content-type') || '', /application\/json/)

  const body = await res.json()
  assert.equal(body.status, 'ok')
  assert.equal(typeof body.uptime, 'number')
  assert.ok(body.uptime >= 0)
  assert.equal(typeof body.cacheEntries, 'number')
})

test('GET /healthz is not stored by caches', async () => {
  const res = await fetch(`${BASE}/healthz`)
  assert.equal(res.headers.get('cache-control'), 'no-store')
})

test('unknown asset still returns a 404', async () => {
  const res = await fetch(`${BASE}/definitely-not-a-real-file`)
  assert.equal(res.status, 404)
  assert.match(await res.text(), /Not found/)
})
