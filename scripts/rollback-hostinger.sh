#!/usr/bin/env bash
#
# Roll the Noor standalone deployment back to an archived release.
#
# Usage (run as root or as the service user):
#   bash scripts/rollback-hostinger.sh --list
#   bash scripts/rollback-hostinger.sh 20261121T101500Z-3997743
#
# Env overrides: APP_DIR (default /var/www/noor), SERVICE (default noor),
# HEALTH_URL, RELEASES_DIR (default $APP_DIR/releases).
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/noor}"
SERVICE="${SERVICE:-noor}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:3000/api/health}"
RELEASES_DIR="${RELEASES_DIR:-$APP_DIR/releases}"

as_root() { [ "$(id -u)" -eq 0 ]; }
run_systemctl() {
  if as_root; then
    systemctl "$@"
  else
    sudo systemctl "$@"
  fi
}
health_ok() {
  for _ in $(seq 1 15); do
    if curl -fsS "$HEALTH_URL" >/dev/null 2>&1; then
      return 0
    fi
    sleep 2
  done
  return 1
}
list_releases() {
  echo "Available releases in $RELEASES_DIR:"
  if [ -d "$RELEASES_DIR" ]; then
    ls -1dt "$RELEASES_DIR"/* 2>/dev/null | while IFS= read -r path; do
      echo "  $(basename "$path")"
    done
  fi
}

case "${1:-}" in
  ""|--list|-l)
    list_releases
    exit 0
    ;;
  -h|--help)
    sed -n '3,12p' "$0" | sed 's/^# \{0,1\}//'
    exit 0
    ;;
esac

TARGET_NAME="$1"
case "$TARGET_NAME" in
  */*|..|.*)
    echo "Invalid release name: $TARGET_NAME" >&2
    list_releases >&2
    exit 2
    ;;
esac

TARGET="$RELEASES_DIR/$TARGET_NAME"
if [ ! -d "$TARGET" ]; then
  echo "Release not found: $TARGET" >&2
  list_releases >&2
  exit 1
fi

cd "$APP_DIR"

CURRENT_ARCHIVE=""
if [ -d "$APP_DIR/standalone" ]; then
  CURRENT_ARCHIVE="$RELEASES_DIR/rolled-back-$(date -u +%Y%m%dT%H%M%SZ)"
  mv "$APP_DIR/standalone" "$CURRENT_ARCHIVE"
fi

if ! mv "$TARGET" "$APP_DIR/standalone"; then
  if [ -n "$CURRENT_ARCHIVE" ] && [ -d "$CURRENT_ARCHIVE" ]; then
    mv "$CURRENT_ARCHIVE" "$APP_DIR/standalone" || true
  fi
  echo "Failed to promote release $TARGET_NAME." >&2
  exit 1
fi
if as_root; then
  chown -R "${SERVICE}:${SERVICE}" "$APP_DIR/standalone" 2>/dev/null || true
fi

run_systemctl restart "$SERVICE"
if ! health_ok; then
  echo "✖ Rollback health check failed." >&2
  FAILED="$RELEASES_DIR/failed-rollback-$(date -u +%Y%m%dT%H%M%SZ)"
  mv "$APP_DIR/standalone" "$FAILED" 2>/dev/null || true
  if [ -n "$CURRENT_ARCHIVE" ] && [ -d "$CURRENT_ARCHIVE" ]; then
    mv "$CURRENT_ARCHIVE" "$APP_DIR/standalone"
    run_systemctl restart "$SERVICE"
    echo "  Restored the release that was live before the rollback attempt." >&2
  fi
  echo "  Check: journalctl -u $SERVICE -n 100" >&2
  exit 1
fi

echo "✔ Rollback OK — $TARGET_NAME is live and the health endpoint responds."
[ -n "$CURRENT_ARCHIVE" ] && echo "  Previous live release archived at: $CURRENT_ARCHIVE"
