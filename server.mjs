#!/usr/bin/env node
/**
 * skinline — a zero-dependency GitHub profile README generator.
 *
 * A README is just a stack of hosted SVG sections, each rendered on demand from
 * live GitHub data:
 *
 *   <img src="https://your-host/api/section/hero?username=antfu&theme=aurora" />
 *
 * Endpoints
 *   GET /api/meta                       themes, templates, section registry
 *   GET /api/render?username=&theme=&mode=&sections=&motion=
 *                                       section URLs + markdown + preview HTML
 *   GET /api/readme?...                 markdown only (text/markdown)
 *   GET /api/section/:type?username=&theme=&mode=&motion=
 *                                       one SVG section
 *
 * No npm install. Node 18+.
 */

import http from 'node:http'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PUBLIC_DIR = path.join(__dirname, 'public')
const PORT = Number(process.env.PORT || 4173)
const GITHUB_TOKEN = process.env.GITHUB_TOKEN || ''

/* ----------------------------------------------------------------------------
 * Themes
 * ------------------------------------------------------------------------- */

const THEMES = {
  aurora: {
    label: 'Aurora',
    dark: { bg1: '#042f2e', bg2: '#134e4a', ink: '#ecfeff', muted: '#99f6e4', accent: '#2dd4bf', accent2: '#22d3ee' },
    light: { bg1: '#ecfeff', bg2: '#ccfbf1', ink: '#042f2e', muted: '#0f766e', accent: '#0d9488', accent2: '#0891b2' },
  },
  midnight: {
    label: 'Midnight',
    dark: { bg1: '#0b1020', bg2: '#161d38', ink: '#e8ecff', muted: '#8f9ecb', accent: '#7c9cff', accent2: '#b388ff' },
    light: { bg1: '#f5f7ff', bg2: '#e4eaff', ink: '#0b1020', muted: '#51608a', accent: '#4f6ef7', accent2: '#8b5cf6' },
  },
  neon: {
    label: 'Neon',
    dark: { bg1: '#150022', bg2: '#2b0b40', ink: '#ffe9ff', muted: '#d3a4e6', accent: '#ff3ea5', accent2: '#5ffbf1' },
    light: { bg1: '#fff5fe', bg2: '#ffe3fb', ink: '#2b0030', muted: '#8a4d94', accent: '#d6008a', accent2: '#06b6d4' },
  },
  ember: {
    label: 'Ember',
    dark: { bg1: '#190a05', bg2: '#2d130a', ink: '#fff2e8', muted: '#d9a992', accent: '#ff7a3d', accent2: '#ffc45c' },
    light: { bg1: '#fff8f2', bg2: '#ffe9d9', ink: '#2a1207', muted: '#8a5a44', accent: '#d9531a', accent2: '#b07d00' },
  },
  forest: {
    label: 'Forest',
    dark: { bg1: '#05130c', bg2: '#0e2718', ink: '#eafff2', muted: '#9cc9ae', accent: '#4ade80', accent2: '#a3e635' },
    light: { bg1: '#f4fff8', bg2: '#e0f9ea', ink: '#06140d', muted: '#3f7a56', accent: '#15803d', accent2: '#4d7c0f' },
  },
  slate: {
    label: 'Slate',
    dark: { bg1: '#0f1115', bg2: '#181c24', ink: '#e6e9ef', muted: '#98a2b3', accent: '#94a3b8', accent2: '#38bdf8' },
    light: { bg1: '#f8fafc', bg2: '#e8eef6', ink: '#0f172a', muted: '#51607a', accent: '#475569', accent2: '#0284c7' },
  },
  terminal: {
    label: 'Terminal',
    dark: { bg1: '#04100a', bg2: '#071b11', ink: '#b9ffcb', muted: '#63a37a', accent: '#22c55e', accent2: '#86efac' },
    light: { bg1: '#f2fff6', bg2: '#dcfbe6', ink: '#052e16', muted: '#3f7a58', accent: '#16a34a', accent2: '#0f766e' },
  },
  paper: {
    label: 'Paper',
    dark: { bg1: '#14130f', bg2: '#23211a', ink: '#f5efe2', muted: '#b8ae97', accent: '#e8b04b', accent2: '#f0d9a8' },
    light: { bg1: '#fbf9f3', bg2: '#f0ebdd', ink: '#1a1915', muted: '#6b6455', accent: '#b4520f', accent2: '#8a6d1f' },
  },
}

const SECTION_LABELS = {
  hero: 'Intro card',
  avatar: 'Avatar card',
  ticker: 'Tech ticker',
  highlights: 'Highlights',
  projects: 'Featured projects',
  stats: 'Stats grid',
  stack: 'Language stack',
  heatmap: 'Contribution graph',
  footer: 'Footer',
}

const SECTIONS = ['hero', 'avatar', 'ticker', 'highlights', 'stats', 'stack', 'projects', 'heatmap', 'footer']

const SECTION_HEIGHT = {
  hero: 224, avatar: 220, ticker: 54, highlights: 168,
  stats: 236, stack: 200, projects: 400, heatmap: 210, footer: 76,
}

const TEMPLATES = [
  {
    slug: 'showcase', label: 'Showcase', theme: 'aurora', mode: 'dark',
    blurb: 'The full picture — intro, ticker, highlights, work, numbers and activity.',
    sections: ['hero', 'ticker', 'highlights', 'projects', 'stats', 'stack', 'heatmap', 'footer'],
  },
  {
    slug: 'cinematic', label: 'Cinematic', theme: 'neon', mode: 'dark',
    blurb: 'Portrait-led and dramatic. Avatar card, intro, work, then a glowing activity wall.',
    sections: ['avatar', 'hero', 'projects', 'highlights', 'heatmap', 'footer'],
  },
  {
    slug: 'dashboard', label: 'Dashboard', theme: 'slate', mode: 'dark',
    blurb: 'Metrics first. For people whose profile should feel like a control room.',
    sections: ['stats', 'stack', 'projects', 'heatmap', 'footer'],
  },
  {
    slug: 'terminal', label: 'Terminal', theme: 'terminal', mode: 'dark',
    blurb: 'Monospace, phosphor green, zero decoration. Just the data.',
    sections: ['hero', 'stats', 'stack', 'footer'],
  },
  {
    slug: 'minimal', label: 'Minimal', theme: 'paper', mode: 'light',
    blurb: 'Three blocks, generous whitespace, nothing shouting for attention.',
    sections: ['hero', 'stats', 'footer'],
  },
  {
    slug: 'neon', label: 'Neon', theme: 'neon', mode: 'dark',
    blurb: 'Loud on purpose. High-contrast gradients and a heatmap that glows.',
    sections: ['avatar', 'hero', 'highlights', 'stats', 'projects', 'heatmap', 'footer'],
  },
  {
    slug: 'oss', label: 'Open Source', theme: 'midnight', mode: 'dark',
    blurb: 'Repo-forward layout for maintainers and contributors.',
    sections: ['hero', 'projects', 'ticker', 'stats', 'stack', 'footer'],
  },
  {
    slug: 'craft', label: 'Craft', theme: 'ember', mode: 'dark',
    blurb: 'Warm and editorial, with the work front and centre.',
    sections: ['hero', 'avatar', 'projects', 'highlights', 'footer'],
  },
  {
    slug: 'grove', label: 'Grove', theme: 'forest', mode: 'light',
    blurb: 'Calm, bright and readable on any device.',
    sections: ['hero', 'stats', 'projects', 'heatmap', 'footer'],
  },
]

/* ----------------------------------------------------------------------------
 * Utilities
 * ------------------------------------------------------------------------- */

const esc = (s = '') =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

const fmt = (n) => {
  const v = Number(n) || 0
  if (v >= 1_000_000) return (v / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'm'
  if (v >= 10_000) return Math.round(v / 1000) + 'k'
  if (v >= 1000) return (v / 1000).toFixed(1).replace(/\.0$/, '') + 'k'
  return String(v)
}

const clampText = (s, max) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim()
  return t.length <= max ? t : t.slice(0, max - 1).trimEnd() + '…'
}

const wide = (text) => String(text || '').replace(/[^\x00-\x7F]/g, 'WW').length

const wrap = (text, maxChars) => {
  const words = String(text || '').split(/\s+/)
  const lines = []
  let line = ''
  for (const w of words) {
    if (!line) line = w
    else if ((line + ' ' + w).length <= maxChars) line += ' ' + w
    else { lines.push(line); line = w }
  }
  if (line) lines.push(line)
  return lines
}

const LANG_COLORS = {
  TypeScript: '#3178c6', JavaScript: '#f1e05a', Python: '#3572A5', Rust: '#dea584',
  Go: '#00ADD8', Java: '#b07219', 'C++': '#f34b7d', C: '#8b8b8b', 'C#': '#178600',
  Ruby: '#701516', PHP: '#4F5D95', Swift: '#F05138', Kotlin: '#A97BFF', Dart: '#00B4AB',
  Shell: '#89e051', HTML: '#e34c26', CSS: '#563d7c', SCSS: '#c6538c', Vue: '#41b883',
  Svelte: '#ff3e00', Lua: '#4f7ab0', Zig: '#ec915c', Elixir: '#6e4a7e', Haskell: '#5e5086',
  'Jupyter Notebook': '#DA5B0B', MDX: '#fcb32c', Astro: '#ff5a03', Solidity: '#AA6746',
  Nix: '#7e7eff', Dockerfile: '#384d54', Makefile: '#427819', Blade: '#f7523f',
  Go_Template: '#00ADD8', TeX: '#3D6117', R: '#198CE7', Scala: '#c22d40', Perl: '#0298c3',
}

/* ----------------------------------------------------------------------------
 * GitHub data
 * ------------------------------------------------------------------------- */

const cache = new Map()
const TTL = 5 * 60 * 1000

function cached(key, fn) {
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < TTL) return hit.promise
  const promise = fn().catch((err) => {
    cache.delete(key)
    throw err
  })
  cache.set(key, { at: Date.now(), promise })
  return promise
}

async function ghJson(url) {
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'skinline/1.0' }
  if (GITHUB_TOKEN) headers.Authorization = `Bearer ${GITHUB_TOKEN}`
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(10_000) })
  if (res.status === 404) {
    const err = new Error('not found'); err.status = 404; throw err
  }
  if (!res.ok) {
    const err = new Error(`github ${res.status}`)
    err.status = res.status === 403 || res.status === 429 ? 429 : 502
    throw err
  }
  return res.json()
}

async function fetchProfile(username) {
  const u = String(username || '').trim().replace(/^@/, '')
  if (!/^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9])){0,38}$/.test(u)) {
    const err = new Error('invalid username'); err.status = 400; throw err
  }
  return cached(`profile:${u.toLowerCase()}`, async () => {
    const [user, repos] = await Promise.all([
      ghJson(`https://api.github.com/users/${encodeURIComponent(u)}`),
      ghJson(`https://api.github.com/users/${encodeURIComponent(u)}/repos?per_page=100&sort=pushed`).catch(() => []),
    ])
    const own = (Array.isArray(repos) ? repos : []).filter((r) => !r.fork)
    const stars = own.reduce((a, r) => a + (r.stargazers_count || 0), 0)
    const languages = own.reduce((acc, r) => {
      if (r.language) acc[r.language] = (acc[r.language] || 0) + 1
      return acc
    }, {})
    const top = [...own]
      .sort((a, b) => (b.stargazers_count || 0) - (a.stargazers_count || 0))
      .slice(0, 4)
      .map((r) => ({
        name: r.name,
        description: r.description || '',
        stars: r.stargazers_count || 0,
        language: r.language || '',
        url: r.html_url,
      }))
    return {
      login: user.login,
      name: user.name || user.login,
      bio: user.bio || '',
      company: user.company || '',
      location: user.location || '',
      blog: (user.blog || '').replace(/^https?:\/\//, ''),
      twitter: user.twitter_username || '',
      avatar: user.avatar_url,
      followers: user.followers || 0,
      following: user.following || 0,
      publicRepos: user.public_repos || 0,
      createdAt: user.created_at,
      stars,
      languages,
      topRepos: top,
    }
  })
}

async function fetchContributions(username) {
  const u = String(username || '').trim().replace(/^@/, '')
  return cached(`contrib:${u.toLowerCase()}`, async () => {
    try {
      const res = await fetch(`https://github-contributions-api.jogruber.de/v4/${encodeURIComponent(u)}?y=last`, {
        headers: { 'User-Agent': 'skinline/1.0' },
        signal: AbortSignal.timeout(6000),
      })
      if (!res.ok) return null
      const json = await res.json()
      if (!json || !Array.isArray(json.contributions)) return null
      return json.contributions.map((c) => ({ date: c.date, count: c.count, level: c.level }))
    } catch {
      return null
    }
  })
}

async function fetchAvatarDataUri(avatarUrl) {
  return cached(`avatar:${avatarUrl}`, async () => {
    try {
      const url = avatarUrl.includes('?') ? avatarUrl + '&s=240' : avatarUrl + '?s=240'
      const res = await fetch(url, { headers: { 'User-Agent': 'skinline/1.0' }, signal: AbortSignal.timeout(8000) })
      if (!res.ok) return ''
      const type = res.headers.get('content-type') || 'image/png'
      const buf = Buffer.from(await res.arrayBuffer())
      if (buf.length > 400_000) return ''
      return `data:${type};base64,${buf.toString('base64')}`
    } catch {
      return ''
    }
  })
}

/* ----------------------------------------------------------------------------
 * SVG frame
 * ------------------------------------------------------------------------- */

function palette(themeName, mode) {
  const t = THEMES[themeName] || THEMES.aurora
  return { ...(mode === 'light' ? t.light : t.dark), mode: mode === 'light' ? 'light' : 'dark' }
}

const MOTION_CSS = `
    @keyframes sk-rise { from { transform: translateY(12px); } to { transform: translateY(0); } }
    @keyframes sk-pop { from { transform: scale(.6); } to { transform: scale(1); } }
    @keyframes sk-blink { 0%, 45% { opacity: 1 } 50%, 100% { opacity: 0 } }
    @keyframes sk-float { 0%, 100% { transform: translate(0, 0) } 50% { transform: translate(14px, -16px) } }
    @keyframes sk-float2 { 0%, 100% { transform: translate(0, 0) } 50% { transform: translate(-18px, 12px) } }
    @keyframes sk-marquee { from { transform: translateX(0) } to { transform: translateX(-50%) } }
    @keyframes sk-spin { to { transform: rotate(360deg) } }
    @keyframes sk-pulse { 0%, 100% { opacity: .35 } 50% { opacity: .95 } }
    @keyframes sk-sheen { 0% { transform: translateX(-60%) } 60%, 100% { transform: translateX(160%) } }
    .sk-pop { transform-box: fill-box; transform-origin: center; }
    .sk-spin { transform-box: fill-box; transform-origin: center; }`

function frame({ w, h, theme, mode, key, children, title, motion }) {
  const p = palette(theme, mode)
  const id = `sk${Math.random().toString(36).slice(2, 9)}`
  const gridOpacity = p.mode === 'light' ? 0.06 : 0.1

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}">
<defs>
  <linearGradient id="${id}-bg" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%" stop-color="${p.bg1}"/>
    <stop offset="55%" stop-color="${p.bg2}"/>
    <stop offset="100%" stop-color="${p.bg1}"/>
  </linearGradient>
  <radialGradient id="${id}-glow" cx="50%" cy="50%" r="50%">
    <stop offset="0%" stop-color="${p.accent}" stop-opacity="0.55"/>
    <stop offset="60%" stop-color="${p.accent}" stop-opacity="0.12"/>
    <stop offset="100%" stop-color="${p.accent}" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="${id}-glow2" cx="50%" cy="50%" r="50%">
    <stop offset="0%" stop-color="${p.accent2}" stop-opacity="0.42"/>
    <stop offset="100%" stop-color="${p.accent2}" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="${id}-sheen" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0%" stop-color="${p.ink}" stop-opacity="0"/>
    <stop offset="50%" stop-color="${p.ink}" stop-opacity="0.07"/>
    <stop offset="100%" stop-color="${p.ink}" stop-opacity="0"/>
  </linearGradient>
  <pattern id="${id}-grid" width="34" height="34" patternUnits="userSpaceOnUse">
    <path d="M34 0H0V34" fill="none" stroke="${p.ink}" stroke-opacity="${gridOpacity}" stroke-width="1"/>
  </pattern>
  <clipPath id="${id}-frame"><rect width="${w}" height="${h}" rx="14"/></clipPath>
  <style>
    text { font-family: ui-sans-serif, -apple-system, 'Segoe UI', Inter, Roboto, Helvetica, Arial, sans-serif; }
    .mono { font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace; }
    ${motion ? MOTION_CSS : ''}
  </style>
</defs>
<g clip-path="url(#${id}-frame)">
  <rect width="${w}" height="${h}" fill="url(#${id}-bg)"/>
  <rect width="${w}" height="${h}" fill="url(#${id}-grid)"/>
  <circle cx="${w * 0.16}" cy="${h * 0.12}" r="${h * 0.85}" fill="url(#${id}-glow)"${motion ? ` class="sk-float" style="animation:sk-float 14s ease-in-out infinite"` : ''}/>
  <circle cx="${w * 0.92}" cy="${h * 0.9}" r="${h * 0.7}" fill="url(#${id}-glow2)"${motion ? ` class="sk-float2" style="animation:sk-float2 18s ease-in-out infinite"` : ''}/>
  ${motion ? `<rect x="-${w}" y="0" width="${w}" height="${h}" fill="url(#${id}-sheen)" style="animation:sk-sheen 9s ease-in-out infinite"/>` : ''}
  ${children(p, motion)}
</g>
<rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="14" fill="none" stroke="${p.ink}" stroke-opacity="0.14"/>
</svg>`
}

/* ----------------------------------------------------------------------------
 * Sections
 * ------------------------------------------------------------------------- */

function sectionHero(profile, theme, mode, motion) {
  const w = 860
  const bio = wrap(clampText(profile.bio || 'Developer on GitHub.', 118), 60).slice(0, 2)
  const chips = [profile.location, profile.company, profile.blog, profile.twitter && '@' + profile.twitter]
    .filter(Boolean).slice(0, 3)
  const chipsTop = 142 + bio.length * 19 + 10
  const h = Math.max(206, chipsTop + (chips.length ? 40 : 18))
  const nameText = clampText(profile.name, 26)
  const nameWidth = Math.min(wide(nameText) * 22.5 + 10, 520)

  return frame({
    w, h, theme, mode, key: 'hero', motion, title: `${profile.name} GitHub profile hero`,
    children: (p) => {
      let chipX = 48
      const chipEls = chips.map((c, i) => {
        const cw = Math.min(wide(c) * 7.2 + 26, 230)
        const el = `<g transform="translate(${chipX},${chipsTop})"><g${motion ? ` style="animation:sk-rise .5s ease-out both;animation-delay:${0.6 + i * 0.08}s"` : ''}>
      <rect width="${cw}" height="28" rx="14" fill="${p.ink}" fill-opacity="0.08"/>
      <text x="${cw / 2}" y="18.5" text-anchor="middle" font-size="12" fill="${p.muted}">${esc(clampText(c, 30))}</text>
    </g></g>`
        chipX += cw + 8
        return el
      }).join('')

      return `
  <text x="48" y="82" font-size="42" font-weight="700" fill="${p.ink}" letter-spacing="-1">${esc(nameText)}</text>
  ${motion ? `<rect x="${48 + nameWidth + 8}" y="56" width="3" height="30" fill="${p.accent}" style="animation:sk-blink 1.1s steps(1,end) infinite"/>` : ''}
  <text x="48" y="112" font-size="15" fill="${p.accent}" class="mono"${motion ? ` style="animation:sk-rise .5s ease-out both;animation-delay:.25s"` : ''}>@${esc(profile.login)}</text>
  ${bio.map((line, i) => `<text x="48" y="${142 + i * 19}" font-size="14" fill="${p.muted}"${motion ? ` style="animation:sk-rise .5s ease-out both;animation-delay:${0.3 + i * 0.1}s"` : ''}>${esc(line)}</text>`).join('')}
  ${chipEls}
  <g transform="translate(688,${h / 2 - 60})">
    <circle cx="58" cy="58" r="57" fill="none" stroke="${p.accent}" stroke-opacity="0.28" stroke-width="2"${motion ? ` style="animation:sk-pulse 4s ease-in-out infinite"` : ''}/>
    <circle cx="58" cy="58" r="45" fill="${p.ink}" fill-opacity="0.06"/>
    <text x="58" y="58" text-anchor="middle" font-size="26" font-weight="700" fill="${p.ink}" class="mono">${esc(fmt(profile.stars))}</text>
    <text x="58" y="80" text-anchor="middle" font-size="10" letter-spacing="2" fill="${p.muted}">STARS</text>
  </g>`
    },
  })
}

function sectionAvatar(profile, avatarData, theme, mode, motion) {
  const w = 860, h = 220
  const since = new Date(profile.createdAt).getFullYear()
  const status = profile.hireable ? 'open to work' : profile.bio ? clampText(profile.bio, 46) : 'building in public'

  return frame({
    w, h, theme, mode, key: 'avatar', motion, title: `${profile.name} avatar card`,
    children: (p) => `
  <g transform="translate(48,38)">
    ${motion ? `<circle class="sk-spin" cx="72" cy="72" r="72" fill="none" stroke="${p.accent}" stroke-opacity="0.25" stroke-width="1.5" stroke-dasharray="6 10" style="animation:sk-spin 22s linear infinite"/>` : ''}
    <circle cx="72" cy="72" r="62" fill="${p.ink}" fill-opacity="0.08"/>
    ${avatarData
      ? `<clipPath id="av-${esc(profile.login)}"><circle cx="72" cy="72" r="58"/></clipPath>
         <image x="14" y="14" width="116" height="116" href="${avatarData}" clip-path="url(#av-${esc(profile.login)})" preserveAspectRatio="xMidYMid slice"/>`
      : `<text x="72" y="82" text-anchor="middle" font-size="40" font-weight="700" fill="${p.accent}">${esc(profile.login.slice(0, 2).toUpperCase())}</text>`}
    <circle class="sk-spin" cx="72" cy="72" r="58" fill="none" stroke="${p.accent}" stroke-width="2.5" stroke-opacity="0.85" stroke-dasharray="${motion ? '260 104' : '0'}"${motion ? ` style="animation:sk-spin 6s linear infinite"` : ''}/>
    <circle cx="130" cy="126" r="8" fill="${p.accent}" stroke="${p.bg1}" stroke-width="2.5"${motion ? ` style="animation:sk-pulse 2.4s ease-in-out infinite"` : ''}/>
  </g>
  <text x="228" y="88" font-size="32" font-weight="700" fill="${p.ink}" letter-spacing="-0.5">${esc(clampText(profile.name, 24))}</text>
  <text x="228" y="114" font-size="14" fill="${p.accent}" class="mono">@${esc(profile.login)}</text>
  <text x="228" y="142" font-size="13" fill="${p.muted}">${esc(status)}</text>
  <g transform="translate(228,160)">
    ${[
      ['REPOS', fmt(profile.publicRepos)],
      ['STARS', fmt(profile.stars)],
      ['FOLLOWERS', fmt(profile.followers)],
      ['SINCE', String(since)],
    ].map(([k, v], i) => `
      <g transform="translate(${i * 148},0)"><g${motion ? ` style="animation:sk-rise .5s ease-out both;animation-delay:${0.15 + i * 0.07}s"` : ''}>
        <text x="0" y="14" font-size="16" font-weight="600" fill="${p.ink}" class="mono">${esc(v)}</text>
        <text x="0" y="30" font-size="9" letter-spacing="1.2" fill="${p.muted}">${k}</text>
      </g></g>`).join('')}
  </g>`,
  })
}

function sectionTicker(profile, theme, mode, motion) {
  const w = 860, h = 54
  const langs = Object.entries(profile.languages).sort((a, b) => b[1] - a[1]).map(([k]) => k)
  const extra = profile.topRepos.slice(0, 2).map((r) => r.name)
  const items = [...langs, ...extra, 'open source', 'github'].slice(0, 9)
  const list = items.length ? items : ['github', 'open source']

  return frame({
    w, h, theme, mode, key: 'ticker', motion, title: `${profile.login} tech ticker`,
    children: (p) => {
      const gap = 26
      const buildRow = (offset = 0) => {
        let x = offset
        return list.map((item, i) => {
          const label = item.toUpperCase()
          const el = `<g transform="translate(${x},0)">
            <circle cx="0" cy="${h / 2}" r="3" fill="${i % 2 ? p.accent2 : p.accent}"/>
            <text x="12" y="${h / 2 + 4}" font-size="11.5" letter-spacing="2.2" fill="${p.muted}">${esc(label)}</text>
          </g>`
          x += wide(label) * 8.4 + gap
          return el
        }).join('')
      }
      const rowWidth = list.reduce((a, item) => a + wide(item.toUpperCase()) * 8.4 + gap, 0)
      const content = motion
        ? `<g style="animation:sk-marquee ${Math.max(14, rowWidth / 34)}s linear infinite">${buildRow(0)}${buildRow(rowWidth)}</g>`
        : buildRow(0)

      return `
  <defs>
    <linearGradient id="tkfade" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#fff" stop-opacity="0"/>
      <stop offset="0.06" stop-color="#fff"/>
      <stop offset="0.94" stop-color="#fff"/>
      <stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </linearGradient>
    <mask id="tkmask"><rect width="${w}" height="${h}" fill="url(#tkfade)"/></mask>
  </defs>
  <g mask="url(#tkmask)">${content}</g>`
    },
  })
}

function sectionStats(profile, theme, mode, motion) {
  const w = 860, h = 236
  const tiles = [
    ['REPOSITORIES', fmt(profile.publicRepos)],
    ['STARS EARNED', fmt(profile.stars)],
    ['FOLLOWERS', fmt(profile.followers)],
    ['FOLLOWING', fmt(profile.following)],
  ]
  const tileW = 186, gap = 12
  return frame({
    w, h, theme, mode, key: 'stats', motion, title: `${profile.login} GitHub statistics`,
    children: (p) => `
  <text x="48" y="52" font-size="12" letter-spacing="2.6" fill="${p.muted}">GITHUB IN NUMBERS</text>
  ${tiles.map(([label, value], i) => `
    <g transform="translate(${48 + i * (tileW + gap)},74)"><g${motion ? ` style="animation:sk-rise .55s ease-out both;animation-delay:${0.08 + i * 0.09}s"` : ''}>
      <rect width="${tileW}" height="122" rx="14" fill="${p.ink}" fill-opacity="0.055" stroke="${p.ink}" stroke-opacity="0.1"/>
      <rect x="0" y="0" width="4" height="122" rx="2" fill="${i % 2 ? p.accent2 : p.accent}"/>
      <text x="22" y="66" font-size="38" font-weight="700" fill="${p.ink}" class="mono">${esc(value)}</text>
      <text x="22" y="94" font-size="10.5" letter-spacing="1.6" fill="${p.muted}">${label}</text>
    </g></g>`).join('')}
  <text x="48" y="222" font-size="11" fill="${p.muted}" opacity="0.75">${esc(fmt(profile.followers + profile.stars))} people have interacted with this work · member since ${esc(new Date(profile.createdAt).getFullYear())}</text>`,
  })
}

function sectionStack(profile, theme, mode, motion) {
  const entries = Object.entries(profile.languages).sort((a, b) => b[1] - a[1]).slice(0, 6)
  const total = entries.reduce((a, [, n]) => a + n, 0) || 1
  const h = entries.length ? Math.max(160, 96 + entries.length * 22) : 120

  return frame({
    w: 860, h, theme, mode, key: 'stack', motion, title: `${profile.login} language stack`,
    children: (p) => entries.length ? `
  <text x="48" y="52" font-size="12" letter-spacing="2.6" fill="${p.muted}">LANGUAGE STACK</text>
  ${entries.map(([lang, n], i) => {
    const pct = n / total
    const y = 78 + i * 22
    const barW = Math.max(10, 560 * pct)
    const color = LANG_COLORS[lang] || p.accent
    return `<g>
      <text x="48" y="${y + 6}" font-size="12" fill="${p.ink}" opacity="0.9">${esc(clampText(lang, 16))}</text>
      <rect x="150" y="${y - 4}" width="560" height="9" rx="4.5" fill="${p.ink}" fill-opacity="0.09"/>
      <rect x="150" y="${y - 4}" width="${motion ? 0 : barW}" height="9" rx="4.5" fill="${color}">
        ${motion ? `<animate attributeName="width" from="0" to="${barW}" dur="1s" begin="${0.15 + i * 0.08}s" fill="freeze" calcMode="spline" keySplines="0.2 0 0.2 1"/>` : ''}
      </rect>
      <text x="${150 + 560 + 14}" y="${y + 5}" font-size="11" fill="${p.muted}" class="mono"${motion ? ` style="animation:sk-rise .4s ease-out both;animation-delay:${0.5 + i * 0.06}s"` : ''}>${(pct * 100).toFixed(0)}%</text>
    </g>`
  }).join('')}
  <text x="48" y="${78 + entries.length * 22 + 14}" font-size="11" fill="${p.muted}" opacity="0.7">measured across ${profile.publicRepos} public repositories</text>
  ` : `<text x="48" y="66" font-size="13" fill="${p.muted}">No public languages yet.</text>`,
  })
}

function sectionProjects(profile, theme, mode, motion) {
  const repos = profile.topRepos.slice(0, 4)
  const h = 96 + Math.max(repos.length, 1) * 76
  return frame({
    w: 860, h, theme, mode, key: 'projects', motion, title: `${profile.login} featured projects`,
    children: (p) => `
  <text x="48" y="52" font-size="12" letter-spacing="2.6" fill="${p.muted}">FEATURED PROJECTS</text>
  ${repos.length ? repos.map((r, i) => `
    <g transform="translate(48,${68 + i * 76})"><g${motion ? ` style="animation:sk-rise .5s ease-out both;animation-delay:${0.06 + i * 0.08}s"` : ''}>
      <rect width="764" height="64" rx="12" fill="${p.ink}" fill-opacity="0.05" stroke="${p.ink}" stroke-opacity="0.08"/>
      <text x="20" y="27" font-size="15" font-weight="600" fill="${p.ink}">${esc(clampText(r.name, 34))}</text>
      <text x="20" y="47" font-size="12" fill="${p.muted}">${esc(clampText(r.description || 'No description provided.', 84))}</text>
      ${r.language ? `<circle cx="600" cy="23" r="5" fill="${LANG_COLORS[r.language] || p.accent}"/><text x="612" y="27" font-size="11.5" fill="${p.muted}">${esc(clampText(r.language, 14))}</text>` : ''}
      <text x="724" y="27" text-anchor="end" font-size="12.5" fill="${p.accent}" class="mono">★ ${esc(fmt(r.stars))}</text>
    </g></g>`).join('') : `<text x="48" y="98" font-size="13" fill="${p.muted}">No public repositories to show.</text>`}`,
  })
}

function sectionHighlights(profile, theme, mode, motion) {
  const w = 860, h = 168
  const topLang = Object.entries(profile.languages).sort((a, b) => b[1] - a[1])[0]?.[0] || '—'
  const topRepo = profile.topRepos[0]
  const items = [
    ['PRIMARY LANGUAGE', topLang],
    ['TOP PROJECT', topRepo ? clampText(topRepo.name, 18) : '—'],
    ['TOP PROJECT STARS', topRepo ? fmt(topRepo.stars) : '0'],
  ]
  return frame({
    w, h, theme, mode, key: 'highlights', motion, title: `${profile.login} highlights`,
    children: (p) => `
  <text x="48" y="52" font-size="12" letter-spacing="2.6" fill="${p.muted}">HIGHLIGHTS</text>
  ${items.map(([label, value], i) => `
    <g transform="translate(${48 + i * 258},70)"><g${motion ? ` style="animation:sk-rise .5s ease-out both;animation-delay:${0.1 + i * 0.09}s"` : ''}>
      <rect width="244" height="74" rx="14" fill="${p.ink}" fill-opacity="0.055" stroke="${p.ink}" stroke-opacity="0.1"/>
      <text x="18" y="32" font-size="10" letter-spacing="1.4" fill="${p.muted}">${label}</text>
      <text x="18" y="58" font-size="19" font-weight="600" fill="${i === 0 ? p.accent : p.ink}">${esc(value)}</text>
    </g></g>`).join('')}`,
  })
}

function sectionHeatmap(profile, contributions, theme, mode, motion) {
  const w = 860, h = 210
  const cell = 11, gap = 3, step = cell + gap
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const start = new Date(today)
  start.setDate(start.getDate() - 363)
  start.setDate(start.getDate() - start.getDay())

  const byDate = new Map((contributions || []).map((c) => [c.date, c]))
  const cols = []
  const cursor = new Date(start)
  while (cursor <= today) {
    const col = []
    for (let d = 0; d < 7; d++) {
      const day = new Date(cursor)
      day.setDate(day.getDate() + d)
      if (day > today) { col.push(null); continue }
      const key = day.toISOString().slice(0, 10)
      col.push(byDate.get(key) || { date: key, count: 0, level: 0 })
    }
    cols.push(col)
    cursor.setDate(cursor.getDate() + 7)
  }

  const total = (contributions || []).reduce((a, c) => a + (c.count || 0), 0)
  const x0 = 62, y0 = 72
  const maxCols = Math.floor((w - x0 - 24) / step)

  return frame({
    w, h, theme, mode, key: 'heatmap', motion, title: `${profile.login} contribution graph`,
    children: (p) => `
  <text x="48" y="38" font-size="12" letter-spacing="2.6" fill="${p.muted}">CONTRIBUTIONS · LAST 12 MONTHS</text>
  <text x="${w - 48}" y="38" text-anchor="end" font-size="13" fill="${p.ink}" class="mono">${contributions ? esc(fmt(total) + ' total') : 'unavailable'}</text>
  ${['M', 'W', 'F'].map((d, i) => `<text x="46" y="${y0 + 4 + i * 2 * step + 3.5}" font-size="8.5" fill="${p.muted}" opacity="0.8">${d}</text>`).join('')}
  ${cols.slice(0, maxCols).map((col, ci) => col.map((c, ri) => {
    if (!c) return ''
    const op = [0.07, 0.3, 0.5, 0.72, 1][Math.min(4, Math.max(0, c.level || 0))]
    const delay = (ci * 0.006 + ri * 0.004).toFixed(2)
    return `<rect x="${x0 + ci * step}" y="${y0 + ri * step}" width="${cell}" height="${cell}" rx="2.5" fill="${c.level > 0 ? p.accent : p.ink}" fill-opacity="${op}"${motion ? ` class="sk-pop" style="animation:sk-pop .3s ease-out both;animation-delay:${delay}s"` : ''}/>`
  }).join('')).join('')}
  <g transform="translate(${x0},${y0 + 7 * step + 18})">
    <text x="0" y="4" font-size="9.5" fill="${p.muted}">less</text>
    ${[0, 1, 2, 3, 4].map((l) => `<rect x="${34 + l * 14}" y="-5" width="10" height="10" rx="2" fill="${l ? p.accent : p.ink}" fill-opacity="${[0.07, 0.3, 0.5, 0.72, 1][l]}"/>`).join('')}
    <text x="${34 + 5 * 14 + 4}" y="4" font-size="9.5" fill="${p.muted}">more</text>
  </g>`,
  })
}

function sectionFooter(profile, theme, mode, motion) {
  const w = 860, h = 76
  return frame({
    w, h, theme, mode, key: 'footer', motion, title: 'profile footer',
    children: (p) => `
  <text x="48" y="34" font-size="12" fill="${p.muted}">Profile README generated from public GitHub data.</text>
  <text x="48" y="54" font-size="11.5" fill="${p.ink}" opacity="0.8" class="mono">github.com/${esc(profile.login)}</text>
  <text x="${w - 48}" y="44" text-anchor="end" font-size="11" fill="${p.accent}">✦ skinline</text>`,
  })
}

function renderSection(type, ctx) {
  const { profile, contributions, avatarData, theme, mode, motion } = ctx
  switch (type) {
    case 'hero': return sectionHero(profile, theme, mode, motion)
    case 'avatar': return sectionAvatar(profile, avatarData, theme, mode, motion)
    case 'ticker': return sectionTicker(profile, theme, mode, motion)
    case 'stats': return sectionStats(profile, theme, mode, motion)
    case 'stack': return sectionStack(profile, theme, mode, motion)
    case 'projects': return sectionProjects(profile, theme, mode, motion)
    case 'highlights': return sectionHighlights(profile, theme, mode, motion)
    case 'heatmap': return sectionHeatmap(profile, contributions, theme, mode, motion)
    case 'footer': return sectionFooter(profile, theme, mode, motion)
    default: {
      const err = new Error(`unknown section: ${type}`); err.status = 404; throw err
    }
  }
}

/* ----------------------------------------------------------------------------
 * Resolution
 * ------------------------------------------------------------------------- */

function resolveTemplate(slug) {
  return TEMPLATES.find((t) => t.slug === slug) || TEMPLATES[0]
}

function sectionMeta(type, profile) {
  return {
    alt: {
      hero: `${profile.name} — GitHub profile`,
      avatar: `${profile.name} — avatar card`,
      ticker: `${profile.name} — technology stack`,
      stats: `${profile.name} on GitHub in numbers`,
      stack: `${profile.name} language stack`,
      projects: `${profile.name} featured projects`,
      highlights: `${profile.name} highlights`,
      heatmap: `${profile.name} contributions in the last year`,
      footer: `${profile.name} — profile footer`,
    }[type] || type,
  }
}

function buildMarkdown(base, ctx) {
  const blocks = ctx.sections.map((type) => {
    const q = new URLSearchParams({
      username: ctx.profile.login,
      theme: ctx.theme,
      mode: ctx.mode,
      motion: ctx.motion ? 'on' : 'off',
    })
    return `<p align="center">\n  <img src="${base}/api/section/${type}?${q}" alt="${esc(sectionMeta(type, ctx.profile).alt)}" width="100%" />\n</p>`
  })
  return `<!-- ${ctx.profile.name} · built with skinline -->\n${blocks.join('\n\n')}\n\n<p align="center"><sub>built with <a href="${base}">skinline</a></sub></p>\n`
}

function buildPreviewHtml(base, ctx) {
  const { profile, sections, theme, mode } = ctx
  const blocks = sections.map((type) => {
    const q = new URLSearchParams({
      username: profile.login,
      theme,
      mode,
      motion: ctx.motion ? 'on' : 'off',
      v: String(Date.now()),
    })
    return `<img src="${base}/api/section/${type}?${q}" alt="${esc(sectionMeta(type, profile).alt)}" width="860" />`
  })
  return `<!doctype html>
<html><head><meta charset="utf-8"/>
<style>
  body { margin:0; padding:18px 14px 28px; background:#0d1117; font-family: ui-sans-serif, -apple-system, 'Segoe UI', Roboto, sans-serif; }
  .sheet { max-width: 860px; margin: 0 auto; }
  .head { display:flex; align-items:center; gap:10px; margin: 0 0 18px 2px; color:#8b949e; font-size:12px; }
  .dot { width:8px; height:8px; border-radius:50%; background:#3fb950; box-shadow:0 0 10px #3fb95088; animation: pulse 2.4s ease-in-out infinite; }
  @keyframes pulse { 0%,100% { opacity:1 } 50% { opacity:.35 } }
  .readme { background:${mode === 'light' ? '#ffffff' : '#0d1117'}; border:1px solid ${mode === 'light' ? '#d0d7de' : '#30363d'}; border-radius:10px; padding: 16px; }
  .readme img { display:block; width:100%; height:auto; border-radius:10px; margin: 0 0 12px; animation: rise .45s ease-out both; }
  .readme img:nth-child(2) { animation-delay: .05s } .readme img:nth-child(3) { animation-delay: .1s }
  .readme img:nth-child(4) { animation-delay: .15s } .readme img:nth-child(5) { animation-delay: .2s }
  @keyframes rise { from { opacity:0; transform: translateY(10px) } to { opacity:1; transform:none } }
  .readme img:last-child { margin-bottom:0; }
</style></head>
<body><div class="sheet">
<div class="head"><span class="dot"></span> README.md — live preview</div>
<div class="readme">${blocks.join('\n')}</div>
</div></body></html>`
}

/* ----------------------------------------------------------------------------
 * HTTP
 * ------------------------------------------------------------------------- */

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
}

function send(res, status, body, type = 'application/json; charset=utf-8', extra = {}) {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', ...extra })
  res.end(body)
}

function readParams(url) {
  const username = (url.searchParams.get('username') || '').trim()
  const template = resolveTemplate(url.searchParams.get('template') || 'showcase')
  const theme = (url.searchParams.get('theme') || template.theme).toLowerCase()
  const mode = url.searchParams.get('mode') === 'light' ? 'light' : url.searchParams.get('mode') === 'dark' ? 'dark' : template.mode
  const motion = (url.searchParams.get('motion') || 'on') !== 'off'
  const requested = url.searchParams.get('sections')
  const sections = requested
    ? requested.split(',').map((s) => s.trim()).filter((s) => SECTIONS.includes(s))
    : template.sections
  return { username, template, theme, mode, motion, sections }
}

async function handle(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`)
  const pathname = decodeURIComponent(url.pathname)

  if (pathname === '/healthz') {
    return send(res, 200, JSON.stringify({
      status: 'ok',
      uptime: Math.round(process.uptime()),
      cacheEntries: cache.size,
    }))
  }

  if (pathname === '/api/meta') {
    return send(res, 200, JSON.stringify({
      themes: Object.fromEntries(Object.entries(THEMES).map(([k, v]) => [k, { label: v.label, dark: v.dark, light: v.light }])),
      templates: TEMPLATES,
      sections: SECTIONS.map((type) => ({
        type,
        label: SECTION_LABELS[type],
        height: SECTION_HEIGHT[type] || 200,
      })),
    }))
  }

  if (pathname.startsWith('/api/section/')) {
    const type = pathname.split('/')[3] || 'hero'
    const { username, theme, mode, motion } = readParams(url)
    try {
      const profile = await fetchProfile(username)
      const contributions = type === 'heatmap' ? await fetchContributions(username) : null
      const avatarData = type === 'avatar' ? await fetchAvatarDataUri(profile.avatar) : ''
      const svg = renderSection(type, { profile, contributions, avatarData, theme, mode, motion })
      return send(res, 200, svg, 'image/svg+xml; charset=utf-8', {
        'Cache-Control': 'public, max-age=300',
        'Access-Control-Allow-Origin': '*',
      })
    } catch (err) {
      return send(res, err.status || 500, renderErrorSvg(err, username, theme, mode), 'image/svg+xml; charset=utf-8', {
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
      })
    }
  }

  if (pathname === '/api/render' || pathname === '/api/readme') {
    const { username, theme, mode, motion, sections } = readParams(url)
    const base = (url.searchParams.get('base') || `${url.protocol}//${req.headers.host || 'localhost'}`).replace(/\/$/, '')
    try {
      const profile = await fetchProfile(username)
      const contributions = sections.includes('heatmap') ? await fetchContributions(username) : null
      const ctx = {
        profile, contributions, avatarData: '', sections, theme, mode, motion,
        username: profile.login, base,
      }
      const markdown = buildMarkdown(base, ctx)
      if (pathname === '/api/readme') return send(res, 200, markdown, 'text/markdown; charset=utf-8')
      return send(res, 200, JSON.stringify({
        profile: {
          login: profile.login, name: profile.name, bio: profile.bio,
          stars: profile.stars, repos: profile.publicRepos, followers: profile.followers,
        },
        theme, mode, motion, sections,
        urls: sections.map((type) => ({
          type,
          url: `${base}/api/section/${type}?${new URLSearchParams({ username: profile.login, theme, mode, motion: motion ? 'on' : 'off' })}`,
          alt: sectionMeta(type, profile).alt,
        })),
        markdown,
        html: buildPreviewHtml(base, ctx),
      }))
    } catch (err) {
      return send(res, err.status || 502, JSON.stringify({
        error: err.status === 404 ? 'profile not found'
          : err.status === 429 ? 'GitHub rate limit reached — set GITHUB_TOKEN'
          : err.status === 400 ? 'invalid username'
          : 'could not load profile',
        username,
      }))
    }
  }

  let rel = pathname === '/' ? '/index.html' : pathname
  const filePath = path.join(PUBLIC_DIR, path.normalize(rel).replace(/^([.][.][/\\])+/, ''))
  if (!filePath.startsWith(PUBLIC_DIR)) return send(res, 403, 'Forbidden', 'text/plain')
  try {
    const data = await fs.readFile(filePath)
    return send(res, 200, data, MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream')
  } catch {
    return send(res, 404, 'Not found', 'text/plain; charset=utf-8')
  }
}

function renderErrorSvg(err, username, theme, mode) {
  const p = palette(theme, mode)
  const msg = err.status === 404
    ? `No GitHub user named “${clampText(username, 40)}”`
    : err.status === 429 ? 'GitHub rate limit reached' : 'Could not load that profile right now'
  const hint = err.status === 429 ? 'Set GITHUB_TOKEN on the server for a higher limit.' : 'Check the username and try again.'
  return `<svg xmlns="http://www.w3.org/2000/svg" width="860" height="160" viewBox="0 0 860 160">
  <rect width="860" height="160" rx="14" fill="${p.bg1}"/>
  <rect x="0.5" y="0.5" width="859" height="159" rx="14" fill="none" stroke="${p.ink}" stroke-opacity="0.15"/>
  <text x="430" y="76" text-anchor="middle" font-size="16" font-weight="600" fill="${p.ink}" font-family="ui-sans-serif, system-ui, sans-serif">${esc(msg)}</text>
  <text x="430" y="102" text-anchor="middle" font-size="12" fill="${p.muted}" font-family="ui-sans-serif, system-ui, sans-serif">${esc(hint)}</text>
</svg>`
}

const server = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' })
    return res.end()
  }
  handle(req, res).catch((err) => {
    console.error(err)
    if (!res.headersSent) send(res, 500, 'Internal error', 'text/plain; charset=utf-8')
    else res.end()
  })
})

server.listen(PORT, () => {
  console.log(`\n  skinline running → http://localhost:${PORT}`)
  console.log(`  ${GITHUB_TOKEN ? 'GitHub token detected (5000 req/hr)' : 'No GITHUB_TOKEN set (60 req/hr, may rate-limit)'}\n`)
})
