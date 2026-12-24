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
COPY packages/i18n/messages/en/library.json ./packages/i18n/messages/en/library.json
COPY packages/scenarios/package.json ./packages/scenarios/package.json
COPY packages/scenarios/src ./packages/scenarios/src
COPY packages/scenarios/catalog ./packages/scenarios/catalog
COPY packages/scenarios/rules.json ./packages/scenarios/rules.json
COPY packages/scenarios/spend.json ./packages/scenarios/spend.json
COPY packages/scenarios/story-chat.json ./packages/scenarios/story-chat.json
COPY packages/scenarios/comment-filter.json ./packages/scenarios/comment-filter.json
COPY packages/scenarios/deck ./packages/scenarios/deck
COPY packages/scenarios/prompts ./packages/scenarios/prompts
COPY packages/scenarios/stages ./packages/scenarios/stages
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
