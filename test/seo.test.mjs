import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const PORT = 44000 + Math.floor(Math.random() * 3000)
const BASE = `http://127.0.0.1:${PORT}`

let child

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

test('robots.txt is served as plain text, not as a download', async () => {
  const res = await fetch(`${BASE}/robots.txt`)
  assert.equal(res.status, 200)
  assert.match(res.headers.get('content-type') || '', /^text\/plain/)

  const body = await res.text()
  assert.match(body, /User-agent: \*/)
  assert.match(body, /Allow: \//)
  assert.match(body, /Disallow: \/api\/section\//)
})

test('the builder page carries Open Graph and Twitter metadata', async () => {
  const res = await fetch(`${BASE}/`)
  const html = await res.text()

  assert.match(html, /<meta property="og:title" content="[^"]+"/)
  assert.match(html, /<meta property="og:description" content="[^"]+"/)
  assert.match(html, /<meta name="twitter:card" content="summary"/)
  assert.match(html, /<meta name="theme-color"/)
})
