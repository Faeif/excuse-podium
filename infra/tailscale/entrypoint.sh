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

validate_port() {
  local name="$1"
  local val="$2"
  if [[ ! "${val}" =~ ^[0-9]{4,5}$ ]] || (( val < 1024 || val > 65535 )); then
    echo "invalid ${name}: ${val} (must be 1024..65535)" >&2
    exit 1
  fi
}

if [[ ! "${TARGET_TS_IP}" =~ ^100\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}$ ]] \
  && [[ ! "${TARGET_TS_IP}" =~ ^[0-9a-fA-F:]+$ ]]; then
  echo "invalid TARGET_TS_IP: must be a Tailnet IPv4 (100.x.y.z) or IPv6 address" >&2
  exit 1
fi

if [[ ! "${TS_HOSTNAME}" =~ ^[a-zA-Z0-9-]+$ ]]; then
  echo "invalid TAILSCALE_HOSTNAME: must be alphanumeric/hyphen" >&2
  exit 1
fi

validate_port "TAILSCALE_PROXY_PORT" "${TS_PROXY_PORT}"
validate_port "LOCAL_PG_PORT" "${LOCAL_PG_PORT}"
validate_port "LOCAL_REDIS_PORT" "${LOCAL_REDIS_PORT}"
validate_port "TAILSCALE_PROBE_PORT" "${PROBE_PORT}"
validate_port "TARGET_PG_PORT" "${TARGET_PG_PORT}"
validate_port "TARGET_REDIS_PORT" "${TARGET_REDIS_PORT}"

mkdir -p "${TS_STATE_DIR}"
chmod 0700 "${TS_STATE_DIR}"
AUTHKEY_FILE="${TS_STATE_DIR}/authkey"

cleanup() {
  trap - EXIT TERM INT
  rm -f "${AUTHKEY_FILE}" >/dev/null 2>&1 || true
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

umask 077
printf '%s' "${TAILSCALE_AUTHKEY}" > "${AUTHKEY_FILE}"

tailscale --socket="${TS_SOCK}" up \
  --authkey="file:${AUTHKEY_FILE}" \
  --hostname="${TS_HOSTNAME}" \
  --accept-routes=false

rm -f "${AUTHKEY_FILE}"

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
  "TCP-LISTEN:${PROBE_PORT},reuseaddr,fork,max-children=16" \
  "OPEN:/dev/null" &
SOCAT_PROBE_PID=$!

echo "tailscale sidecar ready: forwarding 127.0.0.1:${LOCAL_PG_PORT}->${TARGET_TS_IP}:${TARGET_PG_PORT}, 127.0.0.1:${LOCAL_REDIS_PORT}->${TARGET_TS_IP}:${TARGET_REDIS_PORT} (probe :${PROBE_PORT})"

wait -n "${TAILSCALED_PID}" "${SOCAT_PG_PID}" "${SOCAT_REDIS_PID}" "${SOCAT_PROBE_PID}"
