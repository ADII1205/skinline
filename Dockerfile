FROM node:20-alpine

WORKDIR /app

COPY package.json ./
COPY server.mjs ./
COPY public ./public

ENV PORT=4173
EXPOSE 4173

# GITHUB_TOKEN is optional but recommended (5000 req/hr instead of 60)
CMD ["node", "server.mjs"]
