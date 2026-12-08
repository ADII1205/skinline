/* skinline — builder UI */

const $ = (sel) => document.querySelector(sel)
const $$ = (sel) => [...document.querySelectorAll(sel)]

const SUGGESTIONS = ['antfu', 'torvalds', 'sindresorhus', 'gaearon', 'addyosmani', 'tj']

const state = {
  username: 'antfu',
  template: 'showcase',
  theme: 'aurora',
  mode: 'dark',
  motion: true,
  sections: [],
  base: location.origin,
}

let meta = null
let lastMarkdown = ''
let debounceId = 0
let requestId = 0
let previewTimer = 0

/* ---------------- persistence ---------------- */

const KEY = 'skinline.state.v1'

function loadState() {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return
    const saved = JSON.parse(raw)
    for (const k of Object.keys(state)) {
      if (saved[k] !== undefined) state[k] = saved[k]
    }
  } catch { /* ignore */ }
}

function saveState() {
  try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* ignore */ }
}

/* ---------------- meta-driven UI ---------------- */

function templateBySlug(slug) {
  return meta.templates.find((t) => t.slug === slug) || meta.templates[0]
}

function renderTemplates() {
  const host = $('#templates')
  host.innerHTML = ''
  for (const t of meta.templates) {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'template'
    b.setAttribute('aria-pressed', String(t.slug === state.template))
    b.innerHTML = `<span class="t-name">${t.label}</span><span class="t-meta">${t.sections.length} sections · ${t.theme}</span>`
    b.title = t.blurb
    b.addEventListener('click', () => {
      state.template = t.slug
      state.theme = t.theme
      state.mode = t.mode
      state.sections = [...t.sections]
      syncControls()
      saveState()
      renderNow()
    })
    host.appendChild(b)
  }
}

function renderThemes() {
  const host = $('#themes')
  host.innerHTML = ''
  for (const [name, th] of Object.entries(meta.themes)) {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'theme'
    b.setAttribute('aria-pressed', String(name === state.theme))
    b.title = th.label
    const p = state.mode === 'light' ? th.light : th.dark
    b.innerHTML = `
      <span class="swatch" style="background:linear-gradient(135deg,${p.bg1},${p.bg2})">
        <i style="background:${p.accent}"></i>
      </span>
      <span class="th-label">${th.label}</span>`
    b.addEventListener('click', () => {
      state.theme = name
      saveState()
      syncControls()
      renderNow()
    })
    host.appendChild(b)
  }
}

function renderSections() {
  const host = $('#sections')
  host.innerHTML = ''
  const template = templateBySlug(state.template)
  for (const s of meta.sections) {
    const id = `sec-${s.type}`
    const row = document.createElement('label')
    row.className = 'section-row'
    row.htmlFor = id
    const checked = state.sections.includes(s.type) ? 'checked' : ''
    row.innerHTML = `
      <input type="checkbox" id="${id}" value="${s.type}" ${checked} />
      <span class="box" aria-hidden="true"></span>
      <span class="s-name">${s.label}</span>
      <span class="s-dim">${s.height}px</span>`
    row.querySelector('input').addEventListener('change', (e) => {
      const type = e.target.value
      if (e.target.checked && !state.sections.includes(type)) {
        state.sections = meta.sections.map((x) => x.type).filter((t) => t === type || state.sections.includes(t))
      } else if (!e.target.checked) {
        state.sections = state.sections.filter((t) => t !== type)
      }
      saveState()
      renderNow()
    })
    host.appendChild(row)
  }
  $('#templateBlurb').textContent = template.blurb
  $('#resetSections').onclick = () => {
    state.sections = [...templateBySlug(state.template).sections]
    renderSections()
    saveState()
    renderNow()
  }
}

function syncControls() {
  $('#username').value = state.username
  $('#baseUrl').value = state.base
  $$('.seg-btn[data-mode]').forEach((b) => b.classList.toggle('active', b.dataset.mode === state.mode))
  $$('#motionSeg .seg-btn').forEach((b) => {
    b.classList.toggle('active', (b.dataset.motion === 'on') === state.motion)
  })
  $$('#templates .template').forEach((b, i) => {
    b.setAttribute('aria-pressed', String(meta.templates[i].slug === state.template))
  })
  $$('#themes .theme').forEach((b, i) => {
    const name = Object.keys(meta.themes)[i]
    b.setAttribute('aria-pressed', String(name === state.theme))
    const th = meta.themes[name]
    const p = state.mode === 'light' ? th.light : th.dark
    const sw = b.querySelector('.swatch')
    if (sw) sw.style.background = `linear-gradient(135deg,${p.bg1},${p.bg2})`
  })
  $$('#sections input').forEach((input) => {
    input.checked = state.sections.includes(input.value)
  })
  $('#templateBlurb').textContent = templateBySlug(state.template).blurb
}

/* ---------------- rendering ---------------- */

function status(text, kind = '') {
  const el = $('#status')
  el.textContent = text
  el.className = 'status ' + kind
}

function setBusy(on) {
  $('#loadBtn').disabled = on
  $('#loadBtn').textContent = on ? 'Working…' : 'Generate'
}

function buildQuery() {
  const params = new URLSearchParams({
    username: state.username.trim(),
    template: state.template,
    theme: state.theme,
    mode: state.mode,
    motion: state.motion ? 'on' : 'off',
    sections: state.sections.join(','),
    base: state.base.replace(/\/$/, ''),
  })
  return params.toString()
}

async function renderNow() {
  const username = state.username.trim()
  if (!username) return

  const id = ++requestId
  setBusy(true)
  status('rendering…', 'busy')
  $('#skeleton').hidden = false
  $('#preview').style.opacity = '0'

  try {
    const res = await fetch(`/api/render?${buildQuery()}`)
    const data = await res.json()
    if (id !== requestId) return

    if (!res.ok) {
      status(data.error || 'failed', 'error')
      setBusy(false)
      $('#skeleton').hidden = true
      $('#preview').style.opacity = '1'
      showError(data.error || 'Could not load that profile.')
      return
    }

    lastMarkdown = data.markdown
    $('#mdOut').textContent = data.markdown

    const preview = $('#preview')
    clearTimeout(previewTimer)
    const reveal = () => {
      $('#skeleton').hidden = true
      preview.style.opacity = '1'
    }
    preview.onload = reveal
    preview.srcdoc = data.html
    previewTimer = setTimeout(reveal, 2500)

    status(`${data.profile.name} · @${data.profile.login} · ${data.sections.length} sections`, '')
    $('#limitPill').textContent = 'live'
    $('#limitPill').title = 'Rendered from the live GitHub API'
  } catch (err) {
    if (id !== requestId) return
    status('network error', 'error')
    $('#skeleton').hidden = true
    $('#preview').style.opacity = '1'
    showError('Could not reach the skinline server.')
  } finally {
    if (id === requestId) setBusy(false)
  }
}

function showError(message) {
  $('#preview').srcdoc = `<!doctype html><html><body style="margin:0;display:grid;place-items:center;height:100%;background:#0d1117;font-family:system-ui,sans-serif;color:#8b949e">
    <div style="text-align:center;padding:32px">
      <p style="color:#f85149;font-size:14px;font-weight:600;margin:0 0 8px">${message}</p>
      <p style="font-size:12px;margin:0">Check the username and try again.</p>
    </div></body></html>`
  $('#mdOut').textContent = `<!-- ${message} -->`
}

function scheduleRender() {
  clearTimeout(debounceId)
  debounceId = setTimeout(renderNow, 450)
}

/* ---------------- clipboard / download ---------------- */

let toastId = 0
function toast(message) {
  const el = $('#toast')
  el.textContent = message
  el.classList.add('show')
  clearTimeout(toastId)
  toastId = setTimeout(() => el.classList.remove('show'), 1800)
}

async function copyMarkdown() {
  if (!lastMarkdown) return
  try {
    await navigator.clipboard.writeText(lastMarkdown)
    toast('Markdown copied')
  } catch {
    const ta = document.createElement('textarea')
    ta.value = lastMarkdown
    document.body.appendChild(ta)
    ta.select()
    document.execCommand('copy')
    ta.remove()
    toast('Markdown copied')
  }
}

function downloadMarkdown() {
  if (!lastMarkdown) return
  const blob = new Blob([lastMarkdown], { type: 'text/markdown;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = 'README.md'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  toast('README.md downloaded')
}

/* ---------------- wiring ---------------- */

function wire() {
  $('#buildForm').addEventListener('submit', (e) => e.preventDefault())

  $('#username').addEventListener('input', (e) => {
    state.username = e.target.value
    saveState()
    scheduleRender()
  })

  $('#baseUrl').addEventListener('input', (e) => {
    state.base = e.target.value.trim() || location.origin
    saveState()
    scheduleRender()
  })

  $('#loadBtn').addEventListener('click', renderNow)

  $$('.seg-btn[data-mode]').forEach((b) => {
    b.addEventListener('click', () => {
      state.mode = b.dataset.mode
      saveState()
      syncControls()
      renderNow()
    })
  })

  $$('#motionSeg .seg-btn').forEach((b) => {
    b.addEventListener('click', () => {
      state.motion = b.dataset.motion === 'on'
      saveState()
      syncControls()
      renderNow()
    })
  })

  // WAI-ARIA tabs: click and arrow keys both switch panes, and only the
  // selected tab is in the tab order (roving tabindex).
  const tabs = $$('.tab')
  function selectTab(tab, { focus = false } = {}) {
    for (const t of tabs) {
      const selected = t === tab
      t.classList.toggle('active', selected)
      t.setAttribute('aria-selected', String(selected))
      t.tabIndex = selected ? 0 : -1
    }
    $('#pane-preview').classList.toggle('hidden', tab.dataset.tab !== 'preview')
    $('#pane-markdown').classList.toggle('hidden', tab.dataset.tab !== 'markdown')
    if (focus) tab.focus()
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectTab(tab))
    tab.addEventListener('keydown', (event) => {
      const last = tabs.length - 1
      let next = null
      if (event.key === 'ArrowRight') next = index === last ? 0 : index + 1
      else if (event.key === 'ArrowLeft') next = index === 0 ? last : index - 1
      else if (event.key === 'Home') next = 0
      else if (event.key === 'End') next = last
      if (next === null) return
      event.preventDefault()
      selectTab(tabs[next], { focus: true })
    })
  })

  $('#copyBtn').addEventListener('click', copyMarkdown)
  $('#downloadBtn').addEventListener('click', downloadMarkdown)

  const chips = $('#suggestions')
  for (const name of SUGGESTIONS) {
    const c = document.createElement('button')
    c.type = 'button'
    c.className = 'chip'
    c.textContent = name
    c.addEventListener('click', () => {
      state.username = name
      $('#username').value = name
      saveState()
      renderNow()
    })
    chips.appendChild(c)
  }

  window.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'c' && document.activeElement === document.body) {
      copyMarkdown()
    }
  })
}

async function boot() {
  loadState()
  if (state.base === location.origin) state.base = location.origin

  const res = await fetch('/api/meta')
  meta = await res.json()

  if (!state.sections.length) state.sections = [...templateBySlug(state.template).sections]
  if (!meta.themes[state.theme]) state.theme = 'aurora'

  renderTemplates()
  renderThemes()
  renderSections()
  wire()
  syncControls()
  renderNow()
}

boot()
