#!/usr/bin/env bash
# Database backup using pg_dump. Requires DATABASE_URL (or SUPABASE_DB_URL)
# pointing to the Supabase Postgres connection string (use the read-only
# backup role described in docs/OPERATIONS.md — never the service-role key).
# Run from cron / CI / Task Scheduler on a schedule; this script does NOT install a scheduler.
#
# Output: $BACKUP_DIR/alyara-<UTC>.sql.gz plus a .sha256 checksum file.
# Backups default to $HOME/alyara-backups (outside the repository) and are kept
# RETENTION_DAYS days (default 14).
#
# The .sha256 file contains the archive's file name (relative), so it can be
# verified from any directory that holds the archive:  sha256sum -c <file>.sha256
#
# Restore (into a FRESH database, e.g. staging or a new Supabase project):
#   gunzip -c alyara-<UTC>.sql.gz | psql "$TARGET_DATABASE_URL" -v ON_ERROR_STOP=1
# Verify a restore automatically with scripts/verify-restore.sh.
set -euo pipefail

DB_URL="${DATABASE_URL:-${SUPABASE_DB_URL:-}}"
if [ -z "$DB_URL" ]; then
  echo "ERROR: set DATABASE_URL or SUPABASE_DB_URL" >&2
  exit 1
fi

BACKUP_DIR="${BACKUP_DIR:-${HOME}/alyara-backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"

# Create files private from the start (owner-only on Linux/macOS).
umask 077
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR" 2>/dev/null || true

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
NAME="alyara-$STAMP.sql.gz"
FILE="$BACKUP_DIR/$NAME"
PARTIAL="$FILE.partial"

cleanup() {
  rm -f "$PARTIAL" 2>/dev/null || true
}
trap cleanup EXIT

# --no-owner keeps the dump restorable under a different role name.
# Privileges are intentionally NOT stripped: table grants, function grants and
# RLS policies must survive a restore, otherwise the restored app cannot read anything.
pg_dump --no-owner --format=plain --lock-wait-timeout=60s "$DB_URL" | gzip -9 > "$PARTIAL"

# Fail loudly if the archive is corrupt or empty before publishing it.
if [ ! -s "$PARTIAL" ] || ! gzip -t "$PARTIAL"; then
  echo "ERROR: backup archive is empty or corrupt; nothing was written." >&2
  exit 1
fi
mv "$PARTIAL" "$FILE"
chmod 600 "$FILE"

# Checksum uses the archive's base name so it verifies from any directory.
if command -v sha256sum >/dev/null 2>&1; then
  (cd "$BACKUP_DIR" && sha256sum "$NAME" > "$NAME.sha256")
elif command -v shasum >/dev/null 2>&1; then
  (cd "$BACKUP_DIR" && shasum -a 256 "$NAME" > "$NAME.sha256")
else
  echo "WARN: neither sha256sum nor shasum is available; no checksum written." >&2
fi
chmod 600 "$FILE.sha256" 2>/dev/null || true

echo "Backup written: $FILE ($(du -h "$FILE" 2>/dev/null | cut -f1))"

# Keep only the most recent RETENTION_DAYS backups (and their checksums).
find "$BACKUP_DIR" -maxdepth 1 -name 'alyara-*.sql.gz' -mtime "+${RETENTION_DAYS}" -print -delete
find "$BACKUP_DIR" -maxdepth 1 -name 'alyara-*.sql.gz.sha256' -mtime "+${RETENTION_DAYS}" -delete
