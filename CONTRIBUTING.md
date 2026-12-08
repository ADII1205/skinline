# Contributing

Thanks for wanting to improve skinline. This is a small, dependency-free project —
please keep it that way.

## Ground rules

- **Zero runtime dependencies.** Everything ships as plain Node and vanilla front-end code.
- **One concern per pull request.** Small diffs get reviewed and merged quickly.
- **Match the existing style.** Two-space indent, no semicolons, single quotes in `server.mjs`.

## Getting set up

```bash
git clone https://github.com/ADII1205/skinline.git
cd skinline
node server.mjs          # http://localhost:4173
```

Node 18 or newer is required. There is nothing to install.

To avoid GitHub's 60 req/hour anonymous limit while developing, export a token:

```bash
GITHUB_TOKEN=ghp_... node server.mjs
```

## Project layout

| Path | What lives there |
| --- | --- |
| `server.mjs` | HTTP server, GitHub client, SVG renderers, Markdown builder |
| `public/` | Builder UI (vanilla HTML/CSS/JS) |
| `test/` | `node:test` suites — no framework, no install |
| `docs/` | Screenshots referenced by the README |

## Running the tests

```bash
node --test
```

Tests must pass on the Node versions listed in `.github/workflows/ci.yml`
(currently 20 and 22) and must not make live GitHub API calls.

## Adding a section, theme or template

1. Add the builder function next to the other `sectionX()` functions in `server.mjs`.
2. Register the type in `SECTIONS`, `SECTION_LABELS` and `SECTION_HEIGHT`.
3. Make sure `/api/meta` and the builder UI pick it up without extra wiring.
4. Include a screenshot or a rendered sample in the pull request description.

## Commit messages

Use a conventional prefix (`feat:`, `fix:`, `docs:`, `chore:`, `test:`) and write the
subject in the imperative mood — `fix: handle missing avatar`, not `fixed avatar`.

## Reporting bugs

Open an issue using the bug template and include the username you tested with (or a
sanitised equivalent), the theme and template, and the exact URL that misbehaved.
