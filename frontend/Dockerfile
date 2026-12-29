FROM node:24-bookworm-slim AS base

ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
RUN chown node:node /app
USER node

FROM base AS dependencies

COPY --chown=node:node package.json package-lock.json ./
RUN npm ci

FROM dependencies AS development

COPY --chown=node:node . .
EXPOSE 3000
CMD ["./node_modules/.bin/next", "dev", "--hostname", "0.0.0.0", "--port", "3000"]

FROM development AS build

RUN npm run build

FROM base AS production

ENV NODE_ENV=production \
    HOSTNAME=0.0.0.0 \
    PORT=3000

COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
COPY --chown=node:node docker/start-production.mjs ./start-production.mjs

EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=4s --start-period=10s --retries=4 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/ready', {signal: AbortSignal.timeout(3000)}).then(r => process.exit(r.status === 200 ? 0 : 1), () => process.exit(1))"]
CMD ["node", "start-production.mjs"]
