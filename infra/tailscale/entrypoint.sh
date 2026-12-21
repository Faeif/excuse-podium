#!/usr/bin/env bash
set -euo pipefail

: "${TAILSCALE_AUTHKEY:?TAILSCALE_AUTHKEY is required}"
: "${TARGET_TS_IP:?TARGET_TS_IP is required}"

TS_STATE_DIR="${TAILSCALE_STATE_DIR:-/tmp/tailscale}"
TS_SOCK="${TS_STATE_DIR}/tailscaled.sock"
TS_PROXY_PORT="${TAILSCALE_PROXY_PORT:-1055}"
TS_HOSTNAME="${TAILSCALE_HOSTNAME:-ep-cloudrun-spike}"
LOCAL_PG_PORT="${LOCAL_PG_PORT:-5432}"
LOCAL_REDIS_PORT="${LOCAL_REDIS_PORT:-6379}"
PROBE_PORT="${TAILSCALE_PROBE_PORT:-8081}"
TARGET_PG_PORT="${TARGET_PG_PORT:-5432}"
TARGET_REDIS_PORT="${TARGET_REDIS_PORT:-6379}"

mkdir -p "${TS_STATE_DIR}"

cleanup() {
  tailscale --socket="${TS_SOCK}" logout >/dev/null 2>&1 || true
  jobs -p | xargs -r kill >/dev/null 2>&1 || true
}
trap cleanup EXIT TERM INT

# Cloud Run lacks /dev/net/tun; userspace networking + HTTP CONNECT proxy bridges localhost TCP
tailscaled \
  --tun=userspace-networking \
  --statedir="${TS_STATE_DIR}" \
  --socket="${TS_SOCK}" \
  --outbound-http-proxy-listen="127.0.0.1:${TS_PROXY_PORT}" &
TAILSCALED_PID=$!

for _ in $(seq 1 30); do
  if [[ -S "${TS_SOCK}" ]]; then
    break
  fi
  sleep 0.5
done

if [[ ! -S "${TS_SOCK}" ]]; then
  echo "tailscaled socket did not become ready in time" >&2
  exit 1
fi

tailscale --socket="${TS_SOCK}" up \
  --authkey="${TAILSCALE_AUTHKEY}" \
  --hostname="${TS_HOSTNAME}" \
  --accept-routes=false

socat \
  "TCP-LISTEN:${LOCAL_PG_PORT},bind=127.0.0.1,reuseaddr,fork" \
  "PROXY:127.0.0.1:${TARGET_TS_IP}:${TARGET_PG_PORT},proxyport=${TS_PROXY_PORT}" &
SOCAT_PG_PID=$!

socat \
  "TCP-LISTEN:${LOCAL_REDIS_PORT},bind=127.0.0.1,reuseaddr,fork" \
  "PROXY:127.0.0.1:${TARGET_TS_IP}:${TARGET_REDIS_PORT},proxyport=${TS_PROXY_PORT}" &
SOCAT_REDIS_PID=$!

# Pre-warm WireGuard/DERP path so api's ioredis (3s commandTimeout) connects cleanly on boot
tailscale --socket="${TS_SOCK}" ping --c=1 --timeout=10s "${TARGET_TS_IP}" || true

# Cloud Run TCP startup probes hit the container sandbox IP rather than 127.0.0.1;
# keep PG/Redis strictly loopback-only and expose a no-data readiness port.
socat \
  "TCP-LISTEN:${PROBE_PORT},reuseaddr,fork" \
  "EXEC:/bin/true" &
SOCAT_PROBE_PID=$!

echo "tailscale sidecar ready: forwarding 127.0.0.1:${LOCAL_PG_PORT}->${TARGET_TS_IP}:${TARGET_PG_PORT}, 127.0.0.1:${LOCAL_REDIS_PORT}->${TARGET_TS_IP}:${TARGET_REDIS_PORT} (probe :${PROBE_PORT})"

wait -n "${TAILSCALED_PID}" "${SOCAT_PG_PID}" "${SOCAT_REDIS_PID}" "${SOCAT_PROBE_PID}"
