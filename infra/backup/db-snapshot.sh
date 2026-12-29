#!/bin/sh
set -eu

# Cross-Provider PostgreSQL Point-in-Time Snapshot Runner (Neon PG 16 -> GCS Write-Only Bucket)
# Runs on Cloud Run Job `ep-db-snapshot` as least-privilege `sa-ep-backup` (roles/storage.objectCreator only).

DB_URL="${DATABASE_URL_UNPOOLED:-${DATABASE_URL:-}}"
BUCKET="${SNAPSHOT_BUCKET:?SNAPSHOT_BUCKET is required}"
PREFIX="${SNAPSHOT_PREFIX:-prod}"
LABEL="${SNAPSHOT_LABEL:-nightly}"

if [ -z "${DB_URL}" ]; then
  echo "ABORT: DATABASE_URL or DATABASE_URL_UNPOOLED must be set" >&2
  exit 1
fi

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
SAFE_LABEL="$(printf '%s' "${LABEL}" | tr -cd 'A-Za-z0-9._-')"
BASE_NAME="${STAMP}-${SAFE_LABEL}"
DUMP_PATH="/tmp/${BASE_NAME}.dump"
MANIFEST_PATH="/tmp/${BASE_NAME}.manifest.json"
OBJECT_DUMP="${PREFIX}/${BASE_NAME}.dump"
OBJECT_MANIFEST="${PREFIX}/${BASE_NAME}.manifest.json"

echo "[snapshot] 1/4 Taking consistent compressed pg_dump (${BASE_NAME})..."
pg_dump "${DB_URL}" -Fc --no-owner --no-privileges --lock-wait-timeout=15000 -f "${DUMP_PATH}"

DUMP_BYTES="$(wc -c < "${DUMP_PATH}" | tr -d ' ')"
if [ "${DUMP_BYTES}" -le 0 ]; then
  echo "ABORT: generated dump is empty" >&2
  exit 1
fi

SHA256="$(sha256sum "${DUMP_PATH}" | awk '{print $1}')"
TABLE_COUNT="$(pg_restore -l "${DUMP_PATH}" | grep -c ' TABLE DATA ' || true)"

echo "[snapshot] 2/4 Dump verified: ${DUMP_BYTES} bytes, ${TABLE_COUNT} tables, sha256=${SHA256}"

jq -n \
  --arg timestamp "${STAMP}" \
  --arg label "${SAFE_LABEL}" \
  --arg bucket "${BUCKET}" \
  --arg object "${OBJECT_DUMP}" \
  --arg sha256 "${SHA256}" \
  --argjson bytes "${DUMP_BYTES}" \
  --argjson tables "${TABLE_COUNT}" \
  '{
    timestamp: $timestamp,
    label: $label,
    rpo_source: "neon-postgresql",
    bucket: $bucket,
    object: $object,
    bytes: $bytes,
    tables: $tables,
    sha256: $sha256,
    immutable_write_only: true
  }' > "${MANIFEST_PATH}"

echo "[snapshot] 3/4 Fetching short-lived OAuth2 token from Cloud Run Metadata Server..."
ACCESS_TOKEN="$(curl -sf -H 'Metadata-Flavor: Google' \
  'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token' | jq -r '.access_token')"

if [ -z "${ACCESS_TOKEN}" ] || [ "${ACCESS_TOKEN}" = "null" ]; then
  echo "ABORT: failed to obtain GCP access token" >&2
  exit 1
fi

upload_object() {
  src="$1"
  obj="$2"
  ctype="$3"
  enc_obj="$(printf '%s' "${obj}" | jq -sRr @uri)"
  http_code="$(curl -sS -o /tmp/gcs_resp.json -w '%{http_code}' -X POST \
    -H "Authorization: Bearer ${ACCESS_TOKEN}" \
    -H "Content-Type: ${ctype}" \
    --data-binary "@${src}" \
    "https://storage.googleapis.com/upload/storage/v1/b/${BUCKET}/o?uploadType=media&name=${enc_obj}")"
  if [ "${http_code}" != "200" ]; then
    echo "ABORT: GCS upload failed for ${obj} (HTTP ${http_code}): $(cat /tmp/gcs_resp.json)" >&2
    exit 1
  fi
}

echo "[snapshot] 4/4 Uploading append-only snapshot + SHA256 manifest to gs://${BUCKET}/${PREFIX}/..."
upload_object "${DUMP_PATH}" "${OBJECT_DUMP}" "application/octet-stream"
upload_object "${MANIFEST_PATH}" "${OBJECT_MANIFEST}" "application/json"

echo "[snapshot] SUCCESS: gs://${BUCKET}/${OBJECT_DUMP} (${DUMP_BYTES} B, ${TABLE_COUNT} tables, sha256=${SHA256})"
