# Noor — Your Complete Islamic Companion

A production-grade Islamic web app + marketing **landing page** in one Next.js project:
prayer times, Quran reader (audio, tajweed, tafsir, word-by-word), an admin-managed
dhikr library (audio, video, reading, collections, offline downloads), Qibla compass,
Hijri calendar, Islamic ebook library, blog/knowledge hub, user accounts, and a full
admin panel. Installable as a PWA.

- **Landing page** — `/` (`src/components/landing/*`, rendered by `src/app/LandingPageClient.tsx`)
- **Main app (PWA)** — `src/app/(app)/*` + locale routes `src/app/[locale]/*`
- **Admin panel** — `src/app/(app)/admin/*` (password + secret token gated)
- **Auth** — next-auth v4 (email/password, optional Google/GitHub OAuth, email verification, password reset)

Deep docs live in [`public/ARCHITECTURE.md`](public/ARCHITECTURE.md) (full map of the codebase)
and [`docs/BACKEND-AUDIT.md`](docs/BACKEND-AUDIT.md) (API-by-API security/perf audit).

## Stack

| Layer      | Tech |
|------------|------|
| Framework  | Next.js 16 (App Router, Turbopack, `output: "standalone"`), React 19, TypeScript 5.9 |
| Styling    | Tailwind CSS v4 + Radix UI + shadcn-style components, framer-motion |
| Data       | PostgreSQL + Prisma 7 (`prisma/schema.prisma`), optional Upstash Redis (L2 cache/rate limit) |
| Auth       | next-auth v4 + @auth/prisma-adapter |
| i18n       | Website: `en, ru, ar`; in-app shell: `en, az, tr, ka, ru` (custom zustand i18n + next-intl for website routes) |
| State      | Zustand stores (`src/stores/`), TanStack Query |
| Email      | Resend |
| Observability | Sentry (`src/instrumentation*.ts`) |
| Tests      | Vitest (1,000+ unit/integration tests; 1025 current, no real DB/network) + Playwright E2E/a11y |
| CI         | GitHub Actions (`.github/workflows/ci.yml`) — gitleaks, audits, lint, typecheck, tests+coverage, build, Lighthouse, E2E |

## Quick start (local)

Requirements: **Node 20.9+** (CI uses Node 22 LTS), **Docker** (for Postgres/Redis) or a managed Postgres (Neon/Supabase).

```bash
# 1. Install dependencies (postinstall runs `prisma generate`)
npm install

# 2. Environment
cp .env.example .env   # then edit values (see below)

# 3. Database
docker compose up -d postgres redis     # skip if using a managed DB
npm run db:migrate                      # apply prisma/migrations
npm run db:seed                         # optional: seed reference data (editions, verses, methods, reciters, events)

# 4. Run
npm run dev            # http://localhost:3000
```

### Required environment variables (`.env`)

| Var | Purpose |
|-----|---------|
| `DATABASE_URL` | PostgreSQL connection string |
| `NEXTAUTH_SECRET` | next-auth session secret — `openssl rand -base64 32` |
| `NEXTAUTH_URL` | `http://localhost:3000` in dev; in production a public `https://` URL |
| `ADMIN_PASSWORD`, `ADMIN_SECRET` | Admin panel login — random values, never placeholders |
| `NEXT_PUBLIC_SITE_URL` | Canonical URL for metadata and email links (falls back to `NEXTAUTH_URL`) |
| `RESEND_API_KEY` + `EMAIL_FROM` | Required in production: signup verification and password reset (verified Resend domain) |
| `TRUSTED_PROXY_COUNT` | Proxies in front that append `X-Forwarded-For` — `1` for Caddy/Vercel; `0` ignores the header (IP rate limits share one bucket) |

**Config is validated at startup** (`src/lib/env.ts` via `src/instrumentation.ts`). Production refuses to boot when a required secret is missing, shorter than 32 characters, left at a `.env.example` placeholder (`change-me…`, `noor2024`, …), or when `NEXTAUTH_URL` is not a public HTTPS URL. In development missing/failed email delivery returns a visible verification or reset link in the UI instead of silently creating an unverifiable account.

OAuth (`GOOGLE_*`/`GITHUB_*`), `UPSTASH_REDIS_REST_URL/TOKEN` (caching + rate limiting),
`CONTACT_EMAIL` (contact-form recipient; defaults to `EMAIL_FROM`), `SENTRY_*` and storage vars are optional. See `.env.example` for the full annotated list.

> ⚠️ `.env` is gitignored and must never be committed. `.env.example` is the template.

## Scripts

| Command | What it does |
|---------|--------------|
| `npm run dev` | Dev server on :3000 |
| `npm run build` | Production build (standalone output) |
| `npm run build:clean` | Stop the dev server, clear `.next`, then build (Windows-safe) |
| `npm run start` | Run the standalone production server |
| `npm run lint` / `lint:fix` | ESLint |
| `npm run typecheck` | `tsc --noEmit` (has a baseline: `scripts/typecheck-baseline.json` — reduce, never increase) |
| `npm test` / `test:watch` | Vitest unit tests |
| `npm run test:coverage` | Unit tests with v8 coverage and the CI floors |
| `npm run e2e` | Playwright public-route smoke + axe accessibility scans (set `E2E_BASE_URL=http://localhost:3000` to reuse the dev server) |
| `npm run lint:baseline` / `typecheck:baseline` | Regression gates against the recorded baselines (both at 0) |
| `npm run verify:live` | Live route sweep against a running server (default `http://localhost:3000`) |
| `npm run check:bundle` | JS bundle budget gate — run after `npm run build` |
| `npm run check:assets` | Large-asset budget gate (books, ZIP, audio, images) |
| `npm run audit:runtime` | Fail if a high/critical advisory affects a package imported by runtime source |
| `npm run db:migrate` | Create/apply dev migrations |
| `npm run db:migrate:deploy` | Apply migrations in production/CI |
| `npm run db:check-schema` | Fail if migrations and `schema.prisma` drift |
| `npm run db:push` | Push schema without migration files |
| `npm run db:seed` | Seed reference content (`src/lib/postgres-migration.ts`); the ebook Library is admin-managed and is not seeded |
| `npm run db:reset` | Reset DB (destroys data) |

## Deployment

Any target works; two are pre-configured:

1. **Vercel** — zero-config; security headers and CSP are sent by the app (`next.config.ts`), `vercel.json` adds cache headers. Connect the repo and set the env vars above.
2. **Self-hosted standalone** — `npm run build` produces `.next/standalone/server.js`:
   ```bash
   npm run build && node .next/standalone/server.js
   ```
   The included `Caddyfile` reverse-proxies :81 → :3000 with caching + compression headers.
   `docker-compose.yml` provides Postgres 16 + Redis 7 for the server.

CI (GitHub Actions) runs lint → typecheck → tests → build on every push/PR to
`main`/`develop`, then deploys to Vercel (needs `VERCEL_TOKEN/ORG_ID/PROJECT_ID` secrets).

## Notes for maintainers / AI assistants

- **Read `AGENTS.md` first** — conventions, gotchas, and the "never do this" list.
- `public/noor-app.zip` is a *served asset* (landing-page "Download ZIP" button + `/api/download-zip`).
  Regenerate it with `python3 scripts/create-zip.py` after major changes; it must never contain `.env`.
- Lint/typecheck have JSON baselines (`scripts/*.baseline.json`) to track pre-existing issues —
  new code must not increase the counts.
- SQLite `*.db` files are gitignored on purpose (they once leaked password hashes — see BACKEND-AUDIT §15).
  Postgres is the only supported database.
- The [locale] route tree contains Windows-artifact directories like `[slug` (unbalanced brackets);
  they are empty and ignored by Next.js — don't "fix" by adding files there.
