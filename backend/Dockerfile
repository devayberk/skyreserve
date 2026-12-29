FROM node:24-bookworm-slim AS base

RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /app \
    && chown node:node /app

WORKDIR /app

FROM base AS dependencies

USER node
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci --no-fund

FROM dependencies AS build

COPY --chown=node:node . .
RUN npm run db:generate && npm run build

FROM build AS migration

ENV NODE_ENV=production
CMD ["./node_modules/.bin/prisma", "migrate", "deploy"]

FROM build AS ops

ENV NODE_ENV=production
CMD ["node", "dist/prisma/seed-production-flights.js"]

FROM base AS runtime-dependencies

ENV NODE_ENV=production
USER node
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci --omit=dev --no-fund

FROM base AS production

ENV NODE_ENV=production \
    PORT=3000
COPY --from=runtime-dependencies /app/node_modules ./node_modules
COPY --from=build /app/dist/src ./dist/src
COPY package.json ./
USER node

EXPOSE 3000

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:' + process.env.PORT + '/api/ready', {signal: AbortSignal.timeout(4000)}).then(r => { if (!r.ok) process.exitCode = 1 }).catch(() => { process.exitCode = 1 })"]

CMD ["node", "dist/src/server.js"]

FROM dependencies AS development

USER root
COPY . .

EXPOSE 3000

CMD ["npm", "run", "dev"]
