# AGENTS.md — Noor app

Instructions for AI coding agents (Cline, Claude Code, Codex, Copilot, etc.) working in this repo.

## What this repo is

Next.js 16 (App Router) Islamic super-app: landing page at `/`, PWA app + admin panel + REST-ish API.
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
   - RTL: the website's Arabic locale sets `dir="rtl"` at the root (the in-app Noor shell itself is LTR-only). Use logical utilities (`ms/me`, `ps/pe`, `start/end`, `border-s/e`, `text-start/end`, `rounded-s/e`) instead of `ml/mr`, `left/right`, `border-l/r`, `text-left/right`. `rtl:`/`ltr:` variants are custom-defined in `globals.css` (Tailwind v4 ships none); use them only when logical utilities cannot express the mirror. Wrap Latin clocks, dates and mixed-language sentences in `<bdi dir="ltr">` when they sit inside RTL content.
   - State: zustand stores in `src/stores/`; server fetching via TanStack Query hooks in `src/hooks/`.
   - i18n: **website** languages are English, Russian, Arabic only (`src/messages/{en,ru,ar}.json`, next-intl `[locale]` routes, `src/i18n/routing.ts`). Add keys to all three. The in-app Noor shell still uses its own store in `src/lib/i18n` with `en, az, tr, ka, ar, ru` — alignment with the website set is a pending task; don't add new app-side locales.
6. Migrations (Prisma 7): the datasource URL lives in `prisma.config.ts` (not schema.prisma), and the runtime client uses the `@prisma/adapter-pg` driver adapter (`src/lib/db.ts`). Edit `prisma/schema.prisma`, create the migration (`npx prisma migrate dev --create-only --skip-generate --name <name>`), review the SQL, apply with `npx prisma migrate deploy`, and regenerate the client (`npx prisma generate` — stop the dev server first, it locks the Windows query engine DLL). Never edit an applied migration. Commit the migration files.
7. Security posture (keep it): security headers and CSP in `next.config.ts` (all targets; `vercel.json` only adds cache headers); rate limiting on auth/contact/newsletter routes (set `TRUSTED_PROXY_COUNT` to the number of proxies in front); admin routes require an HttpOnly admin cookie or a Bearer token, and production startup aborts on missing/placeholder secrets via `src/lib/env.ts`.

## Known quirks

- `typescript.ignoreBuildErrors` is `false` — the build fails on type errors. Good; keep it that way.
- **Windows dev/build lock:** `next dev` holds Prisma files under `.next/dev`; deleting `.next` while it runs fails with EPERM. Use `npm run build:clean` — it refuses while port 3000 is occupied, clears `.next`, then builds.
- **Next 16:** middleware is now `src/proxy.ts` (Node.js runtime by default). Next 16 re-runs the proxy on the internal target of a rewrite — `src/proxy.ts` marks requests with `x-noor-internal-rewrite` and no-ops the second pass, otherwise localized URLs (`/ru/блог`) loop with 307. Keep that marker when changing proxy/rewrite logic.
- **Standalone staging:** `next build` does not copy `.next/static` into `.next/standalone`. `scripts/deploy-hostinger.sh` stages `public/` and `.next/static` before restarting; running the standalone server locally without that copy 404s JS/CSS. The GitHub VPS workflow runs only after CI succeeds for a push to `main` and deploys the exact commit SHA; releases are archived under `$APP_DIR/releases` and `scripts/rollback-hostinger.sh` restores one.
- `src/app/[locale]/` has Windows-artifact dirs (`[slug`, `[slug\]`) that are empty. Ignore them; don't move files into them.
- `public/noor-app.zip` is intentionally served (landing "Download ZIP" button + `/api/download-zip`). It is built from the **git index** (tracked files only) with `python3 scripts/create-zip.py`; run it after `git add`, commit the regenerated ZIP, and use `--check` (also enforced in CI) to catch staleness. Never include `.env` in it.
- Website messages live only in `src/messages/{en,ru,ar}.json`; the in-app shell uses `src/lib/i18n/locales/{en,az,tr,ka,ru}.ts` (no Arabic in the app shell). The legacy root `messages/` catalog and `next-intl.config.ts` were removed; `src/i18n/config.ts` is the next-intl request config and must stay in place.
- Quran audio/text proxied from external CDNs (`api.alquran.cloud`, `everyayah.com`, `archive.org`) — see `src/lib/fetch-with-failover.ts`. Don't hardcode a single upstream.
- Dev servers/logs: `dev-*.log` files at repo root are local junk, gitignored; never commit.
- Prisma `postinstall` runs `prisma generate` — a fresh `npm install` needs a valid `prisma/schema.prisma` (it is committed).
- Force-stopping `next dev` (or running it over a `next build` output) can leave a corrupt `.next/dev/prerender-manifest.json`; every page then 500s with `SyntaxError: Unexpected non-whitespace character after JSON at position N`. Stop dev, delete `.next`, and start dev again. The same JSON error should always be diagnosed by validating `.next/**/*.json` first.

## E2E (Playwright)

- `npm run e2e` runs against the last `npm run build` output; rebuild after app changes. The harness stages `.next/static` into `.next/standalone` and starts the standalone server on `127.0.0.1:3100`.
- Authenticated specs need the seeded database. Locally, `scripts/e2e/ensure-db.mjs` starts (or reuses) the disposable `noor-e2e-postgres` Docker container on `127.0.0.1:5433`; `scripts/e2e/prepare-db.mjs` applies migrations and upserts `e2e@noor.test` / `NoorE2E!2026`, clearing that user's rows. CI uses its Postgres service via `DATABASE_URL` and skips the Docker step.
- `prepare-db.mjs` refuses non-local database hosts. Never point `E2E_DATABASE_URL` at a real or staging database — it deletes that user's rows.
- E2E admin credentials default to the wrapper's test-only values when `ADMIN_PASSWORD`/`ADMIN_SECRET` are unset; set them explicitly to override.
- `E2E_SKIP_DB_SETUP=1` skips container/migration/seed work only when you deliberately reuse a prepared database.
- Seeded data exists only in the throwaway E2E database; never create that user or those credentials in a real environment.

## Git

- Default branch: `main` (the local `master` name is historical); CI triggers on `main`, `develop` and `master` — push to `main` for CI/deploy.
- Style: imperative-mood, scoped commit messages, e.g. `feat(quran): add word-by-word highlight`, `fix(auth): rate-limit reset endpoint`.
- Before pushing a large refactor, run the full check suite (rule 4).
- Merging is gated by `.github/workflows/merge-gate.yml`: when a PR's `CI/CD Pipeline` run succeeds it merges the PR if it targets `main`, is not a draft, has no `no-automerge` label, is at the tested head SHA, `main` has not advanced since the run, and the merge state is `CLEAN`. Branch protection/rulesets require GitHub Pro on a private repo on the free plan, so this workflow is the gate. Opt out per PR with the `no-automerge` label or by keeping it a draft.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
