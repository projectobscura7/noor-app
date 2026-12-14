# Deploying Noor on a Hostinger VPS

Production deployment for a **Hostinger VPS** (Ubuntu 22.04/24.04, ≥2 GB RAM recommended).
The app runs as a **Next.js standalone server** under systemd behind **Caddy 2**
(automatic HTTPS), with **PostgreSQL 16** and optional Redis.

Contents: [1. Server prep](#1-server-prep) · [2. Database](#2-database) · [3. App + env](#3-app--env) ·
[4. First build](#4-first-build) · [5. Caddy + HTTPS](#5-caddy--https) · [6. systemd](#6-systemd) ·
[7. Deploy updates](#7-deploy-updates) · [8. Backups](#8-backups) · [9. Security checklist](#9-security-checklist)

---

## 1. Server prep

```bash
# One-time
sudo apt update && sudo apt upgrade -y
sudo apt install -y git curl ca-certificates build-essential ufw

# Node.js 22 LTS (NodeSource)
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
node -v   # v22.x

# Docker (for Postgres/Redis containers) — or use Hostinger's native Postgres, see §2
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER   # re-login after

# Firewall: allow only SSH, HTTP(S)
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw --force enable
```

## 2. Database

**Option A — Docker (recommended, everything local):**

```bash
cd /var/www/noor   # after §3
sudo docker compose up -d postgres redis
```
`docker-compose.yml` binds Postgres/Redis to **127.0.0.1 only** (never exposed to
the network). Change `POSTGRES_USER`/`POSTGRES_PASSWORD` from the defaults and
match them in `DATABASE_URL`.

**Option B — native Postgres 16:**

```bash
sudo apt install -y postgresql postgresql-contrib
sudo -u postgres psql -c "CREATE USER noor WITH PASSWORD '<strong-password>';"
sudo -u postgres psql -c "CREATE DATABASE noor OWNER noor;"
```
`DATABASE_URL="postgresql://noor:<strong-password>@127.0.0.1:5432/noor?schema=public"`

## 3. App + env

```bash
# Service user + directory (owned by noor)
sudo useradd --system --create-home --home-dir /var/www/noor noor
sudo mkdir -p /var/www/noor && sudo chown noor:noor /var/www/noor
sudo -u noor git clone https://github.com/<you>/noor-app.git /var/www/noor

# Environment
cd /var/www/noor
sudo -u noor cp .env.example .env
sudo -u noor nano .env
```

Required values (generate secrets with `openssl rand -base64 32`):

| Var | Value |
|---|---|
| `DATABASE_URL` | Postgres URL from §2 |
| `NEXTAUTH_SECRET` | random 32+ bytes |
| `NEXTAUTH_URL` | `https://your-domain.com` (public HTTPS; startup aborts otherwise) |
| `ADMIN_PASSWORD` / `ADMIN_SECRET` | random 32+ chars — template placeholders abort startup |
| `NEXT_PUBLIC_SITE_URL` | `https://your-domain.com` (metadata/email links) |
| `TRUSTED_PROXY_COUNT` | `1` (Caddy is the single proxy in front of the app; without it, IP-based rate limits share one bucket) |
| `APP_URL` | `https://your-domain.com` (scheduled cache-warming needs an absolute base) |
| `RESEND_API_KEY` + `EMAIL_FROM` | **required** — signup verification/reset; sender must use a domain verified at resend.com/domains. Never use `onboarding@resend.dev` in production: Resend's testing sender only delivers to the account owner. The admin dashboard warns when the testing sender is configured. |
| `CONTACT_EMAIL` | optional — where contact-form notifications go (defaults to the `EMAIL_FROM` address) |

Startup config validation (`src/lib/env.ts`) aborts a production boot when any of
the secrets above are missing, too short, or still set to a `.env.example`
placeholder. After deploys, check `journalctl -u noor -n 50`; the service should be
running without an `EnvValidationError`. Registration additionally returns 503
instead of creating an unverifiable account when email delivery is not configured.

Optional: `UPSTASH_REDIS_REST_URL/TOKEN` (shared cache/rate limits — on a single
VPS the in-process fallback works without Redis), `SENTRY_*`, `LOG_LEVEL`.

### Deploy preflight

Run `sudo -u noor npm run deploy:preflight` (the deploy script runs it
automatically after `npm ci`, before migrations and the build). It applies the
same production rules as startup validation, then additionally checks:

- `DATABASE_URL` parses as a `postgresql://` URL.
- VAPID: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` are either
  all set or all absent, the keys decode to 65/32-byte P-256 material, and the
  subject starts with `mailto:` or `https://`.
- `PUSH_DISPATCH_SECRET`, when set, is at least 32 characters.
- Upstash URL and token are set together (or not at all).

It prints variable names only (never values) and exits non-zero on errors, so a
deploy aborts before touching the database or building; the previous release
keeps serving.

### Web Push reminders (optional)

Generate a VAPID keypair once — `npx web-push generate-vapid-keys` — then set
`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` (a `mailto:` or
`https:` contact). Add a random 32+ character `PUSH_DISPATCH_SECRET` for manual
or external dispatch runs.

On a long-lived standalone server the job queue runs a dispatch pass every five
minutes when the VAPID keys are present, so no cron entry is required. If you
prefer an external scheduler (or run serverless), call the endpoint instead:

```bash
*/5 * * * * curl -fsS -X POST -H "x-push-dispatch-secret: <secret>" https://your-domain.com/api/push/dispatch >/dev/null
```

Reminders respect each subscription's local timezone, calculation method, quiet
hours and enabled prayers; a subscription the push service reports as gone is
pruned automatically. The settings UI reports notifications as unavailable when
the VAPID keys are missing.

## 4. First build

```bash
cd /var/www/noor
sudo -u noor npm ci
sudo -u noor npm run deploy:preflight   # validates the production env before any DB/build work
sudo -u noor npx prisma generate
sudo -u noor npx prisma migrate deploy
sudo -u noor npm run db:seed        # optional: editions/verses/prayer methods/reciters/events (ebooks are admin-managed)
sudo -u noor npm run build
```
Then stage the bundle exactly like the deploy script does (§7), or simply run
`sudo -u noor bash scripts/deploy-hostinger.sh` once systemd is in place (§6).

## 5. Caddy + HTTPS

```bash
# Install Caddy (cloudsmith stable repo)
sudo apt install -y debian-keyring debian-archive-keyring apt-transport-https curl
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt update && sudo apt install -y caddy
```

1. **DNS**: point an A record (`noor.example.com` → VPS IP) at your domain first.
2. Copy the Caddyfile and run with the domain:
```bash
sudo cp /var/www/noor/Caddyfile /etc/caddy/Caddyfile
sudo mkdir -p /etc/caddy/env
echo 'SITE_ADDRESS=noor.example.com' | sudo tee /etc/caddy/env/site.address
sudo systemctl restart caddy
```
Caddy auto-provisions Let's Encrypt TLS on `:443` and redirects `:80`.
Without `SITE_ADDRESS` it serves plaintext on `:81` (local testing only).

## 6. systemd

```bash
sudo cp /var/www/noor/deploy/noor.service /etc/systemd/system/noor.service
sudo systemctl daemon-reload
sudo systemctl enable --now noor
journalctl -u noor -f      # logs
curl -s http://127.0.0.1:3000/api/health
# Deep readiness: also probes quran-api, quran-com, prayer-api and the audio CDNs
# (results cached 60s; returns 503 if the DB or any upstream is down).
curl -s "http://127.0.0.1:3000/api/health?deep=1"
```

## 7. Deploy updates

The script fetches `main`, installs, validates the production environment
(failing before any database or build work when it is incomplete), migrates,
builds, stages the new standalone bundle, archives the previous one and restarts
the service. The old release keeps serving during the build. If the health check
fails, the previous release is restored automatically. After a successful health
check it runs the 42-check live sweep (`scripts/verify-phase-d.js`) against the
local server; the sweep is deliberately non-fatal so an upstream hiccup cannot
roll back a healthy release, but any failing route is printed in the deploy log
(`SMOKE_URL` overrides the derived base URL, `SMOKE_TIMEOUT_MS` the 15 s
per-request timeout).

The standalone server `chdir`s into its own bundle, so runtime uploads and
Dhikr media are written under the live release
(`standalone/public/{uploads,media,images,covers,books}` and
`standalone/.data/dhikr-media`). Every deploy migrates those directories into
`/var/www/noor/persistent/{public,data}`, seeds newly shipped files without
overwriting uploads, and symlinks the new release to the durable copies.
Deleting an upload removes the persistent file. The
`uploads`/`media`/`images`/`covers`/`books` app routes serve files written after
server start, because Next indexes `public/` only at boot. Back up
`persistent/public` and `persistent/data`. With `STORAGE_DRIVER=blob`, admin
media goes to Vercel Blob, while Dhikr media still uses `persistent/data` unless
`DHIKR_MEDIA_DIR` points elsewhere.

```bash
cd /var/www/noor
sudo -u noor bash scripts/deploy-hostinger.sh          # deploy main
sudo -u noor bash scripts/deploy-hostinger.sh --sha <commit>   # exact commit
sudo -u noor bash scripts/deploy-hostinger.sh --seed   # add --seed after content changes
```

Run it as the service user (`noor`) with passwordless `sudo systemctl`, or as
root. Releases are kept in `/var/www/noor/releases` (default: 5). List and roll
back:

```bash
sudo -u noor bash scripts/rollback-hostinger.sh --list
sudo -u noor bash scripts/rollback-hostinger.sh 20261121T101500Z-3997743
```

Rollback restores the previous standalone bundle only — Prisma migrations are
forward-only and are not reversed. Keep migrations backward-compatible with the
release that is currently serving.

### Migrations and restore points

`scripts/deploy-hostinger.sh` resolves `DATABASE_URL` (process env or `.env`)
and runs `pg_dump --format=custom` into
`$APP_DIR/backups/pre-deploy-<sha>-<timestamp>.dump` before
`prisma migrate deploy`, keeping the ten newest (`BACKUP_DIR` and
`KEEP_DEPLOY_BACKUPS` override the location and retention). The step is
best-effort: a host without `pg_dump` (Postgres running only in Docker) logs a
warning and continues — install `postgresql-client-16` or use the nightly dump
in `/var/backups/noor`.

- A failed migration aborts the deploy before the new bundle is promoted; the
  previous release keeps serving.
- After a failed migration, inspect `npx prisma migrate status` (and the
  `_prisma_migrations` table), fix the cause, then mark the failed record as
  rolled back — `npx prisma migrate resolve --rolled-back "<migration-name>"` —
  and redeploy.
- Migrations are forward-only: `rollback-hostinger.sh` restores the app bundle,
  not the schema. Each migration must stay backward-compatible with the release
  serving during the deploy.
- To undo a destructive migration, restore the pre-deploy dump into a scratch
  database first and verify it, then restore in place during a maintenance
  window:
  `pg_restore --clean --if-exists -d "$DATABASE_URL" "$BACKUP_DIR/pre-deploy-<sha>-<timestamp>.dump"`.
  Rehearse this against a scratch database before the first production deploy.

**GitHub Actions → VPS:** `.github/workflows/deploy-hostinger.yml` runs after
the **CI/CD Pipeline** workflow succeeds for a push to `main` and deploys that
exact `head_sha`. Auto-merged PRs are merged with `GITHUB_TOKEN`, which emits no
push event, so the **Merge Gate** workflow explicitly dispatches the deploy with
the resulting merge-commit SHA (`workflow_dispatch` is exempt from GitHub's
no-cascade rule). A manual dispatch deploys current `main` HEAD, or an explicit
`sha` input when provided; that SHA must be a full commit SHA already contained
in `main`. Set the repo secrets `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`,
`VPS_APP_DIR`; until `VPS_HOST`/`VPS_APP_DIR` exist the deploy job fails loudly
instead of reporting a successful no-op. The
VPS checkout needs a deploy key or credential for this private repository.
PR/fork CI runs can never trigger a production deploy.

## 8. Backups

Create the backup directory once, then add the cron entry that matches your
database option. The dump **must run inside the Postgres container** when you
used Option A — the host has no `pg_dump` client and the database is not
reachable as a host binary.

```bash
sudo mkdir -p /var/backups/noor
sudo chown root:root /var/backups/noor
```

**Option A — Docker Postgres** (`noor-postgres` is the container name in
`docker-compose.yml`; the container already has `POSTGRES_USER`/`POSTGRES_DB`):

```bash
# Nightly database dump (crontab -e)
0 2 * * * docker exec -T noor-postgres sh -c 'pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB"' > /var/backups/noor/noor-$(date +\%F).dump

# Uploads + Dhikr media (only when using the local storage driver)
0 3 * * * tar --ignore-failed-read -czf /var/backups/noor/media-$(date +\%F).tar.gz -C /var/www/noor persistent/public persistent/data
```

**Option B — native Postgres 16:**

```bash
0 2 * * * sudo -u postgres pg_dump -Fc noor > /var/backups/noor/noor-$(date +\%F).dump
0 3 * * * tar --ignore-failed-read -czf /var/backups/noor/media-$(date +\%F).tar.gz -C /var/www/noor persistent/public persistent/data
```

**Retention** — keep 7 daily dumps plus a 30-day copy (adjust the paths to
your policy):

```bash
# Keep the last 7 nightly dumps
find /var/backups/noor -name 'noor-*.dump' -mtime +7 -delete
# Keep the first-of-month dumps for 30 days (copy before the daily prune, e.g. in a monthly job)
cp /var/backups/noor/noor-$(date +\%Y-\%m-01).dump /var/backups/noor/monthly-$(date +\%Y-\%m).dump
find /var/backups/noor -name 'monthly-*.dump' -mtime +30 -delete
```

**Restore** (into a scratch database first; verify before switching the app):

```bash
# Option A
docker exec -i noor-postgres sh -c 'createdb -U "$POSTGRES_USER" noor_restore'
docker exec -i noor-postgres sh -c 'pg_restore -U "$POSTGRES_USER" -d noor_restore --clean --if-exists' < /var/backups/noor/noor-YYYY-MM-DD.dump
# Option B
sudo -u postgres createdb noor_restore
sudo -u postgres pg_restore -d noor_restore --clean --if-exists /var/backups/noor/noor-YYYY-MM-DD.dump
```

After verifying, point `DATABASE_URL` at the restored database (or rename the
databases) and restart `noor`. Restoring the media archive is
`tar -xzf media-YYYY-MM-DD.tar.gz -C /var/www/noor`; it restores
`persistent/public` and `persistent/data`.

### Restore drill, RPO and RTO

`npm run db:restore-drill` (`scripts/restore-drill.mjs`) automates the rehearsal:
it dumps the database configured in `DATABASE_URL`/`.env` in custom format,
creates a temporary `noor_drill_*` database, restores the dump into it, compares
the row count of every public table with the source, then drops the scratch
database (also on failure). It never writes to the source database and only
needs `CREATEDB` for the configured role. It uses local
`pg_dump`/`pg_restore`/`psql` when available and otherwise runs them inside the
running Postgres container (`--container noor-postgres` by default, with
localhost URLs remapped to `127.0.0.1:5432`).

```bash
npm run db:restore-drill                      # local pg tools or Docker fallback
node scripts/restore-drill.mjs --container noor-postgres   # force the container
node scripts/restore-drill.mjs --keep-dump    # keep the dump in a temp dir
```

- **RPO:** nightly dump at 02:00 (24 h) plus a pre-deploy dump before every
  release, so the worst case is the time since the last deploy or the nightly
  dump — 24 h at most. Shorten the nightly interval or add off-host copies if a
  smaller window is required.
- **RTO:** restoring a dump into a scratch database, verifying it, repointing
  `DATABASE_URL` and restarting `noor` targets under 10 minutes (the rollback
  gate); the actual copy time depends on database size. Track each drill's
  wall-clock time below.
- **Last drill:** 2026-12-14 — Docker container `noor-postgres`, dev dataset:
  33 tables, 331 rows, 17 `_prisma_migrations` rows, 2.09 s (dump + restore +
  verification). Re-run after schema or data-volume changes and whenever the
  backup tooling changes.

Also rotate `ADMIN_PASSWORD`/`NEXTAUTH_SECRET` when the repo is shared/public
(an old SQLite dev DB with password hashes once leaked into git history).

## 9. Security checklist

- [ ] `.env` never committed; secrets random (no `change-me` defaults)
- [ ] Service stays up after deploy (startup env validation would abort on missing/placeholder secrets)
- [ ] UFW enabled: only 22/80/443 open — **5432/6379/3000 closed**
- [ ] Postgres/Redis bound to 127.0.0.1 (docker-compose already does this)
- [ ] Caddy runs with `SITE_ADDRESS` set → HTTPS only
- [ ] `curl -I https://your-domain.com/api/health` → security headers present
- [ ] Optional: `UPSTASH_REDIS_REST_URL/TOKEN` for distributed rate limits
- [ ] Optional: `SENTRY_DSN` for error monitoring
