#!/usr/bin/env bash
#
# Best-effort pre-deploy Postgres backup.
#
# Usage: bash scripts/db-backup.sh <deploy-sha> [backup-dir]
#
# Writes a custom-format dump to <backup-dir>/pre-deploy-<sha>-<timestamp>.dump
# when pg_dump is available and a postgres URL can be resolved (DATABASE_URL or
# the app's .env). Every skip path exits 0: the nightly dump in
# /var/backups/noor already covers restores, so a missing client must never
# fail a deploy.
#
# Env overrides: APP_DIR (default $PWD), BACKUP_DIR (default $APP_DIR/backups),
# KEEP_DEPLOY_BACKUPS (default 10).
set -euo pipefail

SHA="${1:-manual}"
APP_DIR="${APP_DIR:-$PWD}"
BACKUP_DIR="${2:-${BACKUP_DIR:-$APP_DIR/backups}}"
KEEP="${KEEP_DEPLOY_BACKUPS:-10}"

warn() { echo "⚠ $*" >&2; }

if ! command -v pg_dump >/dev/null 2>&1; then
  warn "pg_dump not found — skipping the pre-deploy database backup."
  exit 0
fi

db_url="${DATABASE_URL:-}"
if [ -z "$db_url" ] && [ -f "$APP_DIR/.env" ]; then
  # Prisma loads .env itself; the shell does not. Accept quoted values, CRLF
  # line endings and URLs whose query string contains '='.
  db_url="$(
    grep -m1 '^DATABASE_URL=' "$APP_DIR/.env" 2>/dev/null \
      | cut -d= -f2- \
      | tr -d '\r' \
      | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' \
            -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'$//"
  )" || true
fi

if [ -z "$db_url" ]; then
  warn "DATABASE_URL not found — skipping the pre-deploy database backup."
  exit 0
fi

mkdir -p "$BACKUP_DIR"
backup_file="$BACKUP_DIR/pre-deploy-${SHA}-$(date -u +%Y%m%dT%H%M%SZ).dump"

if pg_dump --format=custom --no-owner --no-privileges --file "$backup_file" "$db_url"; then
  echo "▶ Pre-deploy database backup: $backup_file"
  # Keep the newest $KEEP deploy dumps.
  ls -1t "$BACKUP_DIR"/pre-deploy-*.dump 2>/dev/null \
    | tail -n +$((KEEP + 1)) \
    | xargs -r rm -f --
else
  warn "pg_dump failed — continuing without a pre-deploy backup."
fi

exit 0
