# syntax=docker/dockerfile:1.7

FROM node:24-bookworm-slim AS build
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

FROM nginxinc/nginx-unprivileged:alpine AS runtime

USER root
RUN apk upgrade --no-cache
USER 101

ENV PORT=8080
ENV API_UPSTREAM=http://127.0.0.1:3001
# Restrict envsubst to our two vars so Nginx runtime variables ($uri, $host, etc.) stay intact
ENV NGINX_ENVSUBST_FILTER="^(API_UPSTREAM|PORT)$"

COPY --from=build /app/apps/web/dist /usr/share/nginx/html

COPY <<'EOF' /etc/nginx/templates/default.conf.template
map $http_x_forwarded_proto $ep_forwarded_proto {
  default $http_x_forwarded_proto;
  ""      $scheme;
}

# Cloud Run appends the visitor's address last; without it every visitor shares one rate limit.
map $http_x_forwarded_for $ep_visitor_ip {
  default                          $remote_addr;
  "~(?<ep_last_hop>[^,\s]+)\s*$"  $ep_last_hop;
}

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
  add_header Permissions-Policy "microphone=(self)" always;
  add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://storage.googleapis.com https://lh3.googleusercontent.com; media-src 'self' data: blob: https://storage.googleapis.com; connect-src 'self' https://storage.googleapis.com wss://*.soniox.com https://*.soniox.com wss://*.livekit.cloud https://*.livekit.cloud; frame-ancestors 'none'" always;

  location /api/ {
    # Allow up to 16 MB so Soniox Voice Cloning audio uploads (max 15 MB) succeed cleanly
    client_max_body_size 16m;
    proxy_pass ${API_UPSTREAM};
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_ssl_server_name on;
    proxy_set_header Host $proxy_host;
    proxy_set_header X-Forwarded-Host $host;
    proxy_set_header X-Forwarded-Proto $ep_forwarded_proto;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Real-IP $ep_visitor_ip;
    proxy_buffering off;
    proxy_cache off;
    proxy_read_timeout 3600s;
    proxy_send_timeout 3600s;
  }

  # Tells AI apps where to sign in.
  location /.well-known/ {
    proxy_pass ${API_UPSTREAM};
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_ssl_server_name on;
    proxy_set_header Host $proxy_host;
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
    add_header Cache-Control "public, immutable" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header X-Frame-Options "DENY" always;
    try_files $uri =404;
  }

  location ~ ^/(files|audio)/ {
    expires 7d;
    add_header Cache-Control "public" always;
    add_header X-Content-Type-Options "nosniff" always;
    try_files $uri =404;
  }

  # Runs code that players wrote, so it is shut in: only our own pages may show it, and it reaches nothing.
  location = /effect-box.html {
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "no-referrer" always;
    add_header Content-Security-Policy "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:; style-src 'unsafe-inline'; frame-ancestors 'self'" always;
  }

  location / {
    try_files $uri $uri/ /index.html;
  }
}
EOF

EXPOSE 8080
