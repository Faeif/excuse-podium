# syntax=docker/dockerfile:1.7

FROM node:24-slim AS build
WORKDIR /app

ENV COREPACK_ENABLE_STRICT=0
RUN corepack enable && corepack prepare pnpm@10.25.0 --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/web/package.json ./apps/web/package.json
COPY packages/assets/package.json ./packages/assets/package.json
COPY packages/contracts/package.json ./packages/contracts/package.json
COPY packages/i18n/package.json ./packages/i18n/package.json
COPY packages/scenarios/package.json ./packages/scenarios/package.json
COPY packages/tokens/package.json ./packages/tokens/package.json

RUN pnpm install --frozen-lockfile --filter @ep/web...

COPY packages/assets ./packages/assets
COPY packages/contracts ./packages/contracts
COPY packages/i18n ./packages/i18n
COPY packages/scenarios ./packages/scenarios
COPY packages/tokens ./packages/tokens
COPY apps/web ./apps/web

RUN pnpm --filter @ep/web build

FROM nginxinc/nginx-unprivileged:1.27-alpine AS runtime

ENV PORT=8080
ENV API_UPSTREAM=http://127.0.0.1:3001
# Restrict envsubst to our two vars so Nginx runtime variables ($uri, $host, etc.) stay intact
ENV NGINX_ENVSUBST_FILTER="^(API_UPSTREAM|PORT)$"

COPY --from=build /app/apps/web/dist /usr/share/nginx/html

COPY <<'EOF' /etc/nginx/templates/default.conf.template
server {
  listen ${PORT};
  server_name _;
  root /usr/share/nginx/html;
  index index.html;

  gzip on;
  gzip_types text/plain text/css application/javascript application/json image/svg+xml;

  add_header X-Content-Type-Options "nosniff" always;
  add_header Referrer-Policy "strict-origin-when-cross-origin" always;
  add_header X-Frame-Options "DENY" always;

  location /api/ {
    proxy_pass ${API_UPSTREAM};
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_ssl_server_name on;
    proxy_set_header Host $proxy_host;
    proxy_set_header X-Forwarded-Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_buffering off;
    proxy_cache off;
    proxy_read_timeout 3600s;
    proxy_send_timeout 3600s;
  }

  location = /healthz {
    proxy_pass ${API_UPSTREAM};
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_ssl_server_name on;
    proxy_set_header Host $proxy_host;
  }

  location = /readyz {
    proxy_pass ${API_UPSTREAM};
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_ssl_server_name on;
    proxy_set_header Host $proxy_host;
  }

  location /assets/ {
    expires 1y;
    add_header Cache-Control "public, immutable";
    try_files $uri =404;
  }

  location / {
    try_files $uri $uri/ /index.html;
  }
}
EOF

EXPOSE 8080
