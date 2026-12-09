# skinline

**Turn a GitHub username into a finished profile README — animated, themed, and built from your real public data.**

No sign-in, no dashboard, no database. One Node process serves a builder UI and a set of
SVG "section" endpoints that your README points at, so your profile stays in sync with
your actual repositories, stars and contributions..

![skinline builder](docs/builder.png)

---

## Why it's different

Most README generators hand you a wall of Markdown with hard-coded numbers that go stale
the day you publish them. skinline renders every section **on request** from the GitHub
API, so a section is always current:

```html
<img src="https://your-host/api/section/stats?username=you&theme=aurora" />
```

That also means themes, light/dark and animation are just query parameters — no rebuild,
no re-authoring.

## Features

- **9 templates** — Showcase, Cinematic, Dashboard, Terminal, Minimal, Neon, Open Source, Craft, Grove
- **8 themes** × light/dark — Aurora, Midnight, Neon, Ember, Forest, Slate, Terminal, Paper
- **9 composable sections** — intro, avatar card, tech ticker, highlights, stats, language stack, projects, contribution graph, footer
- **Motion** — floating gradients, staggered entrances, growing language bars, a popping
  contribution grid, a scrolling ticker and a blinking cursor. One toggle, or `&motion=off`
- **Live preview** exactly as GitHub will render it, plus one-click Markdown copy/download
- **Zero dependencies** — no `npm install`, no build step, no framework. Node 18+ and the standard library
- **Contribution graph** with no OAuth: reads public contribution data, degrades gracefully
- **Instant** — sections are cheap SVG, served with caching and a 5-minute data TTL

![section showcase](docs/sections.png)

## Quick start

```bash
node server.mjs
# → http://localhost:4173
```

Optional, and recommended — an unauthenticated GitHub API allows 60 requests/hour:

```bash
# PowerShell
$env:GITHUB_TOKEN="ghp_..."; node server.mjs

# bash
GITHUB_TOKEN=ghp_... node server.mjs
```

The token is only used server-side for GitHub reads. The builder never sees it.

## Use it on your profile

1. Deploy this app somewhere public (see below).
2. Open the builder, enter your username, pick a template and theme.
3. Hit **Copy Markdown**.
4. Create a repository named exactly your username (e.g. `octocat/octocat`) with a `README.md`.
5. Paste and commit.

Your profile README is now a set of live images.

## Deploy

Any host that runs a long-lived Node process works — Render, Railway, Fly.io, a VPS, or Docker:

```bash
docker build -t skinline .
docker run -p 4173:4173 -e GITHUB_TOKEN=ghp_... skinline
```

Set `PORT` to change the listening port. Serverless is possible but the in-memory cache and
GitHub rate limits make a small always-on instance the better fit.

Step-by-step instructions for Render, Fly.io, Railway, Docker Compose and a plain
VPS with systemd are in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## API

| Endpoint | Purpose |
| --- | --- |
| `GET /api/meta` | Themes, templates and section registry |
| `GET /api/render?username=&theme=&mode=&sections=&motion=` | Section URLs + Markdown + preview HTML |
| `GET /api/readme?username=&theme=&mode=&sections=` | Markdown only (`text/markdown`) |
| `GET /api/section/:type?username=&theme=&mode=&motion=` | A single SVG section |

`type` is one of `hero`, `avatar`, `ticker`, `highlights`, `stats`, `stack`, `projects`,
`heatmap`, `footer`. `mode` is `dark` or `light`. `motion` is `on` or `off`.

Sections are CORS-open, so you can also use them from your own site.

## How it works

```
public/            builder UI (vanilla HTML/CSS/JS)
server.mjs         HTTP server + SVG renderers + GitHub client
  ├─ fetchProfile()          → one API call pair per user, cached 5 min
  ├─ fetchContributions()    → public contribution calendar, best effort
  ├─ frame()                 → shared SVG chrome: gradient, grid, glow, clip, motion CSS
  └─ sectionX()              → per-section SVG builders
```

A section is a pure function of `(profile, theme, mode, motion)` → SVG string. Nothing is
persisted; the README is the database.

## Notes and limits

- Unauthenticated GitHub requests are limited to 60/hour per IP. Set `GITHUB_TOKEN`.
- The contribution graph depends on a third-party public calendar API; if it's down the
  section renders as an empty grid instead of failing the page.
- Star counts and language distribution come from your public, non-forked repositories.
- Avatars are fetched server-side and embedded as data URIs so nothing third-party is needed at render time.

## License

MIT. Not affiliated with GitHub or with gitskins.com — see
[REVERSE-ENGINEERING.md](REVERSE-ENGINEERING.md) for how this was researched.
