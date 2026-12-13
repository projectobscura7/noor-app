#!/usr/bin/env bash
#
# Deploy the Noor app to a Hostinger VPS (or any Ubuntu box) running the
# Next.js standalone server under systemd. See docs/DEPLOY-HOSTINGER.md.
#
# Usage (run as root or as the service user, from anywhere):
#   APP_DIR=/var/www/noor bash scripts/deploy-hostinger.sh
#   APP_DIR=/var/www/noor bash scripts/deploy-hostinger.sh --sha <commit>
#   APP_DIR=/var/www/noor bash scripts/deploy-hostinger.sh --seed
#
# Env overrides: APP_DIR (default /var/www/noor), BRANCH (default main),
# SERVICE (default noor), HEALTH_URL, RELEASES_DIR (default $APP_DIR/releases),
# KEEP_RELEASES (default 5).
#
# The previous standalone bundle is moved into RELEASES_DIR before the new one
# goes live. If the health check fails, the previous release is restored and
# the failed build is kept as a `failed-*` release for inspection.
set -euo pipefail

# Bash reads scripts incrementally. `git checkout` can replace this file while
# it is running, so execute a stable temporary copy after the initial parse.
if [ "${NOOR_DEPLOY_STABLE:-0}" != "1" ]; then
  stable_copy="${TMPDIR:-/tmp}/noor-deploy-$$.sh"
  cp "$0" "$stable_copy"
  NOOR_DEPLOY_STABLE=1 exec bash "$stable_copy" "$@"
fi
trap 'rm -f "$0"' EXIT

APP_DIR="${APP_DIR:-/var/www/noor}"
BRANCH="${BRANCH:-main}"
SERVICE="${SERVICE:-noor}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:3000/api/health}"
RELEASES_DIR="${RELEASES_DIR:-$APP_DIR/releases}"
KEEP_RELEASES="${KEEP_RELEASES:-5}"

DEPLOY_SHA=""
DO_SEED=0

usage() {
  sed -n '3,18p' "$0" | sed 's/^# \{0,1\}//'
}

while [ $# -gt 0 ]; do
  case "$1" in
    --seed)
      DO_SEED=1
      shift
      ;;
    --sha)
      [ $# -ge 2 ] || { echo "--sha requires a commit" >&2; exit 2; }
      DEPLOY_SHA="$2"
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "unknown arg: $1" >&2
      exit 2
      ;;
  esac
done

cd "$APP_DIR"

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
prune_releases() {
  mkdir -p "$RELEASES_DIR"
  # Keep the newest $KEEP_RELEASES release directories. No matches is fine.
  ls -1dt "$RELEASES_DIR"/* 2>/dev/null \
    | tail -n +$((KEEP_RELEASES + 1)) \
    | while IFS= read -r old; do
        rm -rf -- "$old"
      done || true
}

PREV_SHA="$(git rev-parse --short HEAD 2>/dev/null || echo unknown)"

# 1. Code — fetch first, then pin the requested commit (CI passes its SHA).
git fetch origin --prune
if [ -n "$DEPLOY_SHA" ]; then
  if ! git cat-file -e "${DEPLOY_SHA}^{commit}" 2>/dev/null; then
    echo "Commit $DEPLOY_SHA is not present after fetching origin." >&2
    exit 1
  fi
  git checkout --force "$DEPLOY_SHA"
  echo "▶ Deploying commit $DEPLOY_SHA (previous $PREV_SHA)"
else
  echo "▶ Deploying branch $BRANCH (previous $PREV_SHA)"
  git checkout "$BRANCH"
  git pull --ff-only origin "$BRANCH"
fi
NEW_SHA="$(git rev-parse --short HEAD)"

# 2. Dependencies (exact lockfile)
npm ci --no-audit --no-fund

# 2b. Preflight: fail before touching the database or building when the
# production environment is incomplete or malformed (the same validation the
# server applies at startup, plus VAPID/Upstash pairing checks).
echo "▶ Preflight: validating production environment"
node --import tsx scripts/preflight-deploy.ts

# 2c. Pre-deploy database backup (best effort; never fails the deploy). Gives
# every deploy its own restore point on top of the nightly dump.
APP_DIR="$APP_DIR" bash scripts/db-backup.sh "$NEW_SHA"

# 3. Prisma client + database migrations (never run migrate dev in prod)
npx prisma generate
npx prisma migrate deploy
if [ "$DO_SEED" = "1" ]; then
  npm run db:seed
fi

# 4. Production build (standalone output). The old release keeps serving while
# this runs.
npm run build

# 5. Stage the new bundle without touching the live one.
NEW_STANDALONE="$APP_DIR/.standalone.new"
rm -rf "$NEW_STANDALONE"
cp -r .next/standalone "$NEW_STANDALONE"
cp -r public "$NEW_STANDALONE/"
mkdir -p "$NEW_STANDALONE/.next"
cp -r .next/static "$NEW_STANDALONE/.next/static"
# Prisma engines are loaded dynamically — make sure they travel with the bundle
if [ -d node_modules/.prisma ]; then
  mkdir -p "$NEW_STANDALONE/node_modules"
  cp -r node_modules/.prisma "$NEW_STANDALONE/node_modules/"
fi

# 5b. Persist runtime uploads and Dhikr media across releases.
# The standalone server chdirs into its bundle, so the app writes uploads to
# <release>/public/<folder> and Dhikr media to <release>/.data/dhikr-media.
# Migrate the live release's data into $APP_DIR/persistent, seed newly shipped
# files without clobbering uploads, then symlink the new release to the durable
# copies. The dynamic media routes serve files written after server startup
# (Next indexes public/ only at boot).
UPLOAD_FOLDERS="uploads media images covers books"
PERSIST_ROOT="$APP_DIR/persistent"
PERSIST_PUBLIC="$PERSIST_ROOT/public"
PERSIST_DATA="$PERSIST_ROOT/data"
mkdir -p "$PERSIST_PUBLIC" "$PERSIST_DATA"

for dir in $UPLOAD_FOLDERS; do
  mkdir -p "$PERSIST_PUBLIC/$dir"
  # One-time migration from a release that still has real directories.
  if [ -d "$APP_DIR/standalone/public/$dir" ] && [ ! -L "$APP_DIR/standalone/public/$dir" ]; then
    cp -a -n "$APP_DIR/standalone/public/$dir/." "$PERSIST_PUBLIC/$dir/"
  fi
  # Add newly shipped files (seeded books/covers) without overwriting uploads.
  if [ -d "$NEW_STANDALONE/public/$dir" ]; then
    cp -a -n "$NEW_STANDALONE/public/$dir/." "$PERSIST_PUBLIC/$dir/"
  fi
  rm -rf "$NEW_STANDALONE/public/$dir"
  ln -s "$PERSIST_PUBLIC/$dir" "$NEW_STANDALONE/public/$dir"
done

# Dhikr media lives under .data/dhikr-media in the bundle.
if [ -d "$APP_DIR/standalone/.data" ] && [ ! -L "$APP_DIR/standalone/.data" ]; then
  cp -a -n "$APP_DIR/standalone/.data/." "$PERSIST_DATA/"
fi
if [ -d "$NEW_STANDALONE/.data" ] && [ ! -L "$NEW_STANDALONE/.data" ]; then
  cp -a -n "$NEW_STANDALONE/.data/." "$PERSIST_DATA/"
fi
rm -rf "$NEW_STANDALONE/.data"
ln -s "$PERSIST_DATA" "$NEW_STANDALONE/.data"

# 6. .env guard
if [ ! -f "$APP_DIR/.env" ]; then
  echo "⚠ $APP_DIR/.env is missing — create it from .env.example before starting." >&2
fi

# 7. Swap: archive the previous release, then promote the new one. If the
# promote fails, put the previous release back so the service keeps serving.
mkdir -p "$RELEASES_DIR"
PREV_RELEASE=""
if [ -d "$APP_DIR/standalone" ]; then
  PREV_RELEASE="$RELEASES_DIR/$(date -u +%Y%m%dT%H%M%SZ)-${PREV_SHA}"
  mv "$APP_DIR/standalone" "$PREV_RELEASE"
fi
if ! mv "$NEW_STANDALONE" "$APP_DIR/standalone"; then
  if [ -n "$PREV_RELEASE" ] && [ -d "$PREV_RELEASE" ]; then
    mv "$PREV_RELEASE" "$APP_DIR/standalone" || true
  fi
  echo "✖ Failed to promote the new bundle; previous release left in place." >&2
  exit 1
fi
if as_root; then
  chown -R "${SERVICE}:${SERVICE}" "$APP_DIR/standalone" "$RELEASES_DIR" "$APP_DIR/persistent" 2>/dev/null || true
fi

# 8. Restart + health check
run_systemctl restart "$SERVICE"
if ! health_ok; then
  echo "✖ Health check failed after 30s." >&2
  if [ -n "$PREV_RELEASE" ] && [ -d "$PREV_RELEASE" ]; then
    FAILED_RELEASE="$RELEASES_DIR/failed-$(date -u +%Y%m%dT%H%M%SZ)-${NEW_SHA}"
    if mv "$APP_DIR/standalone" "$FAILED_RELEASE"; then
      if mv "$PREV_RELEASE" "$APP_DIR/standalone"; then
        if as_root; then
          chown -R "${SERVICE}:${SERVICE}" "$APP_DIR/standalone" 2>/dev/null || true
        fi
        run_systemctl restart "$SERVICE"
        echo "↩ Rolled back to the previous release ($PREV_SHA)." >&2
        echo "  Failed build kept at: $FAILED_RELEASE" >&2
      else
        # Keep something runnable rather than leaving the path empty.
        mv "$FAILED_RELEASE" "$APP_DIR/standalone" 2>/dev/null || true
        echo "  Could not restore the previous release; failed build left live." >&2
      fi
    else
      echo "  Could not archive the failed build; previous release kept at $PREV_RELEASE." >&2
    fi
  else
    echo "  No previous release to roll back to." >&2
  fi
  echo "  Check: journalctl -u $SERVICE -n 100" >&2
  exit 1
fi

# 9. Post-deploy smoke: exercise every public route plus the admin auth gate
# against the local server. Non-fatal — an upstream hiccup must not roll back
# an otherwise healthy release — but every failure lands in the deploy log.
SMOKE_URL="${SMOKE_URL:-${HEALTH_URL%/api/health}}"
echo "▶ Post-deploy smoke ($SMOKE_URL)"
if ! node scripts/verify-phase-d.js "$SMOKE_URL"; then
  echo "⚠ Live sweep reported failures — the release is live; inspect the output above." >&2
fi

prune_releases
echo "✔ Deploy OK — $NEW_SHA is live and the health endpoint responds."
echo "  Previous release (if any): ${PREV_RELEASE:-none}"
