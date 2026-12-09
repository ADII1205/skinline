# Deploying skinline

skinline is a single long-lived Node process with no dependencies and no database.
Anywhere that runs `node server.mjs` continuously will work. Serverless platforms
are a poor fit because the in-memory cache and the GitHub rate limit both assume a
warm process.

## Environment variables

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `PORT` | no | `4173` | Port to listen on |
| `GITHUB_TOKEN` | recommended | empty | Raises the GitHub API limit from 60 to 5000 requests/hour |

`GITHUB_TOKEN` needs **no scopes** for public data — a classic token with no
boxes ticked, or a fine-grained token with only public read access, is enough.
Never commit it.

## Docker

```bash
docker build -t skinline .
docker run -p 4173:4173 -e GITHUB_TOKEN=ghp_... skinline
```

The image runs as the unprivileged `node` user and ships a `HEALTHCHECK` that
polls `GET /healthz` every 30 seconds. If you run it under an orchestrator, point
the liveness probe at the same endpoint:

```yaml
livenessProbe:
  httpGet:
    path: /healthz
    port: 4173
  initialDelaySeconds: 5
  periodSeconds: 30
```

## Docker Compose

```yaml
services:
  skinline:
    build: .
    ports:
      - "4173:4173"
    environment:
      GITHUB_TOKEN: ${GITHUB_TOKEN}
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://127.0.0.1:4173/healthz"]
      interval: 30s
      timeout: 3s
      retries: 3
```

## Render

1. New → Web Service → connect the repository.
2. Runtime **Node**, build command `npm install` (nothing to install, but it is harmless),
   start command `node server.mjs`.
3. Add `GITHUB_TOKEN` as an environment variable.
4. Health check path: `/healthz`.

Free instances sleep after inactivity, which empties the cache and slows the first
render. A paid instance avoids that.

## Fly.io

```bash
fly launch --no-deploy
fly secrets set GITHUB_TOKEN=ghp_...
fly deploy
```

Set `internal_port = 4173` in `fly.toml` and add a `[checks.health]` block pointing
at `/healthz`.

## Railway

1. New Project → Deploy from GitHub repo.
2. Railway detects the `Dockerfile` automatically.
3. Add `GITHUB_TOKEN` under Variables.
4. Set the health check path to `/healthz` in Settings.

## A plain VPS with systemd

```ini
# /etc/systemd/system/skinline.service
[Unit]
Description=skinline
After=network.target

[Service]
Type=simple
User=skinline
WorkingDirectory=/srv/skinline
Environment=PORT=4173
EnvironmentFile=/etc/skinline.env
ExecStart=/usr/bin/node server.mjs
Restart=on-failure
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now skinline
```

Put a reverse proxy in front for TLS. With Caddy that is one line:

```
skinline.example.com {
  reverse_proxy 127.0.0.1:4173
}
```

## Verifying a deployment

```bash
curl -s https://your-host/healthz
# {"status":"ok","uptime":42,"cacheEntries":0}

curl -s "https://your-host/api/meta" | head -c 120
```

Then open the builder, generate a profile, and confirm the section images load from
the host you intend to use in your README.

## Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| `429` errors, "rate limit reached" | No token, or a shared egress IP | Set `GITHUB_TOKEN` |
| Section images blank in the README | Wrong `base` host baked into the Markdown | Regenerate with the public URL in the builder's host field |
| First render after idle is slow | Cold start, empty cache | Use an always-on instance |
| Heatmap renders empty | The third-party contribution calendar is down | Transient; other sections still render |
