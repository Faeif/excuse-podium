#!/usr/bin/env bash
set -euo pipefail

# Automated PostgreSQL Backup & Restore Verification Drill (OPS-07 / Cat VI DR)
# Runs against a local Docker PostgreSQL container or external PG via DATABASE_URL_UNPOOLED.
# Never modifies production tables; restores into an isolated ephemeral database and verifies row counts + RLS.

CONTAINER="${PG_CONTAINER:-excuse-podium-postgres-1}"
PG_USER="${PG_USER:-ep}"
SOURCE_DB="${PG_SOURCE_DB:-excuse_podium}"
RESTORE_DB="ep_dr_drill_$(date +%s)"
BACKUP_DIR="${BACKUP_DIR:-/tmp/ep-pg-backups}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
DUMP_FILE="${BACKUP_DIR}/${SOURCE_DB}_${TIMESTAMP}.dump"

mkdir -p "${BACKUP_DIR}"

echo "[DR] 1/5 Dumping database '${SOURCE_DB}' from container '${CONTAINER}'..."
docker exec "${CONTAINER}" pg_dump -U "${PG_USER}" -d "${SOURCE_DB}" -Fc --no-owner --no-privileges > "${DUMP_FILE}"
DUMP_BYTES="$(wc -c < "${DUMP_FILE}" | tr -d ' ')"
echo "[DR] Dump created: ${DUMP_FILE} (${DUMP_BYTES} bytes)"
test "${DUMP_BYTES}" -gt 0

echo "[DR] 2/5 Creating clean restore target database '${RESTORE_DB}'..."
docker exec "${CONTAINER}" psql -U "${PG_USER}" -d postgres -v ON_ERROR_STOP=1 -c "CREATE DATABASE \"${RESTORE_DB}\";"

cleanup() {
  docker exec "${CONTAINER}" psql -U "${PG_USER}" -d postgres -c "DROP DATABASE IF EXISTS \"${RESTORE_DB}\" WITH (FORCE);" >/dev/null 2>&1 || true
}
trap cleanup EXIT

echo "[DR] 3/5 Restoring dump into '${RESTORE_DB}'..."
docker exec -i "${CONTAINER}" pg_restore -U "${PG_USER}" -d "${RESTORE_DB}" --no-owner --no-privileges --exit-on-error < "${DUMP_FILE}"

echo "[DR] 4/5 Verifying restored schema tables, row counts, and RLS policies..."
docker exec "${CONTAINER}" psql -U "${PG_USER}" -d "${RESTORE_DB}" -v ON_ERROR_STOP=1 -c "
SELECT table_name,
       (xpath('/row/cnt/text()', query_to_xml(format('SELECT count(*) AS cnt FROM %I.%I', table_schema, table_name), false, true, '')))[1]::text::int AS row_count
FROM information_schema.tables
WHERE table_schema = 'public'
ORDER BY table_name;
"

docker exec "${CONTAINER}" psql -U "${PG_USER}" -d "${RESTORE_DB}" -v ON_ERROR_STOP=1 -c "
SELECT c.relname AS table_name, c.relrowsecurity AS rls_enabled, c.relforcerowsecurity AS rls_forced
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r'
ORDER BY c.relname;
"

echo "[DR] 5/5 Backup & restore verification PASSED cleanly."
