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
ENV INTERNAL_PROXY_SECRET=""
ENV CANONICAL_HOST=""
ENV MAX_SSE_PER_IP=300
# Restrict envsubst to parsed upstream vars, proxy secret, canonical host, SSE limit, and PORT so Nginx runtime variables ($uri, $host, etc.) stay intact
ENV NGINX_ENVSUBST_FILTER="^(API_UPSTREAM_SCHEME|API_UPSTREAM_HOST|API_UPSTREAM_SNI|INTERNAL_PROXY_SECRET|CANONICAL_HOST|CANONICAL_REDIRECT_DEFAULT|MAX_SSE_PER_IP|PORT)$"

COPY --from=build /app/apps/web/dist /usr/share/nginx/html

# Sourced before 20-envsubst-on-templates.sh so API_UPSTREAM keeps its full URL contract while feeding an upstream keepalive pool
COPY --chmod=0755 <<'EOF' /docker-entrypoint.d/15-parse-upstream.envsh
#!/bin/sh
set -eu

raw="${API_UPSTREAM:-http://127.0.0.1:3001}"
case "$raw" in
  https://*)
    API_UPSTREAM_SCHEME="https"
    rest="${raw#https://}"
    default_port="443"
    ;;
  http://*)
    API_UPSTREAM_SCHEME="http"
    rest="${raw#http://}"
    default_port="80"
    ;;
  *)
    echo "ERROR: API_UPSTREAM must start with http:// or https:// (got: $raw)" >&2
    exit 1
    ;;
esac

authority="${rest%%/*}"
case "$authority" in
  ""|*[!A-Za-z0-9.:-]*)
    echo "ERROR: invalid API_UPSTREAM host: $raw" >&2
    exit 1
    ;;
esac

case "$authority" in
  *:*)
    API_UPSTREAM_SNI="${authority%:*}"
    port="${authority##*:}"
    case "$port" in
      ""|*[!0-9]*)
        echo "ERROR: invalid API_UPSTREAM port: $raw" >&2
        exit 1
        ;;
    esac
    API_UPSTREAM_HOST="${API_UPSTREAM_SNI}:${port}"
    ;;
  *)
    API_UPSTREAM_SNI="$authority"
    API_UPSTREAM_HOST="${authority}:${default_port}"
    ;;
esac

case "$API_UPSTREAM_SNI" in
  ""|*:*)
    echo "ERROR: invalid API_UPSTREAM hostname: $raw" >&2
    exit 1
    ;;
esac

case "${INTERNAL_PROXY_SECRET:-}" in
  *[!A-Za-z0-9._-]*)
    echo "ERROR: INTERNAL_PROXY_SECRET must contain only [A-Za-z0-9._-]" >&2
    exit 1
    ;;
esac

case "${CANONICAL_HOST:-}" in
  "")
    CANONICAL_REDIRECT_DEFAULT="0"
    ;;
  *[!A-Za-z0-9.-]*)
    echo "ERROR: invalid CANONICAL_HOST: ${CANONICAL_HOST}" >&2
    exit 1
    ;;
  *)
    CANONICAL_REDIRECT_DEFAULT="1"
    ;;
esac

export API_UPSTREAM_SCHEME API_UPSTREAM_HOST API_UPSTREAM_SNI CANONICAL_HOST CANONICAL_REDIRECT_DEFAULT
EOF

COPY <<'EOF' /etc/nginx/templates/default.conf.template
upstream ep_api {
  server ${API_UPSTREAM_HOST};
  keepalive 64;
  keepalive_requests 1000;
  keepalive_timeout 60s;
}

map $http_x_forwarded_proto $ep_forwarded_proto {
  default $http_x_forwarded_proto;
  ""      $scheme;
}

# Redirect secondary Cloud Run deterministic URLs (*-202924409610.asia-southeast1.run.app) to the
# canonical OAuth/cookie origin on browser page routes (never on /api, /readyz, /healthz, or canary).
map $http_host $ep_needs_canonical_redirect {
  default ${CANONICAL_REDIRECT_DEFAULT};
  "${CANONICAL_HOST}" 0;
  ~^canary--- 0;
  ~^localhost(:[0-9]+)?$ 0;
  ~^127\.0\.0\.1(:[0-9]+)?$ 0;
}

# Cloud Run appends the visitor's address last; behind Cloud LB/CDN X-Client-IP carries the true client IP.
map $http_x_forwarded_for $ep_xff_last_hop {
  default                          $remote_addr;
  "~(?<ep_last_hop>[^,\s]+)\s*$"  $ep_last_hop;
}

map $http_x_client_ip $ep_visitor_ip {
  default $http_x_client_ip;
  ""      $ep_xff_last_hop;
}

# Social/search preview crawlers receive server-rendered OG + hreflang HTML from ep-api.
map $http_user_agent $ep_is_og_bot {
  default 0;
  ~*(kakaotalk-scrap|linespider|facebookexternalhit|twitterbot|discordbot|slackbot|telegrambot|whatsapp|linkedinbot|yeti|googlebot|bingbot) 1;
}

# Edge burst protection at Nginx before requests hit Node.js (classroom/event NAT-safe: 150 req/s + 300 burst per IP;
# per-actor abuse protection is enforced downstream in Redis by ep-api).
limit_req_zone $ep_visitor_ip zone=ep_api_burst:10m rate=150r/s;
limit_conn_zone $ep_visitor_ip zone=ep_sse_conn:10m;
limit_req_status 429;
limit_conn_status 429;

server {
  listen ${PORT};
  server_name _;
  root /usr/share/nginx/html;
  index index.html;
  absolute_redirect off;
  port_in_redirect off;

  gzip on;
  gzip_vary on;
  gzip_proxied any;
  gzip_comp_level 5;
  gzip_min_length 512;
  gzip_types text/plain text/css application/javascript application/json application/manifest+json image/svg+xml;

  add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
  add_header X-Content-Type-Options "nosniff" always;
  add_header Referrer-Policy "strict-origin-when-cross-origin" always;
  add_header X-Frame-Options "DENY" always;
  add_header Permissions-Policy "microphone=(self)" always;
  add_header Content-Security-Policy "default-src 'self'; script-src 'self'; worker-src 'self'; manifest-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https://storage.googleapis.com https://lh3.googleusercontent.com; media-src 'self' data: blob: https://storage.googleapis.com; connect-src 'self' https://storage.googleapis.com wss://*.soniox.com https://*.soniox.com wss://*.livekit.cloud https://*.livekit.cloud; frame-ancestors 'none'" always;

  error_page 429 = @rate_limited;

  location @rate_limited {
    add_header Retry-After 5 always;
    add_header Content-Type application/json always;
    return 429 '{"error":"RATE_LIMITED"}';
  }

  location ~ ^/api/(rooms|watch|create/build-jobs)/[^/]+/stream$ {
    limit_req zone=ep_api_burst burst=40 nodelay;
    limit_conn ep_sse_conn ${MAX_SSE_PER_IP};
    client_max_body_size 64k;
    proxy_pass ${API_UPSTREAM_SCHEME}://ep_api;
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_ssl_server_name on;
    proxy_ssl_name ${API_UPSTREAM_SNI};
    proxy_ssl_session_reuse on;
    proxy_set_header Host ${API_UPSTREAM_SNI};
    proxy_set_header X-Forwarded-Host $host;
    proxy_set_header X-Forwarded-Proto $ep_forwarded_proto;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Real-IP $ep_visitor_ip;
    proxy_set_header X-EP-Proxy-Secret "${INTERNAL_PROXY_SECRET}";
    proxy_buffering off;
    proxy_cache off;
    proxy_read_timeout 3600s;
    proxy_send_timeout 3600s;
  }

  location ~ ^/api/(voices/clone|create/analyze-reference|library/pictures/[^/]+/(?!style$)[^/]+)$ {
    limit_req zone=ep_api_burst burst=40 nodelay;
    # Allow up to 16 MB only on media upload routes (Soniox Voice Cloning max 15 MB, library pictures max 12 MB).
    client_max_body_size 16m;
    proxy_pass ${API_UPSTREAM_SCHEME}://ep_api;
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_ssl_server_name on;
    proxy_ssl_name ${API_UPSTREAM_SNI};
    proxy_ssl_session_reuse on;
    proxy_set_header Host ${API_UPSTREAM_SNI};
    proxy_set_header X-Forwarded-Host $host;
    proxy_set_header X-Forwarded-Proto $ep_forwarded_proto;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Real-IP $ep_visitor_ip;
    proxy_set_header X-EP-Proxy-Secret "${INTERNAL_PROXY_SECRET}";
    proxy_buffering off;
    proxy_cache off;
    proxy_read_timeout 120s;
    proxy_send_timeout 120s;
  }

  location /api/ {
    limit_req zone=ep_api_burst burst=300 nodelay;
    client_max_body_size 1m;
    proxy_pass ${API_UPSTREAM_SCHEME}://ep_api;
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_ssl_server_name on;
    proxy_ssl_name ${API_UPSTREAM_SNI};
    proxy_ssl_session_reuse on;
    proxy_set_header Host ${API_UPSTREAM_SNI};
    proxy_set_header X-Forwarded-Host $host;
    proxy_set_header X-Forwarded-Proto $ep_forwarded_proto;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Real-IP $ep_visitor_ip;
    proxy_set_header X-EP-Proxy-Secret "${INTERNAL_PROXY_SECRET}";
    proxy_buffering off;
    proxy_cache off;
    proxy_read_timeout 120s;
    proxy_send_timeout 120s;
  }

  # Tells AI apps where to sign in.
  location /.well-known/ {
    limit_req zone=ep_api_burst burst=40 nodelay;
    proxy_pass ${API_UPSTREAM_SCHEME}://ep_api;
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_ssl_server_name on;
    proxy_ssl_name ${API_UPSTREAM_SNI};
    proxy_ssl_session_reuse on;
    proxy_set_header Host ${API_UPSTREAM_SNI};
    proxy_set_header X-Forwarded-Host $host;
    proxy_set_header X-Forwarded-Proto $ep_forwarded_proto;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Real-IP $ep_visitor_ip;
    proxy_set_header X-EP-Proxy-Secret "${INTERNAL_PROXY_SECRET}";
  }

  location = /healthz {
    proxy_pass ${API_UPSTREAM_SCHEME}://ep_api;
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_ssl_server_name on;
    proxy_ssl_name ${API_UPSTREAM_SNI};
    proxy_ssl_session_reuse on;
    proxy_set_header Host ${API_UPSTREAM_SNI};
  }

  location = /readyz {
    proxy_pass ${API_UPSTREAM_SCHEME}://ep_api;
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_ssl_server_name on;
    proxy_ssl_name ${API_UPSTREAM_SNI};
    proxy_ssl_session_reuse on;
    proxy_set_header Host ${API_UPSTREAM_SNI};
  }

  location /assets/ {
    expires 1y;
    add_header Cache-Control "public, immutable" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header X-Frame-Options "DENY" always;
    try_files $uri =404;
  }

  location ~ ^/(files|audio|flags|studio)/ {
    expires 30d;
    add_header Cache-Control "public, max-age=2592000, stale-while-revalidate=86400" always;
    add_header X-Content-Type-Options "nosniff" always;
    try_files $uri =404;
  }

  location ~ ^/onboarding/.+\.(jpg|jpeg|webp|png)$ {
    expires 30d;
    add_header Cache-Control "public, max-age=2592000, stale-while-revalidate=86400" always;
    add_header X-Content-Type-Options "nosniff" always;
    try_files $uri =404;
  }

  # Runs code that players wrote, so it is shut in: only our own pages may show it, and it reaches nothing.
  location = /effect-box.html {
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "no-referrer" always;
    add_header Content-Security-Policy "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:; style-src 'unsafe-inline'; frame-ancestors 'self'" always;
  }

  # Isolated sandbox for custom 2D actor rigs, interactive minigames, and in-story devices (must allow same-origin iframe embedding without X-Frame-Options: DENY).
  location = /sandbox-box.html {
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "no-referrer" always;
    add_header Content-Security-Policy "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:; style-src 'unsafe-inline'; frame-ancestors 'self'" always;
  }

  # Same-origin WYSIWYG 1:1 Device Preview iframe for Creator Studio (iPhone 390x844 & Desktop 1280x720).
  # IMPORTANT: Use `rewrite ^ /index.html break;` (NOT `try_files $uri /index.html`) so Nginx stays inside
  # this location block instead of internally redirecting to `location /` (which sets X-Frame-Options: DENY).
  location = /studio-preview {
    add_header Cache-Control "no-cache, must-revalidate" always;
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header Permissions-Policy "microphone=(self)" always;
    add_header Content-Security-Policy "default-src 'self'; script-src 'self'; worker-src 'self'; manifest-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https://storage.googleapis.com https://lh3.googleusercontent.com; media-src 'self' data: blob: https://storage.googleapis.com; connect-src 'self' https://storage.googleapis.com wss://*.soniox.com https://*.soniox.com wss://*.livekit.cloud https://*.livekit.cloud; frame-ancestors 'self'" always;
    rewrite ^ /index.html break;
  }

  # Never long-cache the Service Worker, manifest, or offline fallback so deployments take effect cleanly.
  location = /sw.js {
    add_header Cache-Control "no-cache, no-store, must-revalidate" always;
    add_header Service-Worker-Allowed "/" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header X-Frame-Options "DENY" always;
    try_files $uri =404;
  }

  location = /manifest.webmanifest {
    default_type application/manifest+json;
    add_header Cache-Control "no-cache, must-revalidate" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    try_files $uri =404;
  }

  location = /offline.html {
    add_header Cache-Control "no-cache, must-revalidate" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header X-Frame-Options "DENY" always;
    add_header Content-Security-Policy "default-src 'self'; script-src 'none'; style-src 'unsafe-inline'; img-src 'self'; frame-ancestors 'none'" always;
    try_files $uri =404;
  }

  location ~ ^/(th|en|id|vi|es|pt-br|zh-tw|ko|ja)/(stories/[a-z0-9-]+|episodes)/?$ {
    error_page 418 = @og_prefixed_rewrite;
    if ($ep_is_og_bot = 1) {
      return 418;
    }
    if ($ep_needs_canonical_redirect = 1) {
      return 301 https://${CANONICAL_HOST}$request_uri;
    }
    add_header Cache-Control "no-cache, must-revalidate" always;
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header X-Frame-Options "DENY" always;
    add_header Permissions-Policy "microphone=(self)" always;
    add_header Content-Security-Policy "default-src 'self'; script-src 'self'; worker-src 'self'; manifest-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https://storage.googleapis.com https://lh3.googleusercontent.com; media-src 'self' data: blob: https://storage.googleapis.com; connect-src 'self' https://storage.googleapis.com wss://*.soniox.com https://*.soniox.com wss://*.livekit.cloud https://*.livekit.cloud; frame-ancestors 'none'" always;
    try_files $uri /index.html;
  }

  location @og_prefixed_rewrite {
    rewrite ^/([^/]+)/(.+?)/?$ /api/og/$1/$2 break;
    proxy_pass ${API_UPSTREAM_SCHEME}://ep_api;
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_ssl_server_name on;
    proxy_ssl_name ${API_UPSTREAM_SNI};
    proxy_ssl_session_reuse on;
    proxy_set_header Host ${API_UPSTREAM_SNI};
    proxy_set_header X-Forwarded-Host $host;
    proxy_set_header X-Forwarded-Proto $ep_forwarded_proto;
    proxy_set_header X-EP-Proxy-Secret "${INTERNAL_PROXY_SECRET}";
  }

  location / {
    if ($ep_needs_canonical_redirect = 1) {
      return 301 https://${CANONICAL_HOST}$request_uri;
    }
    add_header Cache-Control "no-cache, must-revalidate" always;
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header X-Frame-Options "DENY" always;
    add_header Permissions-Policy "microphone=(self)" always;
    add_header Content-Security-Policy "default-src 'self'; script-src 'self'; worker-src 'self'; manifest-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https://storage.googleapis.com https://lh3.googleusercontent.com; media-src 'self' data: blob: https://storage.googleapis.com; connect-src 'self' https://storage.googleapis.com wss://*.soniox.com https://*.soniox.com wss://*.livekit.cloud https://*.livekit.cloud; frame-ancestors 'none'" always;
    try_files $uri /index.html;
  }
}
EOF

EXPOSE 8080
