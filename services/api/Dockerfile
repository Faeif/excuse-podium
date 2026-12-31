# syntax=docker/dockerfile:1.7

FROM node:24-alpine AS deps
WORKDIR /app

ENV COREPACK_ENABLE_STRICT=0
RUN corepack enable && corepack prepare pnpm@10.25.0 --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/contracts/package.json ./packages/contracts/package.json
COPY packages/scenarios/package.json ./packages/scenarios/package.json
COPY services/api/package.json ./services/api/package.json

RUN pnpm install --frozen-lockfile --filter @ep/api...

FROM node:24-alpine AS runtime
WORKDIR /app

# Patch OS packages and strip unused npm/corepack CLI from runtime image (0 HIGH/CRITICAL Trivy)
RUN apk upgrade --no-cache \
  && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
     /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack

ENV NODE_ENV=production
ENV PORT=8080

COPY package.json pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/contracts/package.json ./packages/contracts/package.json
COPY packages/contracts/src ./packages/contracts/src
COPY packages/assets/manifest.json ./packages/assets/manifest.json
COPY packages/assets/things.json ./packages/assets/things.json
COPY packages/assets/catalog-meta.json ./packages/assets/catalog-meta.json
# What clips and drawings can start from.
COPY packages/assets/public/files/backdrop ./packages/assets/public/files/backdrop
COPY packages/assets/public/files/character ./packages/assets/public/files/character
COPY packages/assets/public/files/avatar ./packages/assets/public/files/avatar
COPY packages/assets/public/files/cast ./packages/assets/public/files/cast
COPY packages/i18n/messages ./packages/i18n/messages
COPY packages/scenarios ./packages/scenarios
COPY migrations ./migrations
COPY services/api/package.json services/api/tsconfig.json ./services/api/
COPY services/api/src ./services/api/src

COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/packages/contracts/node_modules ./packages/contracts/node_modules
COPY --from=deps /app/packages/scenarios/node_modules ./packages/scenarios/node_modules
COPY --from=deps /app/services/api/node_modules ./services/api/node_modules

USER node
EXPOSE 8080

# Execute workspace tsx directly to avoid corepack network/cache access at Cloud Run boot
CMD ["./services/api/node_modules/.bin/tsx", "services/api/src/index.ts"]
