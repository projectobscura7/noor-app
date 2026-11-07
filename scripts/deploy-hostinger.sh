#!/usr/bin/env bash
#
# Deploy the Noor app to a Hostinger VPS (or any Ubuntu box) running the
# Next.js standalone server under systemd. See docs/DEPLOY-HOSTINGER.md.
#
# Usage (run as root or via sudo, from anywhere):
#   APP_DIR=/var/www/noor BRANCH=master bash scripts/deploy-hostinger.sh
#   APP_DIR=/var/www/noor bash scripts/deploy-hostinger.sh --seed
#
# Env overrides: APP_DIR (default /var/www/noor), BRANCH (default master),
# SERVICE (default noor), HEALTH_URL (default http://127.0.0.1:3000/api/health)
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/noor}"
BRANCH="${BRANCH:-master}"
SERVICE="${SERVICE:-noor}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:3000/api/health}"
DO_SEED=0
for arg in "$@"; do
  case "$arg" in
    --seed) DO_SEED=1 ;;
    *) echo "unknown arg: $arg" >&2; exit 2 ;;
  esac
done

cd "$APP_DIR"
echo "▶ Deploying from branch: $BRANCH"

# 1. Code
git fetch origin
git checkout "$BRANCH"
git pull --ff-only origin "$BRANCH"

# 2. Dependencies (exact lockfile)
npm ci

# 3. Prisma client + database migrations (never run migrate dev in prod)
npx prisma generate
npx prisma migrate deploy
if [ "$DO_SEED" = "1" ]; then
  npm run db:seed
fi

# 4. Production build (standalone output)
npm run build

# 5. Stage the standalone bundle next to the repo
rm -rf "$APP_DIR/standalone"
cp -r .next/standalone "$APP_DIR/standalone"
cp -r public "$APP_DIR/standalone/"
mkdir -p "$APP_DIR/standalone/.next"
cp -r .next/static "$APP_DIR/standalone/.next/static"
# Prisma engines are loaded dynamically — make sure they travel with the bundle
if [ -d node_modules/.prisma ]; then
  mkdir -p "$APP_DIR/standalone/node_modules"
  cp -r node_modules/.prisma "$APP_DIR/standalone/node_modules/"
fi

# 6. .env guard
if [ ! -f "$APP_DIR/.env" ]; then
  echo "⚠ $APP_DIR/.env is missing — create it from .env.example before starting." >&2
fi

# 7. Ownership + restart
chown -R "${SERVICE}:${SERVICE}" "$APP_DIR/standalone" 2>/dev/null || true
systemctl restart "$SERVICE"

# 8. Health check
for i in $(seq 1 15); do
  if curl -fsS "$HEALTH_URL" >/dev/null 2>&1; then
    echo "✔ Deploy OK — health endpoint responding"
    exit 0
  fi
  sleep 2
done
echo "✖ Health check failed after 30s — check: journalctl -u $SERVICE -n 100" >&2
exit 1
