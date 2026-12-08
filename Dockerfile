FROM node:20-alpine

WORKDIR /app

COPY package.json ./
COPY server.mjs ./
COPY public ./public

ENV PORT=4173
EXPOSE 4173

# GITHUB_TOKEN is optional but recommended (5000 req/hr instead of 60)
CMD ["node", "server.mjs"]

# Container liveness probe. Uses busybox wget, which is present in Alpine.
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/healthz" >/dev/null || exit 1
