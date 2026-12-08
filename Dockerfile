FROM node:20-alpine

LABEL org.opencontainers.image.title="skinline" \
      org.opencontainers.image.description="Turn a GitHub username into a finished profile README" \
      org.opencontainers.image.source="https://github.com/ADII1205/skinline" \
      org.opencontainers.image.url="https://github.com/ADII1205/skinline" \
      org.opencontainers.image.licenses="MIT"

WORKDIR /app

ENV NODE_ENV=production \
    PORT=4173

COPY package.json ./
COPY server.mjs ./
COPY public ./public

# Run unprivileged. The server only reads its own files and never writes to
# disk, so the built-in `node` user is sufficient.
USER node

EXPOSE 4173

# GITHUB_TOKEN is optional but recommended (5000 req/hr instead of 60)
CMD ["node", "server.mjs"]

# Container liveness probe. Uses busybox wget, which is present in Alpine.
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/healthz" >/dev/null || exit 1
