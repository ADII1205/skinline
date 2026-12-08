# Security policy

## Supported versions

skinline ships from `main`. Only the latest commit on `main` is supported.

## Reporting a vulnerability

Please **do not** open a public issue for security problems.

Report privately through GitHub's
[private vulnerability reporting](https://github.com/ADII1205/skinline/security/advisories/new)
or email **adhirajbhintade@gmail.com**. Include:

- what you found and where (endpoint, parameter, file)
- steps to reproduce
- the impact you believe it has

You can expect an acknowledgement within 72 hours and a fix or mitigation plan within
7 days for confirmed issues.

## Scope notes

skinline fetches public GitHub data and renders it as SVG. Areas worth poking at:

- path traversal in the static-file handler (`server.mjs`, `handle()`)
- SVG injection through profile fields (bio, name, repo descriptions)
- SSRF through user-supplied avatar URLs
- cache poisoning across the shared 5-minute cache

## Out of scope

- Rate limiting or exhaustion of GitHub's own API quota
- Missing security headers on a self-hosted instance you control
- Reports generated purely by automated scanners without a demonstrated impact
