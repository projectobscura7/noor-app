# AGENTS.md — Noor app

Instructions for AI coding agents (Cline, Claude Code, Codex, Copilot, etc.) working in this repo.

## What this repo is

Next.js 15 (App Router) Islamic super-app: landing page at `/`, PWA app + admin panel + REST-ish API.
Full architecture map: `public/ARCHITECTURE.md`. Security/perf audit of every API route: `docs/BACKEND-AUDIT.md`.
Setup, env vars, scripts: `README.md`.

## Ground rules

1. **Never commit `.env`** or any real secret. Never hardcode keys in source. Config comes from env vars documented in `.env.example`.
2. **Never commit SQLite `*.db` files** (past incident: user password hashes leaked into git history — BACKEND-AUDIT §15). Postgres only.
3. **Do not increase baselines.** `npm run lint` and `npm run typecheck` are gated by `scripts/lint-baseline.json` / `scripts/typecheck-baseline.json`. Fix errors; if a baseline count grows, the PR is wrong.
4. **Run the checks before finishing:**
   ```bash
   npm run lint && npm run typecheck && npm test && npm run build
   ```
   All four must pass. Tests: `src/**/__tests__/*.test.ts` (Vitest, node env, no real DB/network).
5. Match existing patterns:
   - API routes: validate with zod, use `withAuth`/admin token helpers in `src/lib/`, return typed `NextResponse`, log via `src/lib/` logger.
   - UI: Tailwind v4 + Radix primitives in `src/components/ui/`; feature components beside their feature (`src/components/quran/`, `.../landing/`, `.../admin/`).
   - State: zustand stores in `src/stores/`; server fetching via TanStack Query hooks in `src/hooks/`.
   - i18n: user-facing strings go through `src/lib/i18n` (locales `en, az, tr, ka, ar, ru`) AND `src/messages/*.json` (next-intl, `[locale]` routes). Add keys to all locales.
6. Migrations: edit `prisma/schema.prisma`, then `npm run db:migrate` (creates a timestamped folder under `prisma/migrations/`). Never edit an applied migration. Commit the generated migration files.
7. Security posture (keep it): security headers in `next.config.ts`; CSP in `vercel.json`; rate limiting on auth/contact/newsletter routes; admin routes require `ADMIN_PASSWORD`/`ADMIN_SECRET` or a next-auth session with admin role.

## Known quirks

- `typescript.ignoreBuildErrors` is `false` — the build fails on type errors. Good; keep it that way.
- `src/app/[locale]/` has Windows-artifact dirs (`[slug`, `[slug\]`) that are empty. Ignore them; don't move files into them.
- `public/noor-app.zip` is intentionally served (landing "Download ZIP" button + `/api/download-zip`). Regenerate with `python3 scripts/create-zip.py`; never include `.env` in it.
- `messages/*.json` (repo root) is a legacy next-intl copy; the live locale files are `src/messages/*.json` and `src/lib/i18n/locales/*.ts`. When in doubt, change both.
- Quran audio/text proxied from external CDNs (`api.alquran.cloud`, `everyayah.com`, `archive.org`) — see `src/lib/fetch-with-failover.ts`. Don't hardcode a single upstream.
- Dev servers/logs: `dev-*.log` files at repo root are local junk, gitignored; never commit.
- Prisma `postinstall` runs `prisma generate` — a fresh `npm install` needs a valid `prisma/schema.prisma` (it is committed).

## Git

- Default branch: `master` locally; CI triggers on `main` and `develop` (push to `main` for CI/deploy).
- Style: imperative-mood, scoped commit messages, e.g. `feat(quran): add word-by-word highlight`, `fix(auth): rate-limit reset endpoint`.
- Before pushing a large refactor, run the full check suite (rule 4).
