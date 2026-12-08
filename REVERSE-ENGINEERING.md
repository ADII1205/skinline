# Reverse-engineering gitskins.com

These notes document how `gitskins.com` behaves, how it is put together, and what this
project took from that research. Everything below was learned by observing the public
site in a browser: its rendered DOM, its network requests and its public endpoints. No
private source, no deobfuscation of proprietary bundles, no copied assets, brand or text.
The goal was to understand the product model well enough to build something comparable —
and, in the places that matter, better.

## What gitskins actually is

A **GitHub profile presentation service**. You give it a username; it gives you back a
polished profile README, a portfolio page, an avatar and assorted "cards". The README
generator is the front door and the free tier; Pro templates, a marketplace and an
affiliate programme are the business model.

It is not a Markdown templating tool. That distinction is the whole insight.

## The architectural trick

A gitskins README is not text. It is a stack of `<img>` tags pointing at section
endpoints on gitskins' own domain:

```
/api/section/hero?username=antfu&theme=aurora&avatar=<url>&mode=dark&pv=<token>
/api/section/portrait?username=antfu&...&color=1
/api/section/highlights?username=antfu&...&items=<encoded>
/api/section/projects?username=antfu&...
/api/section/stats?username=antfu&...
/api/section/stack?username=antfu&...
/api/section/heatmap?username=antfu&...&mode=dark
```

Each returns a `image/svg+xml` document, typically **860px wide**; `stats` is 860×260.
Rendering happens on their server, per request, from live GitHub data. Consequences:

- Numbers never go stale, because the image is fetched when the profile is viewed.
- Themes and layouts are query parameters, not new templates to author.
- The README stays tiny and is trivially updatable.
- Pro gating can be enforced server-side (a private template still returns an SVG, but
  behind auth/entitlement checks).

This is the single most important thing to understand about the product, and it is what
skinline reproduces.

## Observed surface area

Route map from the navigation and footer:

| Area | Routes |
| --- | --- |
| Builder | `/readme-builder` (accepts `?template=<slug>`) |
| Templates | `/templates`, `/templates/<slug>`, `/community`, `/community-templates` |
| Portfolio | `/portfolio`, `/portfolio-templates`, `/examples` |
| Media | `/avatar`, `/wrapped`, `/visualize`, `/daily` |
| Growth | `/marketplace`, `/affiliates`, `/extension`, `/blog`, `/pricing` |
| Reference | `/docs/themes`, `/getting-started`, `/readme-studio-tutorial`, `/github-readme-stats-card`, `/github-profile-themes` |

`/templates` alone exposes **~210 template links**: first-party ones (`showcase`,
`pixel-studio`, `contribution-city`, `repo-galaxy`, `cinematic`, `holo-card`,
`neon-skyline`, `signal-run`, `title-sequence`, `mixtape`, `solar-system`,
`stock-ticker`, `retro-tv`, `arcade`, `neofetch`, `glass-neofetch`, `comic-issue`,
`character-sheet`, `magazine`, `terminal`, `oss`, `achievement-shelf`, …) plus
community-authored ones namespaced by author (`showcase-marcizhu`, `community-creative-dev-rt3x`)
and recreations of famous profiles (`showcase-torvalds`, `showcase-gaearon`,
`showcase-sindresorhus`, `showcase-kentcdodds`).

Each template page carries a static preview image
(`/template-previews/<name>.webp`), a live preview rendered with a sample profile
("Live preview with @antfu"), star ratings, comments, and a "Preview it with your profile"
call to action that deep-links into the builder.

## Front-end stack

- React with a React Server Components runtime (`vinext`), Next-style output:
  `/_next/static/chunks/*`, route-segmented CSS, `modulepreload` per route.
- Client-rendered above the fold — static fetches return "Loading…" and the shell.
- PostHog for analytics, a Turnstile widget for bot protection, cookie-consent gate.
- Auth session at `/api/auth/session` (GitHub OAuth).
- Marketing pages are SEO-heavy (long-form FAQ blocks, locale metadata, OG images).

## Visual language

The section SVGs share a house style worth naming, because it is what makes the output
look expensive:

- a diagonal **linear-gradient background** between two near-dark brand colours,
- one or two large **radial "orbs"** of accent colour bleeding in from the edges,
- a faint **1px grid pattern** over everything,
- a **rounded 14px card** with a 1px low-opacity stroke,
- monospace for all numerals, sans for text, wide letter-spacing on eyebrow labels.

Measured palette for `theme=aurora`, dark mode: background `#042f2e → #134e4a`, accents
`#2dd4bf` and `#22d3ee`.

## What skinline does differently

Same product model, deliberately different execution:

| | gitskins | skinline |
| --- | --- | --- |
| Rendering | proprietary hosted service | self-hosted, one file, zero dependencies |
| Data | their pipeline | direct GitHub REST + public contribution calendar |
| Themes | preset catalogue | 8 themes × light/dark, defined in a single object |
| Motion | per-template animation | one `motion` flag across all sections |
| Avatar | ASCII "portrait" service | avatar embedded as a data URI, animated ring |
| Lock-in | Pro templates | none, MIT |

Deliberately **not** rebuilt: AI copy generation, the portfolio builder, the marketplace,
the browser extension, accounts and billing. Those are product surface, not the core idea.

## Notes on method and fairness

- Only public behaviour was studied: rendered DOM, network requests, public endpoints.
- No CSS, JS, copy, imagery or brand assets were copied. Themes, layout, wording and
  section vocabulary here are original.
- The name, logo and identity are unrelated to gitskins.
- If you are the maintainer of a project referenced here and want something changed,
  open an issue.
