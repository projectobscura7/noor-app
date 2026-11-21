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
| `APP_URL` | `https://your-domain.com` (scheduled cache-warming needs an absolute base) |
| `RESEND_API_KEY` + `EMAIL_FROM` | **required** — signup verification/reset; sender must use a domain verified at resend.com/domains |

Startup config validation (`src/lib/env.ts`) aborts a production boot when any of
the secrets above are missing, too short, or still set to a `.env.example`
placeholder. After deploys, check `journalctl -u noor -n 50`; the service should be
running without an `EnvValidationError`. Registration additionally returns 503
instead of creating an unverifiable account when email delivery is not configured.

Optional: `UPSTASH_REDIS_REST_URL/TOKEN` (shared cache/rate limits — on a single
VPS the in-process fallback works without Redis), `SENTRY_*`, `LOG_LEVEL`.

## 4. First build

```bash
cd /var/www/noor
sudo -u noor npm ci
sudo -u noor npx prisma generate
sudo -u noor npx prisma migrate deploy
sudo -u noor npm run db:seed        # optional: curated ebooks/editions/verses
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
```

## 7. Deploy updates

The script pulls, installs, migrates, builds, stages the standalone bundle and
restarts the service:

```bash
cd /var/www/noor
sudo -u noor bash scripts/deploy-hostinger.sh          # or: git pull origin master
sudo -u noor bash scripts/deploy-hostinger.sh --seed   # add --seed after content changes
```

Optional: GitHub Actions → VPS automation is in
`.github/workflows/deploy-hostinger.yml` — set the repo secrets
`VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`, `VPS_APP_DIR` and every push to
`main`/`master` deploys automatically.

## 8. Backups

```bash
# Nightly Postgres dump (crontab -e)
0 2 * * * /usr/bin/pg_dump -Fc noor > /var/backups/noor-$(date +\%F).dump
# Uploads live in /var/www/noor/standalone/public (local storage driver) — include in backup
```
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
