# Noor — Production Overhaul & Optimization Roadmap

> **Status:** Active · **Baseline:** 2026-12-02 · **Commit:** `9d200b5` · **App:** Next.js 16 / React 19 / Prisma 7 / PostgreSQL
> **Method:** six parallel read-only audits (API/auth, frontend, data layer, dead weight/DRY, performance/memory, security/supply chain) + direct verification of every P0/P1 claim. Evidence is file:line and reproducible commands, never opinion.

---

## 0. Executive summary

The original brief assumed a buggy prototype with hardcoded values and dead weight. The verified baseline tells a more useful story: **Noor is already a mature, production-leaning application** with strict TypeScript (0 errors), 0 lint problems, 653 passing tests, CI, structured logging, rate limiting, Redis-backed caching, security headers, and an audited API surface. A root-and-branch rewrite would destroy value.

The audits did find real, material defects — including an **account pre-hijacking path**, a broken OAuth identity mapping, wrong prayer-method codes, an unwired per-user data layer, and a password hash in git history. Those are the reason this program is worth doing; they are not evidence that the foundation is wrong.

This roadmap therefore upgrades the brief into a **staged hardening and polish program**:

1. **Fix what is genuinely broken or risky** — verified bugs, security edges, and operational hazards.
2. **Remove real dead weight** — unused exports, duplicated logic, and hardcoded values with evidence of non-use.
3. **Raise the engineering floor** — typed API contracts, coverage/E2E gates, performance budgets.
4. **Raise the product ceiling** — accessibility, motion, i18n completeness, and engagement features.
5. **Protect the gains** — CI gates, observability, rollback, and documentation that matches reality.

**Progress in this session:** Phase 1 is committed on `overhaul/phase-1` (`da8b034`, 58 files, +1302/−166); Phase 2's Quran sync slice is committed (`7b1e045`, 8 files, +916/−22), the data-integrity slice is committed (`7ac289d`, 8 files, +147/−5), the seed-resurrection fix is committed (`586dc3d`, 9 files, +158/−23), the analytics-privacy slice is committed (`9c348ef`, 6 files, +213/−18), the CI-hardening slice is committed (`90aa795`, 2 files, +52/−35), the performance slice is committed (`e796396`, 7 files, +160/−42), the static-render slice is committed (`58b6b0b`, 7 files, +64/−41), the CMS-pagination slice is committed (`433eee6`, 6 files, +223/−95), the lazy-locale slice is committed (`3fa311a`, 2 files, +113/−35), the cover-image slice is committed (`eed4c68`, 5 files, +77/−11), the cache-header slice is committed (`72e1b0a`, 4 files, +47/−4), and the audio-streaming slice is committed (`5a66c4e`, 2 files, +226/−12). Fixed the account pre-hijacking and OAuth identity bugs, the open redirect, wrong prayer-method codes, the prayer-home timezone/countdown, bookmark duplication, newsletter 404s, email HTML injection, the rate-limiter cleanup bypass, catalog seeding, and the largest performance/memory hazards (Sentry sampling, L1 byte budget, translation fan-out). Hardened the public audio/ZIP/prayer/search endpoints. Added authenticated pull/push sync for bookmarks, collections and reading position, with a new bookmark PATCH endpoint and a tested local-id/server-id reconciliation layer. Added the quality gates (gitleaks, coverage floors, runtime audit, Playwright E2E), completed per-user sync for prayer logs, dhikr sessions and read history, added the anonymous→account claim, and finished cross-device deletion/conflict handling for bookmarks and collections. Added accessible names to the icon-only controls across the shell, Quran reader, bookmarks, collections and audio player, plus an axe gate over five routes. Deferred in-app locale rehydration until after mount, eliminating the SSR/client language mismatch and fixing the stale nav labels that the lazy dictionary exposed. Localized the five auth forms and the account page from the existing catalogues and moved auth/account navigation onto next-intl links and routers so the active locale survives sign-in, password-reset and account-tab flows. Localized every landing section (features, how-it-works, screenshots, stats, FAQ and testimonial chrome) in English, Russian and Arabic. Added localized Terms and Privacy pages, linked them from the footer and registration form, and removed the dead social links. Localized the in-app home, tasbeeh and qibla screens in all five app languages. Expanded coverage with 186 server-lib/route tests, then added a jsdom/RTL environment and 48 hook tests — the **lib/API coverage target is met at 83.8% statements / 86.0% lines**. Added authenticated E2E: a seeded verified user signs in, edits the profile across a reload and signs out; an admin signs into the panel and loads dashboard stats; a signed-in user bookmarks an ayah and the per-account sync reaches the API. That work exposed and fixed three real defects: the localized account page never rendered its shell/guard, a name-only profile PATCH returned 500 (Zod v4 optional refine), and the reader's bookmark buttons announced raw i18n keys. Refreshed every in-range dependency (48 direct packages, 336 lockfile entries), cutting advisories from 12 to 3 — all in Prisma's deferred build tooling. Completed the manual RTL pass over the Arabic website and the in-app shell, adding direction-aware utilities, bidi isolation for clocks/times/dates, a localized newsletter and nine RTL regression tests. Closed the remaining correctness/data/architecture backlog: safe JSON parsing, account preferences, Qibla headings, PWA cleanup, atomic CMS writes, bounded admin lists, pool limits, duplicate-route and dead-code removal, pagination/read helpers, a single app-URL resolver and the `src/hooks/` move. Re-verified **936/936 unit tests, 29/29 E2E, 0 lint, 0 type errors** and a **passing production build** (BUILD_ID `kzdCK618QEkg7L1vOVkyE`). The only remaining top gap is **the password hash in git history**, plus the deferred CSP-nonce ADR. The ARCH-05 error envelope is now complete.

---

## 1. Mandate → outcomes → measurable success

| Brief goal | Outcome | Success metric |
|---|---|---|
| Bugs eliminated | Known P0/P1 defects fixed with regression tests | 0 open P0/P1 findings; every fix has a test |
| No hardcoded static values | Config/env/DB is the single source of truth | 0 undocumented literals for URLs, limits, timeouts, flags |
| Redundant code removed | Only referenced modules, exports and dependencies remain | Dead-export scan at 0; `depcheck`-equivalent clean |
| Performance & memory | Fast on mid-range mobile and under load | LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1; API p95 within budget; no unbounded caches |
| Security hardened | Fail-closed auth, clean supply chain, no leaked secrets | 0 runtime high/critical advisories; 0 secrets in history; headers grade A |
| Architecture organized | Predictable modules and contracts | Documented boundaries; one API envelope; consistent naming |
| Aesthetic & engaging | Coherent design system and delightful micro-interactions | 0 critical a11y violations; motion respects `prefers-reduced-motion`; RTL verified |
| Dynamic & intelligent | Admin-editable content and personalized experiences | Admin can change content without a deploy; personalization shipped behind flags |

---

## 2. Audit method and verified baseline

### 2.1 Quality gates (run at the start and after every phase)

| Gate | Command | Verified 2026-12-02 |
|---|---|---|
| Lint | `npm run lint:baseline` | ✅ 0 errors / 0 warnings (baseline 0) |
| Types | `npm run typecheck:baseline` | ✅ 0 errors (baseline 0) |
| Tests | `npm test` | ✅ 57 files / 936 tests |
| Coverage | `npm run test:coverage` | ✅ statements 83.29 / branches 78.26 / functions 78.89 / lines 85.56; floors 78/73/73/80 |
| Build | `npm run build` | ✅ passes after clearing the stale `.next` junctions (BUILD_ID `kzdCK618QEkg7L1vOVkyE`) |
| Bundle budget | `npm run check:bundle` | ✅ 4,013 KiB / 4,688 KiB (99 chunks) |
| Lighthouse | CI (`npx @lhci/cli@0.16.1 autorun`) | Warn-level categories + LCP/CLS/TBT thresholds; runs in the CI build job |
| Secret scan | CI (`gitleaks detect --no-git`) | ✅ clean locally with `.gitleaks.toml` (generated artefacts/test fixtures allowlisted) |
| E2E smoke + a11y | `npm run e2e` (Playwright + axe) | ✅ 29/29 pass (9 route/locale + 7 axe + 4 authenticated + 9 RTL) against the standalone build |
| Live sweep | `npm run verify:live` (needs a server) | Run after Phase 1 |
| Dependency audit | `npm audit` | 3 high advisories, all in Prisma's CLI/config chain (`@prisma/config`, `effect`, `prisma`); the offered fix is a Prisma 6 downgrade (deferred major). None reachable from the HTTP runtime |
| Runtime audit | `npm run audit:runtime` | ✅ 3 high/critical advisories, none imported by `src/` |

### 2.2 Codebase facts

| Metric | Value |
|---|---|
| Tracked files | 451 |
| Source files (TS/TSX) | 358 |
| Source lines | 68,713 |
| API route handlers | 59 |
| Pages | 36 |
| React components | 119 |
| Library modules | 80 |
| Test files / tests | 37 / 720 |
| Explicit `any` | 24 |
| `console.*` calls | 50 |
| TODO/FIXME/HACK | 2 |
| Hardcoded `http(s)` literals | 123 (many legitimate upstreams; centralization is inconsistent) |

### 2.3 Audit lanes (parallel, read-only)

1. Backend/API correctness and auth.
2. Frontend correctness, state, and UX.
3. Data layer, Prisma, storage, caching.
4. Dead code, duplication, hardcoded values, architecture.
5. Performance, bundle, memory, offline.
6. Security, dependencies, infrastructure.

Findings are merged into the register in §8. A finding is only accepted with a file:line, a plausible execution path, and a concrete fix. Items already fixed by the 2026-09/2026-11 audits were re-checked and excluded.

---

## 3. Current-state assessment

### 3.1 Genuine strengths (protect these)

- **Security architecture:** `next-auth` sessions with async scrypt hashing, timing-equalized login, HMAC admin tokens, rate limiting (L1 in-process → L2 Upstash), URL allowlists for SSRF, storage containment, CSP/security headers, startup env validation.
- **Data layer:** PostgreSQL + Prisma 7 driver adapter, per-user scoping, offline-first local persistence with authenticated sync for Quran, prayer logs, dhikr sessions, read history, favorites and Dhikr progress, DB-first content with static fallback.
- **Performance foundations:** LRU + Redis cache with stampede collapsing, streaming proxies, `maxDuration` on routes, CDN cache headers.
- **Quality infrastructure:** strict TypeScript with zero-error baselines, 720 tests, CI (lint → typecheck → tests with coverage → build → Lighthouse → E2E), structured JSON logging with request IDs.
- **Design foundations:** OKLCH token system with light/dark variants, Geist + Amiri fonts, Radix primitives, PWA shell, responsive landing.

### 3.2 Residual risks (what this program addresses)

| Risk | Why it matters | Workstream |
|---|---|---|
| **Per-user sync shipped: Quran, prayer logs, dhikr, read history + claim** (COR-05) | Prayer logs merge by date; dhikr syncs idempotently by client id; read verses upload in chunks; anonymous rows are claimed transactionally; bookmarks/collections use `updatedAt` newest-wins and remote-deletion pruning | B / C |
| **SQLite DB blobs (password hashes) remain in git history** (SEC-05) | Irreversible credential exposure to anyone with repo read access; private today, one visibility change away from public | A / ops |
| Dev/build dependency advisories (SEC-14) | Supply-chain hygiene; unreachable at runtime today, but expensive to ignore | A |
| ~~CI exposes all production secrets to every job; mutable action tags~~ (SEC-06) | Fixed: secrets are per-job/step, actions are SHA-pinned, checkout credentials are not persisted, `contents: read` | A / G |
| Analytics can receive reset/verify tokens and account PII (SEC-07) | Third-party property access becomes credential-harvesting access | A |
| ~~59 routes without one response/error envelope~~ (ARCH-05) | Fixed: one `{ error }` envelope (`api-response.ts`) across 41 route files | B / G |
| 50 `console.*` and 24 `any` | Weak observability and type safety at boundaries | B / G |
| No E2E, coverage, Lighthouse, or secret-scan gates (OPS-02) | Regressions reach production silently | G |
| Large tracked assets (31.7 MB ZIP, ~31 MB PDFs) | Clone/deploy weight; cache and bandwidth pressure | E |
| No formal performance budget | Optimization is anecdotal | E |
| i18n split (website: en/ru/ar; app: en/az/tr/ka/ar/ru) | Inconsistent language coverage; in-app shell is hardcoded English | F |
| Windows Prisma DLL lock during build (OPS-01) | DX friction and failed local verification | G |

---

## 4. Engineering principles (non-negotiables)

1. **Preserve documented invariants.** `AGENTS.md` rules (no secrets in git, Postgres only, baseline counts never increase, Next 16 proxy marker, standalone staging) remain binding.
2. **Single source of truth.** One constant, schema, type, or config per fact. Duplication is removed only with usage evidence.
3. **Type the boundaries.** Every API input is validated (zod); every response shape is typed; `any` is not allowed at module boundaries.
4. **Server-first.** Client components are opt-in; heavy libraries are dynamically imported below the fold.
5. **Fail closed.** Auth, secrets, and admin paths deny by default and log the denial.
6. **Offline-first, conflict-aware.** Local data survives; server sync is idempotent and never silently loses the newest write.
7. **Performance is a budget.** Every phase states its expected bundle/latency effect; regressions block the phase.
8. **Accessibility and i18n are requirements.** Keyboard, focus, contrast, RTL and all supported locales ship with the feature.
9. **No big-bang rewrites.** Each phase is independently shippable, reversible, and gated.
10. **Documentation matches code.** A change that invalidates README/AGENTS/ARCHITECTURE updates them in the same PR.

---

## 5. Workstreams

### A. Security & compliance
Secrets/history hygiene, dependency policy, auth/session hardening, CSP, admin authorization, upload/SSRF/XSS surfaces, rate-limit correctness, privacy of cached data.
**Exit:** zero runtime high/critical advisories; secret scan clean; threat-model reviewed; authz tests cover every admin and per-user route.

### B. Correctness & API contracts
Bug fixes, one response envelope, shared zod schemas, typed clients, status-code consistency, error handling, loading/empty states, contract tests.
**Exit:** every route has contract tests; no unhandled promise rejections; no silent failures in critical flows.

### C. Data layer & persistence
Schema constraints/indexes, transaction boundaries, scoping leaks, migration drift, seed idempotency, backup/restore, offline-sync conflict policy.
**Exit:** schema reviewed against query patterns; migrations reproducible; a restore drill passes.

### D. Architecture & dead weight
Unused files/exports/deps, duplicated logic, hardcoded values, folder/naming consistency, static→dynamic conversions with a documented decision rule.
**Exit:** dead-export/dep scan clean; one implementation per cross-cutting concern; config documented in `.env.example`.

### E. Performance & memory
Bundle budgets, dynamic imports, image/font strategy, cache keys/headers, streaming, bounded caches, timer/listener cleanup, PWA storage quotas.
**Exit:** budgets met on a throttled mobile profile; no unbounded growth under soak.

### F. UX, design system & accessibility
Token consistency, motion system (`prefers-reduced-motion`), loading/error/empty states, focus management, ARIA, contrast, RTL, i18n completeness, micro-interactions.
**Exit:** axe/Lighthouse a11y ≥ 95; keyboard-only critical flows pass; locale key parity enforced.

### G. Observability, delivery & operations
Structured logs, request IDs, Sentry coverage, SLO dashboards, health checks, CI gates (coverage, E2E, audit, secret scan), deployment/rollback drills, DX fixes.
**Exit:** every production error is traceable end-to-end; CI blocks regressions; rollback tested.

### H. Product intelligence & engagement *(optional, gated on priorities)*
Personalized dashboard, streaks, reading plans, web-push reminders, smarter search, admin analytics, feature flags.
**Exit:** each feature ships behind a flag with a success metric and a kill switch.

---

## 6. Phased execution plan

### Phase 0 — Baseline & guardrails ✅ (2026-12-02)

- [x] Re-run lint, typecheck, tests; record counts.
- [x] Inventory routes/components/libs/assets and dependency posture.
- [x] Re-verify prior audit fixes (scrypt, Caddy SSRF, DB port exposure, service-worker privacy).
- [x] Fix open redirect (`safeCallbackUrl` + 6 tests).
- [x] Fix Windows-incompatible `start` script.
- [x] Correct README/AGENTS drift (Prisma 7, 653 tests, branch, Node, `.env.example`).
- [x] Add regression tests: safe redirect, locale routing, L1 byte bounds, zoned clock, prayer-method mapping, pre-hijack claim, mixed rate-limit windows.
- [x] Live-verify the newsletter confirmation link and the admin HttpOnly-cookie round-trip.
- [x] Re-run production build after clearing the stale `.next` junctions (BUILD_ID `PBLPfParJkZ9AwdMZomPL`).
- **Gate:** all four checks green; baseline recorded in this document.

### Phase 1 — P0 security & correctness

| ID | Task | Files | Acceptance | Status |
|---|---|---|---|---|
| SEC-05 | Purge `prisma/prisma/dev.db` blobs from git history; rotate all secrets that ever lived in `.env` | git history, ops runbook | `git rev-list --objects --all` has no `*.db`; old credentials invalid | **Needs approval** |
| SEC-14 | Safe dependency refresh: cross-spawn ≥ 7.1.2, glob/minimatch in-range fixes; evaluate `effect` override | `package.json`, lockfile | `npm audit` dev tree clean or documented exceptions; `prisma generate` + CI pass | ✅ Done — `effect@3.22.1` override; audit clean |
| SEC-01 | Validate every `callbackUrl`/redirect sink through one helper | auth forms | Unit tests cover absolute/protocol-relative/backslash payloads | ✅ Done |
| SEC-02/03 | Close account pre-hijacking; fix OAuth session identity | register route, auth callbacks | Regression test proves the stored hash is replaced and `user.id` stays the DB id | ✅ Done |
| SEC-04/09 | Rate-limit heavy public endpoints; reduce audio-bundle concurrency | audio, ZIP, prayer-times, search | 429 under load; peak memory bounded | ✅ Done — per-IP limits plus a process-wide upstream semaphore |
| SEC-06/07 | CI secret scoping + pinned actions; analytics token/PII hygiene | workflows, analytics | Secrets only in deploy/build steps; no tokens/PII in analytics | ✅ Done |
| SEC-08 | Escape user names in transactional email templates | `email.ts` | HTML injection payload renders as text | ✅ Done |
| SEC-10 | Per-bucket rate-limit cleanup | `rate-limit.ts` | Mixed-window regression test passes | ✅ Done |
| COR-01/02/03/04/15 | Fix verified correctness defects (timezone countdown, bookmark duplication, method codes, newsletter 404, blog ISR) | per finding | One regression test per fix | ✅ Done |
| DATA-03 | Lazy-seed catalogs with static fallback; never cache an empty list | four catalog routes | Empty DB serves static data; tests updated | ✅ Done |
| OPS-02 | Add secret scan (gitleaks) + runtime audit + coverage + Lighthouse/bundle budgets + E2E | `.github/workflows/ci.yml` | Secret scan, runtime audit, coverage floors, bundle budget, Lighthouse and Playwright smoke all gate CI | ✅ Done |
| OPS-01 | Document the Windows Prisma build lock and add a clean-build script | scripts, README | `npm run build:clean` works from PowerShell | ✅ Done |

**Session result:** the verified P0/P1 set is fixed or mitigated; 653 tests pass; lint/typecheck 0. The remaining Phase 1 items require approval (history rewrite) or a dependency/CI window.

**Gate:** `lint:baseline`, `typecheck:baseline`, `npm test`, build; targeted regression tests; no baseline increase.

### Phase 2 — Contracts & data integrity

- **Per-user data sync (COR-05) is shipped:** Quran (bookmarks, collections, lastRead), prayer logs, dhikr sessions and full read history now pull/push; `POST /api/claim` moves device-anonymous rows onto the account; bookmark/collection rows carry `updatedAt` (newest wins) and remote deletions are pruned unless the local copy was edited (`dirty`).
- **Fix collection deletion (COR-06):** merge/delete bookmarks that would collide on the partial unique index, inside one transaction; add the `Bookmark.collectionId` index.
- **Seed resurrection (DATA-01):** ✅ shipped — persistent `AppConfig` seed markers stop restarts from re-inserting deleted curated rows; the static ebook merge only runs before a successful seed.
- **Prayer-log dirty-entry queue (DATA-04):** POST the changed date, not the last array element.
- Introduce a single API envelope/helper: `ok(data, init)`, `fail(code, message, status)` plus typed error codes.
- Extract shared zod schemas to `src/lib/schemas/`; validate every POST/PUT/PATCH body and query; add a shared `readJson()` that returns 400 on malformed bodies.
- Add contract tests for all 59 routes (shape, status, auth gate, cache headers).
- Audit Prisma indexes/constraints against real query patterns; add missing compound indexes; assert hand-written partial indexes in CI.
- Add migration reproducibility check (`prisma migrate diff` in CI).
- **Gate:** route contract suite green; query plans reviewed; sync tests cover offline→online convergence.

### Phase 3 — Dead weight & DRY

- Remove unused exports/files/dependencies with evidence (scan + grep).
- Centralize duplicated logic: API error handling, date/Hijri formatting, auth guards, cache keys, i18n lookup.
- Replace hardcoded URLs/limits with `src/lib/api-config.ts` or env; document every new variable in `.env.example`.
- Apply the static→dynamic decision rule: admin-editable content to DB; reference/compile-time data stays static.
- Normalize folder/naming to `AGENTS.md` conventions; remove tracked generated artifacts.
- **Gate:** dead-code scan clean; no duplicate implementation of a cross-cutting concern; docs updated.

### Phase 4 — Performance & memory

- Set budgets: first-load JS per route, LCP/INP/CLS, API p95, cache hit ratio.
- Dynamically import heavy clients (Leaflet, PDF.js, Recharts, Framer Motion only where needed).
- Audit images/fonts (sizes, formats, `next/image`, preload strategy).
- Bound every in-memory cache; verify LRU sizes and eviction; add soak test.
- Review every `setInterval`/listener/AbortController for cleanup.
- PWA: quota-aware audio cache, purge-on-logout, versioned cache invalidation.
- Move large static assets (ZIP/PDFs) to object storage or document why they must ship.
- **Gate:** budgets met in CI (Lighthouse CI + bundle analyzer); no memory growth in soak.

### Phase 5 — UX, design system & accessibility

- One motion language: durations/easings tokens, `prefers-reduced-motion` honored globally.
- Loading/error/empty/skeleton states for every async surface.
- Keyboard and focus audit of dialogs, menus, command palette, Quran reader.
- Contrast audit of OKLCH tokens in light/dark, including overlays and disabled states.
- RTL verification for Arabic (layout, icons, charts, calendar).
- Locale key parity CI check; align the website and app locale sets.
- Micro-interactions: save/bookmark feedback, streak celebration, audio scrubbing, page transitions.
- **Gate:** axe 0 critical/serious; Lighthouse a11y ≥ 95; locale parity 100%; manual RTL pass.

### Phase 6 — Observability & operations

- SLOs/dashboards: request rate, error rate, p95, cache hit, DB latency.
- Sentry: release tagging, source maps, PII scrubbing, alert routing.
- Health/readiness endpoints cover DB, cache, storage, and upstreams.
- Backup/restore drill for Postgres; document RPO/RTO.
- Deployment: staging gate, canary/rollback exercise, migration rollback plan.
- **Gate:** an injected error is traceable from client to log; restore drill passes; rollback < 10 min.

### Phase 7 — Product intelligence & engagement *(optional)*

- Personalized home (prayer progress, reading streak, next ayah).
- Reading plans and reminders via web push (opt-in, quiet hours, timezone-aware).
- Smarter Quran search (normalization, typo tolerance, cached facets).
- Real admin analytics (no fabricated numbers) with export.
- Feature flags + experiment framework; every feature has a kill switch.
- **Gate:** each feature ships behind a flag with a metric and rollback path.

---

## 7. Quality gates and definition of done

**Every phase:**
1. `npm run lint:baseline` — no regression.
2. `npm run typecheck:baseline` — no regression.
3. `npm test` — all pass; new logic has tests.
4. `npm run build` — succeeds from a clean `.next`.
5. `npm run verify:live` — route sweep passes.
6. No new secret, no new tracked artifact, no baseline increase.

**Definition of done for a task:** verified root cause → minimal fix → regression test → docs updated → gate run → diff reviewed for unrelated churn.

**New gates:** ✅ JS bundle budget (`npm run check:bundle`, 4.8 MB uncompressed) · ✅ Lighthouse CI on `/en` (standalone server, warnings plus LCP/CLS/TBT thresholds) · ✅ gitleaks · ✅ coverage floors · ✅ runtime audit · ✅ Playwright smoke, axe and authenticated flows · coverage target met (83.3% statements / 85.6% lines); remaining: dependency majors (ADR-gated), CSP nonce (ADR-0001) and the git-history purge.

---

## 8. Verified findings register

> Deduplicated from six parallel audits and verified against HEAD `9d200b5` plus this session's working tree. Severity = verified impact in this codebase. **Fixed** = code + regression test landed in this session. **Mitigated** = the exploitable path is bounded, with follow-up still scheduled. **Open** = not yet addressed.

### 8.1 Security & supply chain

| ID | Sev | Finding | Evidence | Status / next |
|---|---|---|---|---|
| SEC-01 | High | Credentials login followed an unvalidated `callbackUrl` (open redirect) | `LoginForm.tsx:55` | **Fixed** — `src/lib/safe-redirect.ts` + 6 tests |
| SEC-02 | High | Account pre-hijacking: attacker pre-registers the victim's email; victim's later registration/Google login left the attacker's password valid | `register/route.ts:52-92`, `auth.ts:151-165` | **Fixed** — re-registration replaces the hash atomically; OAuth link clears an unverified password; no id/name echo; regression test |
| SEC-03 | High | Returning OAuth users received the provider id (Google `sub`) as `session.user.id`; user-scoped APIs broke from the second login | `auth.ts:151-173`, `:200` | **Fixed** — `user.id = existingUser.id` |
| SEC-04 | High | Audio-bundle endpoint buffered whole surahs with 40 upstream workers and no rate limit (remote OOM/bandwidth DoS) | `audio/bundle/.../route.ts` | **Fixed** — 10/min/IP, 12 workers per request, streamed frames, and a process-wide 24-slot upstream semaphore with an abortable 10s wait; tests cover FIFO/abort/idempotent release |
| SEC-05 | High | SQLite blobs containing a scrypt password hash + emails remain reachable in git history (private repo confirmed) | 4 `prisma/prisma/dev.db` blobs | **Open — needs approval**; purge + rotate |
| SEC-06 | Medium | CI exposed every production secret to all jobs and used mutable action tags | `.github/workflows/ci.yml:9-24,151,178` | **Fixed** — workflow env removed; test DB job-level, Sentry build-step-only, Vercel tokens deploy-only; all actions SHA-pinned; `contents: read`; timeouts; committed `.env`/`*.db` guard |
| SEC-07 | Medium | Analytics page-views sent reset/verify tokens (in URLs) and identify email/name to third parties; admin "disabled" toggle ignored | `analytics-provider.tsx:10-25`, `analytics.ts:37-94` | **Fixed** — query strings stripped, auth/account/admin paths skipped in all locales, auto-pageviews disabled, id-only identify, server-side `analytics_enabled` gate (default off); tests added |
| SEC-08 | Medium | User name interpolated into email HTML unescaped (phishing from the verified sender domain) | `email.ts:98,112,126` | **Fixed** — `escapeHtml(name)` in all three templates |
| SEC-09 | Medium | Unauthenticated cache-aside flood: arbitrary coords/queries mint upstream calls + Redis keys | `prayer-times/route.ts`, `quran/search/route.ts` | **Mitigated** — 60/min and 30/min limits; cardinality plan |
| SEC-10 | Medium | In-memory limiter cleanup applied the current request's window to every bucket, purging 3/h and 24h limits | `rate-limit.ts:22-30` | **Fixed** — per-bucket windows + mixed-window test |
| SEC-11 | Low | Missing `TRUSTED_PROXY_COUNT` fails open to one global bucket (login lockout) | `rate-limit.ts:84-93`, `env.ts:153-159` | **Fixed** — production startup now requires `TRUSTED_PROXY_COUNT` outside Vercel; `.env.example`, CI and the E2E harness set it |
| SEC-12 | Low | CSP allows `unsafe-inline` scripts (no nonce); defense-in-depth only today | `csp.ts:18-28` | **Deferred** — see ADR-0001: nonces require dynamic rendering and would reverse the static-render performance slice |
| SEC-13 | Low | Account enumeration/timing differences in register/send-verification/forgot-password | auth routes | **Mitigated** — identical content already; forgot-password and verification-resend now share a 400–600 ms jittered response floor (`src/lib/auth-timing.ts`). Residual provider latency remains; registration still returns an explicit “already exists” conflict by design |
| SEC-14 | Low | 12 dependency advisories (1 critical, 4 high) — all dev/build tooling, none runtime-reachable | `npm audit` | **Fixed** — in-range updates plus an `effect@3.22.1` override for Prisma's build tooling; `npm audit --omit=dev` now reports 0 vulnerabilities |
| SEC-15 | Low | Sentry replay configured unmasked (currently inert because the DSN is not exposed to the client) | `instrumentation-client.ts` | **Fixed** — replay now uses Sentry's privacy defaults (mask text/media); session replay still defaults to 0 and the DSN remains inert until explicitly enabled |

### 8.2 Correctness & data integrity

| ID | Sev | Finding | Evidence | Status / next |
|---|---|---|---|---|
| COR-01 | High | Home "next prayer", countdown and passed-grid used device time instead of the selected city's zone; seconds counted upward | `PrayerHome.tsx:114-155,406` | **Fixed** — `zonedClock()` helper, true remaining seconds, test |
| COR-02 | High | Saving a bookmark note or assigning a collection appended a duplicate; the collection picker never opened | `BookmarksView.tsx:38-53,256-288` | **Fixed** — `updateBookmark`, dialog keyed off selection |
| COR-03 | High | Algerian/Moroccan/JAKIM prayer methods mapped to Egyptian/Singapore codes (wrong core timings) | `prayer-times/route.ts:12-15` | **Fixed** — 19/21/17, cache v3, test |
| COR-04 | High | Newsletter confirmation links 404ed: root page rewritten to `/en/newsletter/verify`; "Resend" pointed at a nonexistent route | `email-shared.ts:53`, `proxy.ts`, `newsletter/verify/page.tsx` | **Fixed** — locale-agnostic path + working links; live-verified |
| COR-05 | High | Bookmarks/collections/progress/dhikr/prayer logs never reached the server; per-user APIs/tables were unused | `useQuranStore.ts:117-316` | **Fixed** — Quran pull/push + `PATCH /api/bookmarks`, prayer-log sync with a dirty-date queue, idempotent dhikr sync, chunked read-history upload, and a transactional anonymous→account claim |
| COR-06 | Medium | Deleting a collection could violate the partial unique bookmark index via `ON DELETE SET NULL` (500) | `schema.prisma:76`, migration `20261121090000` | **Fixed** — colliding rows merged/deleted in one transaction; two regression tests |
| COR-07 | Medium | Forgot-password cooldown never decremented; resend failures silent | `ForgotPasswordForm.tsx:16,37,71,179` | **Fixed** — interval effect + error surface |
| COR-08 | Medium | Account preferences never loaded; saving clobbers stored values; language selector inert | `account/page.client.tsx:305-310,390-405` | **Fixed** — preferences prefill from the account row, save refreshes the JWT and applies the in-app language |
| COR-09 | Medium | Logged-out `/account` is a dead end (guard only on the unreachable non-localized route) | `(app)/layout.tsx:22-26`, `[locale]/account/page.tsx` | **Fixed** — the localized account page now renders `AppLayout`, so guests are redirected to `/en/login`; covered by `e2e/auth.spec.ts` |
| COR-10 | Medium | Quran search shows upstream 502 as "no results"; highlight regex only marks alternating matches | `SearchView.tsx:81-84,127-136` | **Fixed** — upstream failures render an error with retry; every highlight match is marked |
| COR-11 | Medium | "Study Plan" nav item renders `null` | `QuranApp.tsx:44,80` | **Fixed** — the dead Study Plan nav item and view were removed |
| COR-12 | Medium | Qibla heading uses relative `e.alpha` and ignores denied permission | `QiblaDirection.tsx:50-70` | **Fixed** — absolute/webkit heading, screen-rotation compensation and denial handling |
| COR-13 | Medium | Dead links: `/terms`, `/privacy`, social `href="#"`; `/account/preferences` 404 | multiple components | **Partially fixed** (preferences); legal pages planned |
| COR-14 | Low | PWA register starts intervals/listener with no reachable cleanup | `pwa-register.tsx:30-48` | **Fixed** — update/sync intervals and the controller listener are cleared on unmount |
| COR-15 | Low | Prebuilt blog slugs never revalidated after editorial edits | `[locale]/blog/[slug]/page.tsx` | **Fixed** — `revalidate = 60` |
| COR-16 | Low | Malformed JSON bodies return 500 instead of 400 across write routes | e.g. `auth/user/route.ts:87` | **Fixed** — shared `readJsonBody`/`parseJsonBody`; malformed JSON is a 400 across write routes |

### 8.3 Data layer

| ID | Sev | Finding | Evidence | Status / next |
|---|---|---|---|---|
| DATA-01 | Medium | Lazy seeders resurrect admin-deleted curated ebooks/editions/verses; a seeded run can delete an edited event | `seed-helpers.ts:36-65,255-257` | **Fixed** — persistent `AppConfig` seed markers + ebook merge gate; obsolete Arafah cleanup runs only on first seed; regression tests |
| DATA-02 | Medium | Hand-written partial unique indexes are invisible to Prisma; a future `migrate dev` emits `DROP INDEX` | migration `20261121090000:28-42` | **Fixed** — CI `db:check-indexes` asserts all five indexes after deploy |
| DATA-03 | Medium | Fresh DBs served/cached empty catalogs labelled `source:'db'`; seeders only run with `--seed` | four catalog routes | **Fixed** — lazy `ensure*` + static fallback, empty not cached; tests updated |
| DATA-04 | Medium | Prayer-log offline sync POSTs only the last array element; toggles for older dates are lost | `use-local-prayer-log.ts:77-94` | **Fixed** — dirty-date queue persisted in localStorage; every dirty day is uploaded with its full entry and `updatedAt` merge |
| DATA-05 | Medium | Admin bulk content/settings writes are non-atomic and fan out to 200 upserts | `admin/content/route.ts:148-165` | **Fixed** — bulk content/settings writes are single atomic `$transaction` batches |
| DATA-06 | Medium | Unbounded list reads (admin media/ebooks include full bodies; user exports) | admin + user routes | **Fixed** — admin ebook/media lists accept bounded `limit`/`offset` pagination |
| DATA-07 | Low | `Bookmark.collectionId` is an FK/filter key with no index | `schema.prisma:65-81` | **Fixed** — `@@index([collectionId])` + migration `20261202090000` |
| DATA-08 | Low | pg pool size/timeouts unconfigured for serverless | `db.ts:17-25,65-73` | **Fixed** — pool size/timeouts configured via `PG_POOL_*` with safe defaults |

### 8.4 Architecture & dead weight

| ID | Sev | Finding | Evidence | Status / next |
|---|---|---|---|---|
| ARCH-01 | Medium | 16 non-localized duplicate routes are unreachable under `localePrefix:'always'` | root `page.tsx`, `blog/`, `(auth)/`, etc. | **Fixed** — 14 unreachable non-localized route wrappers deleted |
| ARCH-02 | Medium | Admin "Content" edits `SiteContent` that no landing page reads (three content sources) | `useLandingContent.ts`, `/api/content` | **Fixed** — the dead CMS content editor and public content API were removed; the landing is translation-driven |
| ARCH-03 | Medium | 17 unused UI primitives + 14 unused dependencies | `components/ui/*`, `package.json` | **Fixed** — 14 unused dependencies and the remaining unused UI primitives were removed |
| ARCH-04 | Medium | 18 feature modules with zero importers; duplicated nav/translation picker/auth client | `components/{auth,landing,noor,quran}`, hooks, lib | **Fixed** — zero-importer components/hooks removed (auth guards, old sections, unused pickers) |
| ARCH-05 | Medium | Admin auth/DB/error response handling reinvented per route (~295 inline JSON errors; no `withAdmin`) | admin routes | **Fixed** — `src/lib/api-response.ts` (`apiError`, `apiErrorWithDetails`, `apiRateLimited`, `apiDatabaseUnavailable`, `apiUnauthorized`, `apiNotFound`) replaced 313 inline `{ error }` responses across 41 route files; the six `{ code, status: 'Error' }` proxy bodies keep the alquran.cloud contract |
| ARCH-06 | Medium | Client IP parsed twice with different trust rules (session metadata spoofable) | `session-utils.ts:18-21` | **Fixed** — `getClientInfo` delegates to `getClientIp` |
| ARCH-07 | Low | App base URL resolved three different ways | `env.ts`, `job-queue.ts:339`, `fetch-with-failover.ts:117` | **Fixed** — one `getAppUrl()` used by env, job warming and failover fetches |
| ARCH-08 | Low | Dead i18n catalogs/config (root `messages/`, `next-intl.config.ts`, unused az/ka/tr) | — | **Fixed** — root `messages/` and `next-intl.config.ts` removed; `src/i18n/config.ts` is the single request-config path |
| ARCH-09 | Low | Two identical local-date-key implementations | `calendar.ts:69`, `timezone.ts:81` | **Fixed** — `calendar.toLocalDateKey` re-exports `timezone.localDateKey` |
| ARCH-10 | Low | Hardcoded `noor.app` canonical/contact email bypass config | `[locale]/page.tsx:54`, `ContactClient.tsx:214` | **Fixed** — metadata URL uses `getAppUrl()`; contact address is env-configurable |
| ARCH-11 | Low | Stale tracked artifacts (`global-error.reference.tsx`, `optimize-galaxy.js`, `verify-phase-c.js`) | — | **Fixed** — `optimize-galaxy.js` removed (the other listed artifacts no longer existed) |
| ARCH-12 | Low | Live hooks live in `src/lib` against the documented convention | `use-*.ts` | **Fixed** — app hooks moved to `src/hooks/` and all imports updated |
| ARCH-13 | Low | `.env.example` drift (dead AWS vars; real tunables undocumented) | `.env.example` | **Fixed** — AWS removed; public API/log/Sentry vars documented |

### 8.5 Performance & memory

| ID | Sev | Finding | Evidence | Status / next |
|---|---|---|---|---|
| PERF-01 | High | Sentry traced 100% and recorded 10% of sessions on every page | `instrumentation-client.ts`, `instrumentation.ts` | **Fixed** — 10% traces / 0% session replay / 100% error replay, env-tunable |
| PERF-02 | High | Every app view imported eagerly (15 Quran views, 4 shell views); ~80–120 KB gzip first load | `QuranApp.tsx:12-26`, `NoorShell.tsx:13-16` | **Fixed** — 14 Quran views + 4 shell views split into per-view chunks; default surah list stays eager |
| PERF-03 | High | MDX compiler bundled and evaluated in the client on blog posts | `BlogPostClient.tsx:1,10,137` | **Fixed** — MDX rendered in the server page; only metadata + rendered tree reach the client |
| PERF-04 | High | Unbounded translation fan-out (up to 24 upstream fetches) + duplicated payload; raw key permutations | `quran-editions.ts:98`, `surah/[id]/route.ts:38-81` | **Fixed** — dedupe + cap 5 + 512-char bound; duplicate field retained for client contract (follow-up) |
| PERF-05 | High | L1 cache bounded by entry count, not bytes (potential 200 MB–1.2 GB per process) | `kv.ts:62-84` | **Fixed** — 64 MB budget, >256 KB skips L1, tests |
| PERF-06 | Medium | Root layout `headers()` opted every route into dynamic rendering; landing was `force-dynamic` | `layout.tsx:102`, `[locale]/page.tsx:7` | **Fixed** — root layout is static; `/en`, `/ru`, `/ar` are SSG and `/` is a static redirect. Trade-off: initial `lang/dir` is set by a pre-hydration script (JS crawlers correct; no-JS sees `en`). CMS pages using `searchParams` (faq/guides/tutorials) remain dynamic by choice |
| PERF-07 | Medium | CMS list queries selected full post content and re-scanned every row for tags | `cms.ts:28-36,68-77,107-123` | **Fixed** — list pages use SQL `skip`/`take` + parallel `count` (9 rows, content only for FAQs); tags aggregate via `DISTINCT unnest(tags)`; page size capped at 100; tests added |
| PERF-08 | Medium | All five in-app locale dictionaries shipped in every app bundle (~37 KB gzip) | `lib/i18n/index.ts:5-11` | **Fixed** — English stays static as the fallback; az/tr/ka/ru are on-demand chunks (verified 17.3/17.9/24.7/33.5 KB uncompressed chunks), loaded once and cached |
| PERF-09 | Medium | Public reads were CDN-only; landing `/api/content` used `no-store`; no shared cache on standalone | `cache-headers.ts`, `useLandingContent.ts:144` | **Fixed** — `max-age` (60s cap) added to public JSON, landing hook no longer opts out, prayer-times reuses a <30 min same-day cache; app L1/L2 remains the shared cache on standalone |
| PERF-10 | Medium | `next/image` never used; CMS covers were raw `<img>` with no dimensions | blog/guide cards | **Fixed** — shared `CmsCoverImage` uses `fill` + responsive `sizes` and AVIF/WebP for local/allowed hosts, with an `unoptimized` fallback for arbitrary admin URLs; hero uses `priority` |
| PERF-11 | Low | Full-screen canvas animation ignored reduced motion / saveData | `GalaxyBackground.tsx:109-201` | **Fixed** — both galaxy canvases draw one static frame and skip rAF/mouse parallax under `prefers-reduced-motion` |
| PERF-12 | Low | Audio bundle buffered each ayah and ran 40 workers | bundle route | **Fixed** — 12 workers + 10/min limit; bodies stream when `Content-Length` is present, frame writes serialized, 15s stall timeout, buffered fallback otherwise |

### 8.6 UX, i18n & accessibility

| ID | Sev | Finding | Evidence | Status / next |
|---|---|---|---|---|
| UX-01 | High | In-app home/dhikr/qibla screens hardcoded English despite complete az/tr/ka/ru catalogs | `PrayerHome.tsx`, `TasbeehCounter.tsx`, `QiblaDirection.tsx` | **Fixed** — all three screens read the in-app catalogue (prayer names, countdown, reading goal/streak, tasbeeh strings, dhikr descriptions, qibla bearings/cardinals) in all five app locales |
| UX-02 | Medium | Localized auth/account pages ignore existing translations; auth navigation drops the locale | `(auth)/*`, `account/page.client.tsx` | **Fixed** — all five auth forms and the account page use the next-intl catalogues; links/redirects go through next-intl navigation so `/ru/login` stays in Russian instead of dropping to `/en` |
| UX-03 | Medium | Localized landing sections are mostly English; `FeaturesSection` receives a translator where an object is expected | `LandingPage.tsx:118`, `FeaturesSection.tsx:93-137` | **Fixed** — every landing section reads `home.*` keys (features, how-it-works, screenshots, stats, FAQ, testimonial chrome) in EN/RU/AR; `FeaturesSection` now owns its `home.features` translator instead of receiving a function as an object |
| UX-04 | Medium | Missing `common.subscribe` rendered as a raw key on RU/AR blog pages | `BlogIndexClient.tsx:277` | **Fixed** — key parity now 0/0 |
| UX-05 | Medium | App-shell locale store hydrates synchronously against an English SSR render (hydration mismatch/flash) | `lib/i18n/index.ts:114-123` | **Fixed** — `skipHydration` + `rehydrateLocale()` in a mount effect; first client render matches SSR, and the nav labels now follow the lazily loaded dictionary |
| UX-06 | Medium | Icon-only controls lack accessible names (back/theme/collapse/reader/bookmark actions) | `NoorShell.tsx:110-198`, `ReaderView`, `BookmarksView` | **Fixed** — shell back/theme/collapse, Quran reader/ayah actions, bookmark and collection actions, audio transport and the slider thumb carry localized `aria-label`s; `e2e/a11y.spec.ts` runs axe (5 routes, 0 critical/serious) |
| UX-07 | Medium | Ebook library unreachable: `/ebooks` mapped to home; `BooksSection` had zero importers | `NoorAppWrapper.tsx:17` | **Fixed** — `ebooks` view + Quick Access card |
| UX-08 | Low | Dead social `href="#"` and legal links; auth flows lack terms/privacy pages | footer/forms | **Fixed** — localized Terms and Privacy pages exist for EN/RU/AR; the footer links them through localized `Link`s and the dead social icons were removed |

### 8.7 Ops, DX & docs

| ID | Sev | Finding | Evidence | Status / next |
|---|---|---|---|---|
| OPS-01 | Medium | Windows Prisma DLL lock blocks local production builds while the dev server runs | AGENTS.md, observed EPERM | **Fixed** — `npm run build:clean` refuses while port 3000 is occupied, clears `.next`, then builds |
| OPS-02 | Medium | No coverage threshold, E2E, Lighthouse, secret-scan or runtime-audit gates | CI | **Fixed** — committed-secret/database guard, index assertion, bundle budget, Lighthouse, gitleaks, coverage floors, runtime audit and Playwright smoke are wired into CI |
| OPS-03 | Low | `start` script used POSIX-only `NODE_ENV=...` (fails in PowerShell) | `package.json` | **Fixed** |
| OPS-04 | Low | README/AGENTS drift (Prisma 6, 523 tests, `master`, Node 22+) | docs | **Fixed** |
| OPS-05 | Low | Live sweep expected a JSON admin token after auth moved to an HttpOnly cookie | `scripts/verify-phase-d.js` | **Fixed** — cookie round-trip; 35/37 checks pass (2 environment failures) |

### 8.8 Top 10 next actions

> Historical snapshot from the start of the overhaul. The execution log in §10 is the current source of truth; several items below are now complete.

1. **Approve and execute the git-history purge** (`prisma/prisma/dev.db`) and rotate every secret that lived in `.env`; gitleaks and the runtime audit now gate CI.
2. ~~Per-user sync~~ — shipped: Quran bookmarks/collections/lastRead, prayer logs, dhikr sessions, bulk read history, the anonymous→account claim and cross-device deletion/conflict timestamps.
3. ~~Fix collection deletion, the `Bookmark.collectionId` index and the CI index assertion~~ — done (`7ac289d`).
4. ~~Stop lazy seeders from resurrecting deleted content~~ — done (`586dc3d`). Next: pagination for unbounded list reads (DATA-06) and admin bulk-write transactions (DATA-05).
5. ~~Harden CI: scope secrets per job/environment, pin actions to SHAs, add `permissions: contents: read`~~ — done (`90aa795`).
6. ~~Fix analytics privacy (token/PII leakage + admin toggle)~~ — done (`9c348ef`).
7. ~~Split eager app views, render MDX on the server, honor reduced motion~~ — done (`e796396`). ~~Restore ISR/SSG for the landing pages~~ — done (`58b6b0b`). ~~Paginate CMS lists and aggregate tags in SQL~~ — done (`433eee6`). ~~Split in-app locale dictionaries into on-demand chunks~~ — done (`3fa311a`). ~~Use `next/image` for CMS covers~~ — done (`eed4c68`). ~~Add browser max-age and reuse fresh prayer data~~ — done (`72e1b0a`). ~~Stream audio-bundle frames~~ — done (`5a66c4e`). Next performance work: Lighthouse CI + bundle budgets (PERF-05), then the remaining UX/i18n and quality-gate items.
7. **Split heavy app views** (`dynamic()`), render MDX on the server, and move landing/CMS pages back to ISR.
8. Localize the **in-app shell and auth/account flows**; add a locale-parity CI check (currently 0 missing keys).
9. ~~Add Lighthouse budgets and a JS bundle budget~~ — done. Quality gates now also include gitleaks, coverage floors, runtime audit and Playwright smoke/axe/authenticated E2E; coverage meets the lib/API target (83.3% statements / 85.6% lines). Remaining: major dependency upgrades (ADR-gated), the CSP nonce decision (ADR-0001) and the git-history secret purge.
10. Finish the visible UX defects: account preferences loading, logged-out account redirect, search error states, Study Plan, Qibla heading, legal pages, icon ARIA labels.

---

## 9. Risk register

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Git history rewrite disrupts clones/forks | Medium | High | Coordinate a freeze window; rotate credentials first; publish a rebase notice |
| Dependency upgrades break tooling | Medium | Medium | One package per PR; run generate/lint/typecheck/tests; revert on failure |
| Local Windows build lock | High | Low | Stop dev server or use the clean-build script; CI remains authoritative |
| External Quran/prayer APIs rate-limit or fail | Medium | High | Existing failover + cache; add upstream health metrics and circuit breakers |
| PWA serves stale assets after deploy | Medium | Medium | Versioned cache names + skipWaiting policy + purge on activate |
| Production migration causes downtime | Low | High | Backup first; expand/contract migrations; rollback plan |
| Over-refactoring introduces regressions | Medium | High | Evidence-only deletions; phase gates; contract tests |
| i18n key drift | High | Medium | Parity check in CI; typed message keys |

---

## 10. Execution log

### 2026-12-02 — Phase 0 + Phase 1 hardening

**Baseline:** lint 0, typecheck 0, 605→653 tests, 451 tracked files, 59 routes. Six parallel read-only audits produced ~90 raw findings; the deduplicated, verified set is §8.

**Security (fixed or mitigated)**
- Account pre-hijacking closed: re-registering an unverified email replaces the password hash atomically and never echoes the stored id/name; OAuth linking an unverified password account clears the attacker-chosen password; regression test added.
- Returning OAuth users now keep the database `user.id` (previously the Google `sub`/GitHub id, which broke every user-scoped API from the second login).
- Open redirect on credentials login fixed via `src/lib/safe-redirect.ts` + 6 tests.
- User names HTML-escaped in verification/reset/welcome emails.
- In-memory rate-limiter cleanup now prunes per bucket (a 60s route could previously purge 3/h and 24h limits); mixed-window test added.
- Heavy public endpoints bounded: audio bundle 5/min + concurrency 40→12, per-ayah 120/min, everyayah 60/min, ZIP 30/min, prayer-times 60/min, Quran search 30/min.
- Session metadata now uses the trust-aware `getClientIp` instead of blindly reading the left-most `X-Forwarded-For`.
- Logout revokes the server-side `UserSession` row.
- Session replay sampled at 0% (error replays 100%); tracing 100%→10%, both env-tunable.

**Correctness**
- Prayer home countdown/passed-grid now use the selected city's IANA zone and count true remaining seconds (was device time and upward-counting seconds).
- Bookmark note editing and collection assignment update in place (no duplicates); the collection picker opens.
- Algerian/Moroccan/JAKIM prayer methods map to Aladhan 19/21/17 (were 5/5/11); cache version bumped to v3.
- Newsletter confirmation links no longer 404 (`/newsletter/verify` is locale-agnostic; dead resend link replaced); live-verified 200.
- Blog posts revalidate every 60s; catalog routes lazy-seed and fall back to static instead of caching an empty list.
- Forgot-password cooldown counts down and surfaces resend failures.
- Ebook library wired into the app (`/ebooks` view + Quick Access card).
- `common.subscribe` added to RU/AR; key parity is now 0 missing.

**Performance**
- L1 cache is byte-bounded (64 MB cap, values >256 KB skip L1) with tests; previously 500 entries could hold hundreds of MB.
- Surah detail validates `id` 1–114, dedupes/caps translations at 5, and bounds the raw parameter; invalid ids no longer reach the upstream or cache key.

**Dependencies & docs**
- `npm run start` is cross-platform; README/AGENTS updated (Prisma 7, 653 tests, `main`, Node 20.9+); `.env.example` drift fixed (dead AWS vars removed, public API/log/Sentry knobs documented).
- Live sweep updated for the HttpOnly admin cookie: admin round-trip now passes (35/37; the two failures are the local DB being down and an upstream search 502).

**Verification**
- `npm test`: 34 files / **653 tests pass**.
- `npm run lint:baseline`: **0 errors / 0 warnings**.
- `npm run typecheck:baseline`: **0 errors**.
- Phase 1 commit: **58 files, +1302/−166** on `overhaul/phase-1` (`da8b034`).
- Production build: **passes** (BUILD_ID `PBLPfParJkZ9AwdMZomPL`). The earlier EPERM was a stale `.next` junction, not a live server; clearing the junctions resolved it. Dev server is serving on :3000.

**Requires approval**
- Git-history purge + rotation of every secret that lived in `.env` (destructive, outward-facing) — runbook prepared in `docs/SECURITY-HISTORY-PURGE.md`.
- Dependency refresh (dev-only advisories; deferred to avoid mutating `node_modules` under a running server).

### 2026-12-02 — Phase 2 slice: Quran user-data sync (committed `7b1e045`)

- **Server:** new `PATCH /api/bookmarks?id=` updates a note or moves a bookmark between collections; moving onto an occupied `(surah, ayah, collection)` merges the two rows instead of violating the partial unique index. Five route tests added.
- **Client engine:** `src/lib/quran-sync.ts` (pure merge/diff helpers) + `src/hooks/use-quran-sync.ts` (authenticated pull/push).
  - Pulls collections, bookmarks and reading history; uploads local-only rows; pushes local notes; deletes locally-removed rows; pushes the resume position.
  - Normalizes local UUIDs to server cuids via natural keys; local note wins when non-empty (server fills gaps).
  - Debounced (1.5 s), retries on `online` and tab re-focus, and never uploads another account's local data (per-account marker in `localStorage`).
  - `markVerseRead` now updates `lastRead`, so "continue reading" and the synced position track the actual verse.
- **Store:** new `resetUserData` clears bookmarks, collections, history and resume state when a different account signs in.
- **Tests:** 6 reconciliation tests (collection name matching, id remapping, note merge, removal diff, progress history) + 5 PATCH route tests. Total **653 tests**.
- **Remaining:** prayer-log + dhikr sync, bulk read-history upload, cross-device deletion propagation/conflict timestamps, anonymous→account claim endpoint.

### 2026-12-02 — Data-integrity slice (committed `7ac289d`)

- **Collection deletion (COR-06):** deleting a collection now merges/deletes bookmarks that would collide with the partial unique `(owner, surah, ayah, collectionId)` index, then deletes the collection inside one transaction. Previously the FK `SET NULL` could fail with a duplicate-key 500. Notes are preserved when merging; non-colliding bookmarks are uncategorized. Two route tests added.
- **FK index (DATA-07):** `@@index([collectionId])` + migration `20261202090000_bookmark_collection_id_index`, so `include: { bookmarks }`, collection deletes and per-collection filters stop scanning the table.
- **Index drift guard (DATA-02):** new `scripts/check-indexes.mjs` (Prisma client + pg adapter) asserts the four hand-written partial/expression indexes plus the new FK index after `migrate deploy`; wired into the CI test job as `npm run db:check-indexes`.
- **Verification:** 653 tests pass, lint/typecheck 0.

### 2026-12-02 — Seed resurrection fix (committed `586dc3d`)

- **Persistent seed markers (DATA-01):** each lazy seeder now checks an `AppConfig` marker (`seed:<catalog>:v1`) before inserting and writes it after a successful seed. Restarts no longer re-insert curated ebooks, editions, verses, prayer methods, reciters, tajweed rules or Islamic events that an admin deleted. Bump the marker version only for a deliberate re-seed.
- **Static ebook merge:** `/api/ebooks` only falls back to `STATIC_EBOOKS` while the curated catalog has not been seeded, so deleting a seeded book keeps it deleted. The safety net remains for a failed first seed.
- **Arafah cleanup:** the obsolete `event-12-8` delete now runs only during the initial seed, never on a later process restart.
- **Tests:** new `seed-markers.test.ts` proves the marker suppresses `createMany` and that a first run writes it; 653 tests total.

### 2026-12-02 — Analytics privacy (committed `9c348ef`)

- **No token/PII leakage:** page views now send the pathname only — query strings and fragments are stripped, and auth/account/admin paths are skipped in English, Russian and Arabic (`analytics-sanitize.ts`). Automatic pageview capture is disabled on GA4, PostHog and Mixpanel; one explicit, de-duplicated `trackPageView` runs on route changes.
- **Identify by id only:** the provider no longer sends email/name/provider; `identifyUser` defensively deletes `email`, `name` and `phone` from traits.
- **Admin toggle honored:** the root layout reads `settings_analytics_enabled` server-side (60s cache, fail-closed to false) and passes it to the provider. Analytics is off unless an admin explicitly enables it.
- **Tests:** 3 URL-hygiene tests (query stripping, localized auth paths, public paths). 640 tests total; build `Es9-hYZQ8dM4LY3zu3h1k`.

### 2026-12-02 — CI hardening (committed `90aa795`)

- **Secret scoping:** removed the workflow-level `env` block that exposed the database, auth, OAuth, Resend, Sentry and Upstash secrets to every job. The test job uses only its local service Postgres; Sentry source-map credentials are on the `next build` step only; Vercel tokens are scoped to the two deploy jobs.
- **Least privilege:** `permissions: contents: read` workflow-wide; `persist-credentials: false` on every checkout; job timeouts; PR-only concurrency cancellation.
- **Supply chain:** every action is pinned to a full commit SHA (`checkout`, `setup-node`, `upload/download-artifact`, `vercel-action`, `ssh-action`), with the human-readable tag in a comment.
- **Recurrence guard:** the lint job now fails if a `.env` or `*.db`/`*.sqlite` file is tracked, and the test job already asserts the hand-written indexes after migration.
- **Later added:** JS bundle budget + Lighthouse CI (see the quality-gates entry below). Still open: gitleaks, coverage threshold, Playwright E2E and a runtime-audit gate.

### 2026-12-02 — Quality gates: bundle budget + Lighthouse

- **Bundle budget:** `scripts/check-bundle-size.mjs` sums every client chunk in `.next/static/chunks` and fails above `BUNDLE_BUDGET_BYTES` (default 4.8 MB uncompressed). Current: **4,013 KiB / 4,688 KiB**, 99 chunks. Wired into the CI build job as `npm run check:bundle`.
- **Lighthouse CI:** `.lighthouserc.json` starts the standalone production server (`PORT=3000 node .next/standalone/server.js`), audits `/en`, and asserts LCP ≤ 2.5 s, CLS ≤ 0.1, TBT ≤ 300 ms plus category scores (warnings while the a11y/i18n pass is pending). CI stages `public` + `.next/static` into the standalone output and supplies dummy, non-secret production env values required by the startup guard. Reports upload as a 7-day artifact.
- **Verified locally:** standalone server serves `/en` and a `/_next/static` chunk with 200; `next start` was rejected in favor of the standalone entrypoint because of Next's `output: standalone` warning.
- **Still open (OPS-02):** gitleaks, coverage threshold, Playwright E2E, runtime-audit gate.

### 2026-12-02 — Performance slice (committed `e796396`)

- **App-view splitting (PERF-02):** `QuranApp` now loads 14 views through `next/dynamic` (reader, player, download center, statistics, memorization, search, bookmarks, collections, translations, settings, onboarding, command palette, dev tools, Juz index) instead of one eager import graph; `SurahList` stays eager so the default view has no chunk wait. `NoorShell` splits prayer, tasbeeh, qibla and calendar into per-view chunks.
- **Server MDX (PERF-03):** the localized and root blog pages compile `<MDXRemote>` on the server and pass the rendered tree as children; `BlogPostClient` no longer imports the MDX compiler. `post.content` is also removed from the client prop, so the body no longer ships in the RSC payload.
- **Reduced motion (PERF-11):** both galaxy canvases draw one static frame and skip the rAF loop, mouse parallax and shooting stars when `prefers-reduced-motion: reduce`; resize redraws the static frame.
- **Verification:** 653 tests, lint/typecheck 0; production build `fASSjGoRH8PAuP5hSmO0c`; `/en/quran`, `/en/prayer-times` and `/en/blog` return 200.

### 2026-12-02 — Static root layout & landing SSG (committed `58b6b0b`)

- **Root layout (PERF-06):** removed `headers()` from `src/app/layout.tsx`; the layout is static. A tiny pre-hydration `<script>` plus `HtmlDirSync` set `lang`/`dir` for localized routes, and the now-unused `x-noor-locale` proxy header was deleted.
- **Landing SSG:** removed `force-dynamic` from `[locale]/page.tsx` and added `setRequestLocale(locale)` in the locale layout/page. Build output now shows `● /en`, `● /ru`, `● /ar` (SSG) and `○ /` (static redirect). Previously all were `ƒ`.
- **Root route:** `/` no longer renders a second provider-less English landing; it redirects to `/en` (the proxy already did this). This let static generation complete.
- **Analytics on static pages:** the admin opt-in is read at runtime from the new public `GET /api/analytics-enabled` (CDN-cached 60s, fail-closed); the root layout no longer queries the DB at build time.
- **Trade-off:** no-JS clients and non-JS crawlers see `lang="en"` on `/ar`/`/ru` until the pre-hydration script runs; JS crawlers and all users see the correct attributes before paint.
- **Verification:** build `Bgwc6LwJopgqNybn_micH`; `/` → 307 `/en`; `/en`, `/ru`, `/ar` → 200; `/api/analytics-enabled` → `{enabled:false}` with the DB down.

### 2026-12-02 — CMS pagination (committed `433eee6`)

- **SQL pagination (PERF-07):** new `getPublishedPostsPage` / `getFAQsPage` / `getGuidesPage` / `getTutorialsPage` helpers run one `findMany` with `skip`/`take` and a parallel `count` instead of fetching every row and slicing in memory. Page size is capped at 100.
- **Localized list pages** (blog, FAQ, guides, tutorials) now request only the nine visible rows and receive the real total.
- **FAQ payload:** full HTML content is fetched only for the nine rendered FAQ rows, not for every FAQ.
- **Tags:** `getAllTags` uses `SELECT DISTINCT unnest("tags") … ORDER BY tag` in Postgres instead of transferring every post's tags to Node.
- **Tests:** new `cms.test.ts` asserts the select shape, skip/take, page-size cap, SQL tag aggregation and DB-failure fallback. 644 tests total.
- **Verification:** production build `A_GN7CpjIpaQRJ42OfGrS`; `/en/blog`, `/en/faq`, `/en/guides`, `/en/tutorials` return 200.

### 2026-12-02 — Lazy locale dictionaries (committed `3fa311a`)

- **Chunk split (PERF-08):** `src/lib/i18n/index.ts` keeps English static as the hydration/missing-key fallback; az/tr/ka/ru load through dynamic imports and are cached in a module map. Concurrent loads are deduped.
- **Store integration:** `setLocale` and persist-rehydration start the import immediately; `setDictionary` swaps it in only if the locale still matches. A late chunk after a second switch is ignored. English renders until the chunk resolves, so the first client render matches SSR.
- **Bundle evidence:** the production build emitted distinct locale chunks — Turkish 17.3 KB, Azerbaijani 17.9 KB, Russian 24.7 KB, Georgian 33.5 KB (uncompressed). The initial app bundle no longer carries all five dictionaries.
- **Tests:** `lazy-locales.test.ts` proves the English fallback before load, on-demand load, and cache reuse. 653 tests total.
- **Verification:** production build `DAwM3NaH-qUG0d90G7777`; `/en/quran` and `/en/prayer-times` return 200.

### 2026-12-02 — CMS cover images (committed `eed4c68`)

- **next/image (PERF-10):** new `CmsCoverImage` renders covers through `next/image` with `fill` + responsive `sizes`; local uploads and the hosts configured in `next.config.ts` get AVIF/WebP optimization, while arbitrary admin-pasted https URLs use `unoptimized` so they never fail the optimizer's remotePatterns check.
- **Live call sites:** blog index cards, guides cards, tutorials cards and the blog-post hero (with `priority`). The old fixed `h-48` inside `aspect-video` was removed, eliminating distortion.
- **Verification:** 646 tests, lint/typecheck 0; production build `Rpj863DL44XGxdcoXtiuR`; `/en/blog`, `/en/guides`, `/en/tutorials`, `/en/faq` return 200.

### 2026-12-02 — Public cache headers & fresh prayer data (committed `72e1b0a`)

- **Browser caching (PERF-09):** `cdnCacheHeaders` now emits `max-age` (capped at 60s) alongside `s-maxage`/`stale-while-revalidate`, so repeat navigation/back-forward uses the browser cache even on standalone deployments without a CDN.
- **Landing content:** the dead landing-content hook no longer forces `cache: 'no-store'`; the endpoint's `max-age=60, s-maxage=300` now applies.
- **Prayer times:** a same-day cached API response is reused for up to 30 minutes; manual refresh (`refreshKey > 0`), a location/method change, or a stale entry still fetches.
- **Tests:** `cache-headers.test.ts` covers the 60s browser cap, TTL clamping and `NO_STORE`. 650 tests total.
- **Live verification:** `/api/dhikr` → `public, max-age=60, s-maxage=86400`; `/api/analytics-enabled` → `max-age=60, s-maxage=60`; `/api/content` → `max-age=60, s-maxage=300`. Build `6Rax1DuDB8CjckFfyCjIU`.

### 2026-12-02 — Audio bundle streaming (committed `5a66c4e`)

- **Streaming frames (PERF-12):** `openAyahAudio` no longer buffers when the upstream advertises a usable `Content-Length`; the body streams straight into the length-prefixed frame. Only upstreams without a usable length (or an oversized file) are buffered.
- **Frame integrity:** frame writes are serialized through a write chain, so chunks from concurrent workers can never interleave inside a header+body frame. A per-frame 15s stall timeout aborts a stuck upstream; any other stream failure aborts all upstreams and the client's existing per-ayah fallback takes over.
- **Memory:** headers/connections are fetched in parallel, but only one body is read at a time; unread response bodies are backpressured instead of buffering 12 full ayahs.
- **Live verification:** `/api/quran/audio/bundle/ar.alafasy/1` → 7 frames, 381,489 audio bytes, clean `NBR1` terminator, 2.67 s. Tests cover the streaming path, the buffered fallback and an unknown reciter.
- **Total:** 653 tests; production build `PBLPfParJkZ9AwdMZomPL`.

### 2026-12-02 — Quality gates: gitleaks, coverage, runtime audit (OPS-02)

- **Secret scan:** `.gitleaks.toml` extends the default rule set and allowlists generated output (`.next`, `node_modules`), local env files, test fixtures and the CI-only Lighthouse placeholders. `gitleaks detect --no-git --redact` finds no leaks (5.36 MB scanned). CI runs the pinned `ghcr.io/gitleaks/gitleaks:v8.28.0` image in the lint job.
- **Coverage:** `@vitest/coverage-v8` with `text` + `json-summary` reporters over `src/lib/**` and `src/app/api/**`. Baseline (Node 24): **statements 61.46%, branches 59.66%, functions 52.94%, lines 63.91%**. Floors are 56/54/48/59 (≈5-point margin for Node/platform variance) and will ratchet toward the 80% lib/API target. CI runs `npm run test:coverage` and uploads `coverage-summary.json`.
- **Windows quirk:** launching Vitest through the npm/npx shim makes its coverage report-directory lock fail with `EPERM` in `%TEMP%` on this machine; invoking `node ./node_modules/vitest/vitest.mjs` directly works. The `test:coverage` script uses the direct entrypoint (identical on Linux).
- **Runtime audit:** `scripts/check-runtime-audit.mjs` fails only when a high/critical advisory touches a package imported by `src/`. Current audit reports five advisory packages (`@prisma/config`, `cross-spawn`, `effect`, `minimatch`, `prisma`) — all transitive CLI/build tooling, none imported by runtime source.
- **E2E smoke:** Playwright + Chromium runs five public-route checks — `/en`, `/en/quran`, `/en/prayer-times`, `/en/login` (status + document title) and the login credential form. CI installs Chromium in the build job, starts the standalone server on port 3100 through `scripts/start-e2e-server.mjs` against the migrated Postgres service, and uploads the HTML report on failure. Locally, `E2E_BASE_URL=http://localhost:3000 npm run e2e` reuses the dev server.
- **Verification:** 653 tests pass with coverage; Playwright 5/5 against both the dev server and the standalone build; lint/typecheck 0; `npm run audit:runtime` ✅; gitleaks ✅ (5.39 MB scanned).

### 2026-12-02 — Prayer-log sync (COR-05 / DATA-04)

- **Full-entry server model:** `PrayerLog` gains `sunnah`, `quranPages` and `notes` (migration `20261202150537_prayer_log_details`), validated in `POST /api/prayer-log` (`sunnah` 0–50, `quranPages` 0–1000, `notes` ≤ 2000 chars, trimmed). The create defaults match the local model; the update only writes supplied fields.
- **Dirty-date queue (DATA-04):** the rewritten `useLocalPrayerLog` stores a `noor-prayer-log-dirty` set and uploads **every** dirty date sequentially, stopping on the first failure/429/`persisted:false` so the rest retry online or on tab focus. Previously only the last array element was POSTed, so toggles for older days were lost.
- **Per-date reconciliation:** new `src/lib/prayer-log-sync.ts` matches local and server rows by date; a dirty local row or an equal/newer `updatedAt` wins, otherwise the server row replaces it. Local-only rows are queued for upload; server-only rows are added. Entries written before this change get a load-time timestamp so the offline copy wins ties.
- **Account isolation:** the hook records `noor-prayer-log-sync-user`. When a different account signs in, local logs and the dirty queue are cleared before pulling, so one account's data can never be uploaded into another. Anonymous visitors stay local; their first sign-in claims the device copy by uploading it.
- **Mounted:** `NoorAppWrapper` runs the hook alongside the Quran sync, so reconciliation happens app-wide rather than only inside a prayer-log screen.
- **Tests:** 9 reconciliation tests (`prayer-log-sync.test.ts`) plus 2 route tests for the new fields and their bounds. **664 tests** total; coverage floors still pass (statements 60.79 / branches 59.16 / functions 52.86 / lines 63.25).
- **Remaining:** dhikr-session sync, bulk read-history upload, and a general anonymous→account claim for data already written to the server anonymously.

### 2026-12-02 — Dhikr-session sync (COR-05)

- **Idempotent server writes:** `DhikrSession` gains a nullable `clientId` with unique keys on `(userId, clientId)` and `(anonymousId, clientId)` (migration `20261202153000_dhikr_session_client_id`). `POST /api/dhikr` accepts a validated client id and upserts on the owner-specific key, so an offline retry after a lost response returns the existing row instead of appending a duplicate. POSTs without a client id still use the legacy create path.
- **Set-union reconciliation:** new `src/lib/dhikr-sync.ts` merges by `clientId`; server rows unknown locally are imported as synced, legacy rows without a client id are keyed `server:<id>` and never re-uploaded, and local-only entries are returned for upload. Sessions are immutable, so no timestamp conflict resolution is needed.
- **Hook:** `useLocalDhikr` now persists `clientId`, `createdAt` and a `synced` flag, pulls the account's sessions on mount, uploads unsynced ones sequentially (stopping on failure/429/`persisted:false`), and retries online/tab-focus. A `noor-dhikr-sync-user` marker clears the device copy when a different account signs in; anonymous sessions stay local and are claimed on first sign-in.
- **Tests:** 8 reconciliation tests (`dhikr-sync.test.ts`) plus 3 route tests (user upsert, anonymous upsert, invalid client id). **675 tests** total. Coverage floors pass (statements 59.95 / branches 58.36 / functions 52.30 / lines 62.43).
- **E2E:** the smoke suite now covers `/en/dhikr` too — 6/6 pass.
- **Build:** `-cUJMjgIPBqSJRL3kJUgp`.
- **Remaining:** bulk read-history upload and the anonymous→account claim for other data types.

### 2026-12-02 — Bulk read-history sync (COR-05)

- **Bulk endpoint:** new `POST /api/progress/bulk` accepts `{ verses: [{ surahNumber, ayahNumber }] }`, max 500 per request, and inserts with `createMany({ skipDuplicates: true })` on the existing per-owner unique keys. Duplicate verses inside one request are collapsed first. It deliberately does not touch `LastRead`, so a catch-up cannot rewind the resume position; the single-verse route keeps owning that.
- **Client upload:** `src/lib/read-history-sync.ts` parses/validates `surah:ayah` keys, removes everything the server already returned from `GET /api/progress`, deduplicates, and chunks the rest (500/request). `useQuranSync` now pushes those chunks after merging remote history, stopping on the first non-OK response. The endpoint is idempotent, so retried chunks are harmless.
- **Rate limit:** 30 bulk requests/min per IP (heavier than the 60/min single-verse route) — enough for 15k verses/min while a normal reading session sends at most one small chunk per debounce.
- **Tests:** 17 helper tests (`read-history-sync.test.ts`) plus 6 route tests (rate limit, DB unavailable, validation/bounds, user rows, anonymous rows, failure). **699 tests** total. Coverage floors pass (statements 60.35 / branches 58.63 / functions 52.61 / lines 62.79).
- **Build:** `VUGuDK-0lna8iHK5oGkCJ`; E2E 6/6.
- **Remaining:** anonymous→account claim endpoint and cross-device deletion/conflict timestamps for mutable data.

### 2026-12-02 — Anonymous→account claim (COR-05)

- **Endpoint:** `POST /api/claim` requires a session (401 otherwise), reads the anonymous owner exclusively from the HMAC-signed `noor_anon` cookie (never the body), rate-limits to 5 attempts/hour per user, and runs one transaction with a 20s ceiling.
- **Merge rules:** collections match by trimmed name (reused, then the anonymous duplicate is deleted after its bookmarks move); bookmarks matching an account row keep the account row and adopt the device note only when the account had none; per-verse progress keeps the newer `readAt`; prayer logs keep the newer `updatedAt`; dhikr duplicates are detected by `clientId`; the resume position moves only when newer. All moves are checked against the partial unique indexes before re-owning, so the claim never violates them.
- **No cookie mints:** `getAnonymousId()` was added as a read-only counterpart to `getOrCreateAnonymousId()`; a claim never creates an anonymous bucket.
- **Client trigger:** `useQuranSync` calls the claim once per account (localStorage marker) before its first reconcile, so the claimed rows are included in the pull. The endpoint is idempotent, so a lost marker or a retry returns zero counts.
- **Tests:** 7 route tests — 401/429/503, no-cookie zero result, full re-own, duplicate merge (bookmark note, newest progress/prayer, dhikr dedupe, resume position), and transaction failure. **706 tests** total. Coverage floors pass (statements 60.89 / branches 58.80 / functions 53.02 / lines 63.36).
- **Build:** `AUX11HAeEP157fmrqZPT7`; E2E 6/6; `/api/claim` returns 401 unauthenticated on the dev server.
- **Remaining:** cross-device deletion/conflict timestamps for mutable rows (bookmarks/collections).

### 2026-12-02 — Cross-device deletion & conflict timestamps (COR-05)

- **Server timestamps:** `Bookmark` and `BookmarkCollection` gain `updatedAt @default(now()) @updatedAt` (migration `20261202154649_bookmark_sync_timestamps`), so every create/update (including the bookmark PATCH) produces a comparable revision time.
- **Newest-wins merges:** bookmark notes and collection details now resolve by `updatedAt`; ties keep the local copy. Rows persisted before this change have no local timestamp, so they keep the old rule (a non-empty local note wins, the server fills an empty one) and adopt the server timestamp afterwards, which prevents a first-sync note loss.
- **Dirty tracking:** `addBookmark`/`updateBookmark`/`addCollection`/`updateCollection` stamp `updatedAt` and set `dirty`. The sync clears `dirty` only after a successful POST/PATCH. A locally cleared note is now expressible: a newer local empty note wins and the PATCH sends `note: null`.
- **Remote deletions:** the hook persists the natural keys the server held after each successful sync (`noor-quran-synced-keys`). On the next reconcile, keys that disappeared remotely are removed locally unless the row is `dirty` (edit beats delete). Deleting a collection remotely uncategorizes its surviving local bookmarks, matching the server's DELETE semantics.
- **Two existing sync bugs fixed:** successfully deleted rows were no longer filtered from the stale GET and could resurrect for one cycle; and pending deletes were replayed after an account switch, potentially deleting the new account's matching rows. Both are now handled (deleted-key sets and a pending-queue reset).
- **Claim consistency:** the claim flow reuses the same newest-wins rule through `resolveClaimedNote` (a newer device note or deliberate clear replaces an older account note).
- **Tests:** 14 new reconciliation/note tests (timestamp conflicts, legacy fallback, prune rules, dirty edits, key sets, claim note resolution). **720 tests** total. Coverage floors pass (statements 61.13 / branches 59.29 / functions 53.33 / lines 63.61).
- **Build:** `o1oNK9ihjGoNFjwP-GJUY`; E2E 6/6.

### 2026-12-02 — Accessibility: accessible names + axe gate (UX-06)

- **Localized labels:** a new `a11y` namespace (20 keys, all five in-app locales) covers collapse/expand, previous/next/jump surah, surah info, page settings, bookmark export/import, edit note, assign collection, delete bookmark/collection, playback options, replay, previous/next ayah, stop, playback position and scroll-to-top. Locale key parity remains 0 missing / 0 extra.
- **Shell:** the Quran back bar, theme toggle (`aria-pressed`), desktop sidebar collapse (`aria-expanded`) and collapsed nav (icon-only) now have accessible names; the language switcher exposes `aria-expanded`/`aria-haspopup` and a localized name.
- **Quran:** the surah prev/next controls, jump-to-surah (converted from a clickable `<span>` to a real button), translations, page settings, info, per-ayah bookmark/play/copy/tafsir/share/tajweed and scroll-to-top gained labels. Bookmark edit/assign/delete/export/import and collection delete were labelled as well.
- **Audio:** play/pause (state-dependent), replay, expand, close, previous/next ayah, stop and the progress slider (label forwarded to the thumb) now announce correctly.
- **Automated gate:** `e2e/a11y.spec.ts` runs `@axe-core/playwright` (WCAG 2 A/AA, colour contrast included) on `/en`, `/en/quran`, `/en/prayer-times`, `/en/dhikr` and `/en/login` and fails on any critical/serious finding. The full Playwright suite is **11/11**.
- **Verification:** 720 Vitest tests, lint/typecheck 0; build `4IxqGVHMpLW1zICpWYdCD`; axe 5/5 twice consecutively.

### 2026-12-02 — Deferred locale hydration (UX-05)

- **Hydration mismatch removed:** the in-app i18n store now uses `skipHydration`; the persisted locale is restored by `rehydrateLocale()` in a mount effect (`HtmlDirSync`). The first client render is always the English SSR fallback, so React hydration matches, then the stored locale applies.
- **Browser detection preserved:** first-time visitors (no stored entry) still get `detectLocale()` after rehydration; the old module-evaluation block that touched `localStorage` during import was deleted.
- **Stale-label bug fixed:** `NoorShell` memoized the nav labels on the locale code alone; with on-demand dictionaries, the memo kept English labels after the active locale's chunk arrived. The labels now recompute from the current dictionary.
- **Regression test:** `e2e/smoke.spec.ts` seeds `noor-i18n-locale` with Turkish, loads `/en/prayer-times`, asserts the Turkish nav (`Takvim`) appears, and fails on any console hydration error (including production `#418`/`#423`).
- **Production-only issues found by the gate:** the service worker reloaded the page on first install (fixed by ignoring `controllerchange` when there was no previous controller), the language switcher's label referenced a missing key (now `settings.appLanguage`), and axe exposed real contrast failures in the prayer-times location notice and the surah-list labels/count badges (amber/emerald and muted text darkened). Playwright also blocks service workers for deterministic audits.
- **Verification:** 720 Vitest tests; lint/typecheck 0; build `-vOO8GpwZ90fmwhcLChGD`; full Playwright suite **12/12**, repeated 4× against the standalone build.

### 2026-12-02 — Localized auth & account pages (UX-02)

- **Auth catalogues now used:** login, register, forgot-password, reset-password and verify-email read every visible string from `auth.*` (including error, resend-cooldown and development-link states). New keys were added for the strings the catalogues lacked (strength labels, legal-link wording, validation/dev notices) in English, Russian and Arabic.
- **Locale-aware navigation:** the auth forms use next-intl `Link`/`useRouter`, so `/ru/login` links to `/ru/забыл-пароль`, the login callback resolves to the localized account path, and password-reset/verification flows stay in the active language. The sign-in redirect in the account layout and the user menu's account/preferences/security links now use typed next-intl hrefs instead of raw `/account` paths.
- **Account page localized:** the account client uses the existing `account` namespace plus new keys for tabs, header badges, stats, connected accounts, preferences, password/session controls, danger zone and toasts. Dates use the active locale. Three password-visibility buttons gained aria-labels (they were icon-only).
- **Routing:** `/terms` and `/privacy` were added to `pathnames` (EN/RU/AR) so the registration links keep the locale; the pages themselves remain the UX-08 legal-pages task.
- **Verification:** 720 Vitest tests; lint/typecheck 0; build `dS2HEAAp4etVvIULtrvd7`; Playwright 12/12 five consecutive runs against the standalone build; `/ru/login` and `/ar/login` render translated content and localized hrefs.

### 2026-12-02 — Localized landing sections (UX-03)

- **Broken translator fixed:** `FeaturesSection` was receiving the `home` translator **function** and reading `t.quran?.title`, so every card fell back to English. It now owns `useTranslations('home.features')` and reads typed keys.
- **New `home` namespaces:** `howItWorks` (kicker/title/subtitle + three steps), `screenshots` (chrome, four screen labels, short mock labels), `stats` (chrome + four labels), `testimonials` (badge/title/subtitle and carousel aria labels) and `faq` (six questions and answers) were added in English, Russian and Arabic.
- **Wired:** how-it-works steps, screenshot captions, stat labels, FAQ Q&A and testimonial chrome all read their catalogues; section aria-labels are localized too. Testimonial quotes/names remain verbatim English as user content, not product copy.
- **Verification:** 720 Vitest tests; lint/typecheck 0; build `WKA7vajGo_UPXZOfZGtxc`; `/ru` and `/ar` render the translated sections from the standalone build; Playwright 12/12 twice.

### 2026-12-02 — Terms, privacy and dead links (UX-08)

- **Legal pages:** new `/[locale]/terms` and `/[locale]/privacy` routes render localized documents from `src/data/legal-content.ts` (English, Russian, Arabic) with a shared legal shell, localized language links and `hreflang`. Both are in `routing.pathnames`, so the registration form and footer links resolve to `/ru/условия`, `/ar/الشروط`, `/ru/конфиденциальность`, `/ar/الخصوصية`.
- **Footer:** removed the GitHub/Twitter/Instagram icons whose `href` was `#`; the page links now use next-intl `Link` (locale-preserving) and the bottom bar links Terms/Privacy with localized labels. New `common.rights`/`footer`/`footerNav` keys.
- **Blog privacy link:** converted to the locale-aware navigation and translated label.
- **A11y fixes found by adding the pages to the axe gate:** legal-page language links/labels and the prayer-times “Next” badge / tasbeeh target chip now meet contrast.
- **Diagnosed the recurring dev 500:** a force-stopped `next dev` had left a corrupt `.next/dev/prerender-manifest.json`; the error position matched the manifest size. Cleaning `.next` resolves it; AGENTS.md now documents validating `.next/**/*.json` for that signature.
- **Verification:** 720 Vitest tests; lint/typecheck 0; build `-c5AJ3wK7Y7afYxwun_FB`; localized legal pages return 200 on the standalone build; Playwright **16/16** twice (legal pages added to smoke + axe).

### 2026-12-02 — In-app home/dhikr/qibla localization (UX-01)

- **Home screen:** `PrayerHome` no longer holds the hardcoded `PRAYER_LABELS` map or English copy. Prayer names come from `prayer.names.*`, the next-prayer countdown uses `home.remaining`, the header date is formatted with the active locale, and the greeting, prayer-times refresh, "Next" badge, verse of the day, reading goal, streak (`dayStreak`/`startStreak`), completed goal, verses remaining, resume/start-reading and the eight quick-access labels all read the catalogue.
- **Tasbeeh:** the counter uses `useT()` for its title/subtitle, current-dhikr block, complete/of-target/percent/sessions states, reset/change controls, the dhikr picker (`dhikr.descriptions.*` keyed by dhikr) and the target-count heading. No visible English literals remain in the component.
- **Qibla:** title/subtitle, the four cardinal letters (N/E/S/W localized) and the `qibla.bearingLine` sentence (angle + distance interpolated) are translated.
- **New keys in all five app locales** (en/az/tr/ka/ru): `common.refresh/change/read`, the `home.*` group above, `prayer.names.*`, the `dhikr.*` group above and `qibla.bearingLine/north/east/south/west`. Locale key-parity tests stay green (0 missing / 0 extra).
- **Regression test:** the locale smoke test now seeds Turkish and asserts `Takvim`, `Namaz Vakitleri`, `Hızlı İşlemler` on `/en/prayer-times`, `Tesbih`/`Mevcut zikir` on `/en/dhikr`, and `Kıble Yönü` on `/en/qibla` — proving the stored locale applies beyond the shell.
- **Verification:** 720 Vitest tests; lint/typecheck 0; coverage 61.11 / 59.32 / 53.27 / 63.6 (statements/branches/functions/lines); build `j86ycmRFQThjkGXUW2r1w`; Playwright **16/16** twice against the rebuilt standalone server.

### 2026-12-02 — Coverage expansion: server libs & routes

- **New suites (186 tests, 720 → 906):** prayer-time calculator (18), geocoding caches (13), session utilities (14), anonymous-id signing (11), storage drivers (14), lazy seeders (12), NextAuth credentials/OAuth/JWT/session callbacks (26), job queue (21), IndexedDB translation cache (10), cache purge (6), public content route (4), Quran search route (9) and the ebook stream route (28).
- **Real bug found and fixed in the offline prayer fallback:** `fixAngle` wrapped solar angles to `[0, 1)` instead of `[0, 360)`, collapsing the periodic terms so every day of the year produced nearly the same times (Baku June vs December differed by one minute); Asr also divided its altitude angle by 15 instead of running it through the hour-angle formula, making Hanafi Asr earlier than Shafi'i. The calculation now matches the Aladhan reference for Baku (MWL) within one minute: June Fajr 3:05 vs 03:05, Dhuhr 12:40 vs 12:41, Asr 4:40 PM vs 16:40, Isha 10:07 PM vs 22:08; December matches likewise.
- **Coverage:** statements **61.11 → 75.92**, branches **59.32 → 73.44**, functions **53.27 → 69.32**, lines **63.6 → 78.28**. Floors ratcheted from 56/54/48/59 to **70/68/63/72** (≈5-point margin). The remaining gap is concentrated in React hooks (offline prayer-log/dhikr sync, `use-prayer-times`, analytics) that need a jsdom/RTL environment.
- **Test infrastructure:** added `fake-indexeddb` (dev-only) for the translation cache; `scripts/start-e2e-server.mjs` now stages `.next/static` into the standalone output and supplies https test URLs, because the developer `.env` correctly targets `http://localhost` but fails production env validation (missing staging had also silently prevented hydration and failed two smoke tests).
- **Verification:** 50 test files / **906 tests pass**; lint/typecheck 0; coverage floors pass; build `9UYT4bY5lKjbNYnBsBkR7`; Playwright **16/16** (9 route/locale + 7 axe).

### 2026-12-02 — Hook/DOM coverage (jsdom + React Testing Library)

- **Environment:** added dev-only `jsdom`, `@testing-library/react` and `@testing-library/dom`; the six hook suites opt in per file with `// @vitest-environment jsdom`, leaving the fast node environment for every other test.
- **48 new tests (906 → 954):** `use-prayer-times` (12), `use-local-prayer-log` (12), `use-local-dhikr` (10), `use-verse-of-the-day` (9), `use-online-status` (2) and `use-quran-settings` (3).
- **Prayer times:** API → fresh cache → stale cache → offline local calculation precedence; refresh forcing a refetch; cache pruning after seven days; adopting the upstream IANA zone (DST); local Hijri fallback; non-OK/malformed/network fallbacks.
- **Offline sync hooks:** storage normalization (invalid rows, duplicates, legacy ids/timestamps), dirty-date and unsynced-session upload queues, `persisted: false` / failed uploads keeping data queued, per-account device-copy clearing, debounced reconnect reconciliation, listener cleanup, and stats/totals.
- **Verse of the day:** server-pool preference with static fallback, locale→edition mapping (Georgian → English), per-ayah translation cache and translation/fallback paths.
- **Settings/online:** Quran settings projection, partial writes and the ref-based getter; online/offline listener lifecycle.
- **Coverage:** statements **75.92 → 83.78**, branches **73.44 → 78.50**, functions **69.32 → 78.93**, lines **78.28 → 86.02**. Floors ratcheted from 70/68/63/72 to **78/73/73/80**; the lib/API ≥80% target is met.
- **Verification:** 56 test files / **954 tests pass**; lint/typecheck 0; coverage floors pass. Test-only slice — the latest production build remains `9UYT4bY5lKjbNYnBsBkR7`.

### 2026-12-02 — Authenticated E2E: account, admin and bookmark sync

- **Isolated database:** `scripts/e2e/ensure-db.mjs` starts (or reuses) a throwaway `postgres:16-alpine` container on 127.0.0.1:5433 for local runs; `scripts/e2e/prepare-db.mjs` applies migrations and upserts a verified `e2e@noor.test` user, resetting that user's bookmarks/progress/prayer/dhikr/sessions so every run starts clean. The script refuses non-local hosts and never touches the dev database. CI uses its existing Postgres service through `DATABASE_URL` (the Docker step is skipped) and the same seed runs before the server starts.
- **Server harness:** `scripts/start-e2e-server.mjs` now selects the E2E database, sets deterministic admin credentials, and runs ensure/prepare before booting the standalone server. Production env validation still sees the https placeholder URL required by `src/lib/env.ts`.
- **Account flow (2 tests):** guests hitting `/en/account` are redirected to `/en/login`; a seeded user signs in, the profile name is saved through PATCH `/api/auth/user`, the change survives a full reload (next-auth `update()` refreshes the JWT), and logout clears the session so the protected route redirects again.
- **Admin flow (1 test):** `/en/admin` accepts the seeded admin password, the panel renders dashboard stats fetched with the HttpOnly admin cookie, and logout returns to the gate.
- **Bookmark flow (1 test):** the Quran API is intercepted with a deterministic surah fixture; the signed-in user bookmarks an ayah, the reader switches to “Remove bookmark”, `useQuranSync` pushes the dirty row, and `/api/bookmarks` returns it for the account.
- **Defects found and fixed:** the localized account route imported `AppLayout` but never rendered it, so guests were not redirected and signed-in users lost the shell/header; a name-only profile PATCH returned 500 because Zod v4 runs `optional().refine()` for `undefined` (`JSON.stringify(undefined).length`); and `quran.bookmark`/`quran.removeBookmark` were missing from all five in-app locales, leaving the reader buttons with raw keys as accessible names.
- **Verification:** **955 unit tests**, coverage 83.80/78.56/78.93/86.04; lint/typecheck 0; build `ZnT1ggpu2863grCI36ylW`; Playwright **20/20** (9 route/locale + 7 axe + 4 authenticated).

### 2026-12-02 — Dependency refresh

- **In-range updates:** `npm update` moved **48 direct dependencies** (and 336 lockfile entries including transitive packages) to the newest minor/patch allowed by the existing ranges; no `package.json` ranges changed. Highlights: Next 16.4.5 → **16.5.0**, next-intl 4.14.9 → **4.16.2**, Sentry 11.11 → **11.23**, TanStack Query 5.101 → **5.108**, the Radix UI family to its latest 1.x/2.x minors (dialog 1.3.1, select 2.4.1, …), zustand 5.0.14 → **5.1.0**, vitest 5.1.0 → **5.1.2**, typescript-eslint 8.71 → **8.74**, Tailwind 4.3.3 → **4.3.5**, sharp 0.35.5 → **0.35.6**, resend 6.28 → **6.41**.
- **Advisories:** `npm audit fix` (without `--force`) removed the critical `cross-spawn` advisory and the moderate `minimatch`/`glob`/`@typescript-eslint` set: **12 → 3**. The three remaining high findings are confined to Prisma's CLI/config chain (`prisma`, `@prisma/config`, `effect`); the advertised fix is a downgrade to Prisma 6, a major change rejected by the roadmap. `npm run audit:runtime` confirms none are imported by `src/`.
- **Deliberately deferred majors:** ESLint 10, TypeScript 7, Prisma 8 RC, jsdom 31, lucide-react 1.x, framer-motion 14, react-day-picker 10, recharts 3, pdfjs-dist 6 and `@types/node` 26 — each needs a compatibility spike/ADR and a rollback plan.
- **Verification on the updated stack:** 955 unit tests pass; coverage 83.80/78.56/78.93/86.04 (floors 78/73/73/80); lint/typecheck 0; bundle budget OK; build `Fu35bfK_UaCoyxVej647i`; Playwright **20/20**.

### 2026-12-02 — RTL pass (Arabic website + in-app shell)

- **Scope:** visual and structural audit of `/ar` (landing, login, terms/privacy, account) and the in-app shell at `/ar/prayer-times`, `/ar/quran`, `/ar/dhikr` and `/ar/qibla`, at desktop and mobile widths, on the production build.
- **Tailwind v4 direction variants:** `rtl:`/`ltr:` are not built in, so `globals.css` now defines them with `@custom-variant`. This also activates the existing `rtl:origin-right` progress bar and the mirrored legal back arrow.
- **Direction-aware layout:** replaced physical utilities with logical ones across the auth forms (leading icons/paddings and password toggles), all search bars (SurahList, SearchView, DownloadCenter, ReciterPicker, blog, FAQ, guides, knowledge hub, tutorials), sidebar borders (`border-e`), nav/list `text-start`, the language switcher menu, the Tajweed drawer, reader translation markers, account fields, footer underlines and floating action buttons. The English-only admin surface is explicitly `dir="ltr"`.
- **Bidi isolation:** wrapped the clock, Gregorian date, Hijri transliteration, prayer-time strings, testimonial quotes and English location notices in `<bdi dir="ltr">` so mixed content keeps its punctuation/order inside RTL paragraphs.
- **Localization gaps found:** the footer read `t.tagline`/`t.madeWithLove` off a translator **function** (always truthy), so Arabic pages showed English fallbacks; the newsletter form was hardcoded English (and Russian still had English copy). Both now use next-intl, with new keys in en/ru/ar; scroll-to-top gained a localized label.
- **Regression gates:** `e2e/rtl.spec.ts` adds 9 tests — `dir`/`lang` and horizontal overflow on five routes, login icon sides, mirrored legal arrow, Quran search/nav/back placement, and Latin time ordering.
- **Verification:** 955 unit tests; lint/typecheck 0; build `RwIeLvaWLJQkzp5VZ8LPi`; Playwright **29/29**.

### 2026-12-02 — Correctness, data and architecture backlog

- **Correctness:** account preferences now prefill from the account row, save refreshes the JWT and applies the in-app language; Quran search distinguishes upstream/rate-limit failures from “no results” and highlights every match; the dead Study Plan nav entry was removed; Qibla uses absolute/webkit headings, compensates for screen rotation and handles denied permission; PWA update/sync intervals and the `controllerchange` listener are cleaned up on unmount.
- **Malformed JSON:** new `readJsonBody`/`parseJsonBody` helpers make invalid/empty bodies a 400 across the write routes (admin, auth, user data) instead of a 500. 21 routes migrated, direct body reads fixed, unit-tested.
- **Security:** production startup now refuses to boot without `TRUSTED_PROXY_COUNT` outside Vercel (prevents the single global rate-limit bucket), with CI/E2E/`.env.example` updated. CSP nonces are deferred via **ADR-0001** — per-request nonces would force the statically rendered landing/legal pages to become dynamic, reversing the static-render slice.
- **Data:** bulk admin content/settings writes are atomic `$transaction` batches; admin ebook/media lists use bounded `limit`/`offset` pagination; Postgres pool size/timeouts are env-tunable (`PG_POOL_*`) with safe defaults.
- **Architecture/dead weight:** deleted 14 unreachable non-localized route wrappers, the dead CMS content editor + public `/api/content` + its hook/defaults, the legacy root `messages/` catalog, `next-intl.config.ts`, ~18 zero-importer components/hooks, 14 unused dependencies and the remaining unused UI primitives. Added `requireAdmin`, centralized JSON parsing/pagination, a single `getAppUrl()`, deduplicated the local-date key and moved the app hooks to `src/hooks/`.
- **Verification:** 936 unit tests; coverage 83.29/78.26/78.89/85.56 (floors 78/73/73/80); lint/typecheck 0; build `kzdCK618QEkg7L1vOVkyE`; Playwright **29/29**.

### 2026-12-03 — Navigation loop fix and the shared API error envelope

- **Navigation loop:** `/quran` and `/prayer-times` ping-ponged in development. `NoorAppWrapper`'s view→URL effect skipped only its first invocation with a ref; StrictMode's second mount-effects pass ran with the pre-update `currentView` captured by the render closure and pushed the previous page's URL. The effect now reads the live store value. Verified in a headless browser: 2 navigations in 9 s (was 38–46).
- **ARCH-05:** `src/lib/api-response.ts` centralizes the `{ error }` envelope (`apiError`, `apiErrorWithDetails`, `apiRateLimited`, `apiDatabaseUnavailable`, `apiUnauthorized`, `apiNotFound`). A one-off codemod migrated 306 sites, plus seven manual migrations (including the admin login/media/settings `{ success: false, error }` responses, whose flag no client read): 313 call sites across 41 route files. No inline `{ error }` JSON remains. The six `{ code, status: 'Error' }` bodies mirror the upstream alquran.cloud contract and are intentionally unchanged.
- **Verification:** 939 unit tests; lint/typecheck 0.

### 2026-12-03 — Major dependency upgrades (ADR-0002)

- **Upgraded:** ESLint 10 + `@eslint/js` 10 (unused `eslint-plugin-react`/`eslint-plugin-react-hooks` and their dead rules removed), jsdom 31, lucide-react 1.87 (brand icons moved to `src/components/icons/brand-icons.tsx`), framer-motion 14, recharts 3 and pdfjs-dist 6.5.438 (served worker and cMap URL synced). Each landed as its own commit on `chore/major-upgrades`.
- **Deferred:** TypeScript 7 (`typescript-eslint` supports `<6.1`), Prisma 8 (release candidate only) and `@types/node` 26 (runtime is Node 22/24).
- **Repair:** an interrupted extract left `@sentry/server-runtime-injection` empty; `npm install` restored it before the build.
- **Verification:** 939 unit tests; lint/typecheck 0; build `dVyxzZsMGZNZA12iNNbWi`; bundle 4135 KiB of 4688; **25/25 public Playwright specs** (smoke/axe/RTL). Authenticated specs run in CI.

### 2026-12-03 — Merge gate workflow

- **Why:** branch protection and repository rulesets both return 403 on a private repository on the free plan. Without required checks, `gh pr merge --auto` merged PR #3 while Build/E2E were still running (Lint and Tests had passed, and the remaining jobs later passed too).
- **Gate:** `.github/workflows/merge-gate.yml` runs when the `CI/CD Pipeline` workflow completes for a pull request. It merges only if the run succeeded, the PR is open and not a draft, it targets `main`, it has no `no-automerge` label, the PR head is the tested SHA, `main` has not advanced since the run, and the merge state is `CLEAN`. Merges are serialized with a concurrency group.
- **Caveat:** merges made with `GITHUB_TOKEN` do not trigger follow-up workflow runs. The pull-request run already validated the merge ref, and the guards prevent merging a stale base. Opt out per PR with the `no-automerge` label or by keeping it a draft.

### 2026-12-03 — Application home redesign

- **Home:** rebuilt `PrayerHome` around a day-aware hierarchy — a next-prayer hero whose gradient follows the upcoming prayer (indigo dawn, bronze noon, terracotta afternoon, rose sunset, navy night) with an interval progress rail; a six-prayer "journey" strip with per-prayer colour families; a parchment Verse of the Day; a deep-navy Continue Reading card; a gold reading-goal ring; and a warmed MiniCalendar. Emerald is now an accent rather than the only hue.
- **Bug found and fixed:** the local `timeToMinutes` added 12 hours to 12 PM times (Dhuhr 12:51 PM became 24:51), so after noon the next-prayer countdown pointed at the wrong prayer. The helper now lives in `src/lib/prayer-times.ts` as `prayerTimeToMinutes`, with 12-hour/24-hour and Arabic-marker tests.
- **Accessibility:** the 10px active bottom-nav label uses amber-700; adjacent-month calendar days are no longer 25%-opacity text. Axe (WCAG 2A/AA) passes on the home at desktop/mobile and light/dark, including a mocked daytime hero.
- **Verification:** 941 unit tests; lint/typecheck 0; responsive screenshots at desktop/mobile in light/dark.

### 2026-12-03 — Navigation config, navy surfaces and Qibla precision

- **Navigation as data:** `src/lib/app-navigation.ts` is now the single source for the shell's routes, labels, bottom-nav order and URL ↔ view sync. The Library took Dhikr's bottom-nav slot; `/dhikr` remains a working deep link. The home's Quick Actions grid was removed, and the prayer journey now renders from `PRAYER_KEYS`/`PRAYER_VISUALS` instead of a second hardcoded list.
- **Palette and surfaces:** added a fixed navy OKLCH scale, moved dark-mode neutrals from green-black to navy-black, and gave the Isha hero/tile, Continue Reading and the Qibla compass navy surfaces. Prayer tiles are borderless; the next prayer is marked by its `NEXT` chip and a soft glow rather than a ring. The default-location notice's 11px amber text was darkened to clear the contrast gate.
- **Qibla:** the rose now rotates by the live true-north heading with the Kaaba marker fixed at the great-circle bearing — the old arrow used the inverse rotation and pointed the wrong way. Added WMM2025–2030 magnetic-declination correction (`magvar`), iOS `webkitCompassAccuracy` handling, screen-rotation compensation, circular exponential smoothing with outlier-following, 25 Hz render throttling, live “turn left/right” guidance, a 5° alignment state with haptics, a figure-eight calibration hint and an unsupported/denied state. All maths live in `src/lib/qibla.ts` with tests.
- **Accessibility:** the axe gate now covers `/en/qibla` and `/en/ebooks`; the Library's grid/list toggles gained names and pressed state, and its category/language scrollers became keyboard-focusable groups. The bottom-nav E2E waits for a `data-noor-ready` hydration marker instead of racing the pre-hydration window.
- **Verification:** 955 unit tests; lint/typecheck 0; build `si9FpNXbt2nfCMDfuFe_z`; Playwright **32/32**.

### 2026-12-03 — Dhikr shortcut in Settings

- **Entry point:** after Library took Dhikr's bottom-nav slot, Settings now has a Dhikr shortcut that opens the existing view and keeps `/dhikr` deep links working. The shortcut and the smoke test cover the Settings → Dhikr path.
- **Intent:** the current tasbeeh counter is a temporary screen. Dhikr content is expected to become audio, video, hadith or another remembrance format later; replacing the screen does not require navigation changes.

### 2026-12-03 — Dhikr library replaces the counter

- **Content:** the counter is gone. `DhikrView` now renders a data-driven catalogue from `src/lib/dhikr-content.ts`: a stable “dhikr of the day” (rotates at local midnight), seven adhkar with Arabic, transliteration, localized meaning and reward, and a hadith/Qur'an source. Every entry has a copy action.
- **Future content:** `DhikrContentItem` already reserves `audioUrl`/`videoUrl`; adding a player later is a data change in one place, not a screen rewrite.
- **Cleanup:** the tasbeeh store fields/actions were removed, the shell view id is now `dhikr`, and Settings remains the entry point with its nav item highlighted while Dhikr is open.
- **Tests:** new `dhikr-content` unit tests; smoke test asserts the new Settings → Dhikr path and Turkish copy; axe covers `/en/dhikr`.
- **Verification:** 958 unit tests; lint/typecheck 0; build `qBrrkV9hW0uHcNWtl6chu`; Playwright **32/32**.

### 2026-12-03 — Dhikr audio

- **Playback:** every adhkar entry has a self-hosted MP3 (`public/audio/dhikr/`). The hero and each card get a play/pause control; one shared audio element enforces single playback and resets on end/error.
- **Content:** the Alhamdulillah, Astaghfirullah and La hawla entries now use the recorded complete adhkar (waking, istighfar with tawbah, leaving-home dua), with the matching sources (Bukhari 6314, Muslim 2702, Abu Dawud 5095). The other four keep their short form.
- **Provenance:** `docs/DHIKR-AUDIO.md` records the upstream dataset, reciter and file mapping. Audio stays local, so no new CSP media host is needed.
- **Tests:** content tests assert every item points at an existing file; the smoke test starts playback and asserts the audio source.
- **Verification:** 958 unit tests; lint/typecheck 0; build `0WIDauXwU2zx_SpFAvREQ`; Playwright **32/32**.

### 2026-12-03 — Admin-managed Dhikr library

- **Dynamic content:** added `DhikrContent` + `DhikrContentType`; the seven existing audio entries are migration seed data only. Admin CRUD now owns audio/video/read entries; public Audio/Video/Read tabs render API groups, counts and cards rather than hardcoded item lists. Types, languages, search fields, file formats and bounds live in `src/lib/dhikr-config.ts`.
- **Admin:** new Admin → Dhikr section with search/type/language/status filters, pagination, create/edit dialog, 50 MB audio/video upload, structured read fields, publish and sort controls, and delete confirmation.
- **Media:** durable local storage via `DHIKR_MEDIA_DIR` (optional Blob driver), extension-derived MIME, cleanup on replace/delete, and a Range-capable `/api/dhikr/media/:id` route. Seed static MP3s are protected from deletion; CSP allows the optional Blob host.
- **Search:** normalized `searchText` makes Arabic search diacritic-insensitive and Latin search case-insensitive; `/api/dhikr/library` returns grouped published results with an audio-only fallback when the DB is unavailable.
- **UX:** app Dhikr screen rebuilt with global search, language chips, Audio/Video/Read tabs, one-at-a-time audio plus a now-playing bar, video dialog and structured reading dialog; all five shell locales updated.
- **Verification:** 980 unit tests; lint/typecheck 0; build `I-Qr_-YiA54w1c41NH5I5`; Playwright **33/33**.

### 2026-12-05 — Dhikr collections, favorites, resume and player

- **Collections and curation:** added `DhikrCollection` with implicit many-to-many memberships, `DhikrContent.featured`/`featuredOrder`, and admin collection CRUD. The public library now returns collection chips/counts and a featured rail; the admin Dhikr screen gained Content/Collections tabs, collection filters, badges and a JSON featured toggle (`PATCH /api/admin/dhikr/:id`).
- **Favorites and continue listening:** new owner-scoped `DhikrFavorite` and `DhikrProgress` tables plus `/api/dhikr/favorites` and `/api/dhikr/progress`. Anonymous use stays in a local zustand store (`noor-dhikr-user`); signed-in users reconcile local state with the account using pending-delete tombstones and last-write-wins progress. `/api/claim` moves anonymous rows on sign-in.
- **Player:** extracted `use-dhikr-player`, added queue/next/previous, repeat off/one/all, autoplay next, playback rate, seek/scrub, start over, sleep timer (minutes or end of track), resume positions, video resume and Media Session lock-screen metadata/actions.
- **UI:** Dhikr cards now expose favorite hearts, collection/featured badges and resume hints; the screen adds collection chips, a favorites filter, Featured/Continue/Favorites rails and a full player bar. All five shell locales gained the new keys.
- **Verification:** 1023 unit tests; lint/typecheck 0; build `gb55WOTf9-7IJ57Ub1xzv`; Playwright **36/36**; coverage statements 82.7%, branches 77.51%, functions 80.26%, lines 85.11%; bundle 4304/4688 KiB; 5 required indexes present.

### 2026-12-05 — Medium hardening: Sentry privacy, schema drift and website i18n parity

- **Sentry replay:** removed the `maskAllText: false` / `blockAllMedia: false` overrides so a future DSN cannot start recording account or content data; session replay remains opt-in and defaults to 0.
- **Schema drift gate:** added `npm run db:check-schema` (`prisma migrate diff --from-config-datasource --to-schema --exit-code`) and wired it into the CI test job after `migrate deploy` and the index assertion.
- **Website i18n:** added a Vitest leaf-key parity test for `src/messages/{en,ru,ar}.json` and removed the unused Arabic-only `home.hero.openApp` key.
- **Verification:** 1024 unit tests; lint/typecheck 0; build `6J5Q5rb787dHWWdOR4Vcr`; Playwright **36/36**; bundle 4304/4688 KiB; schema drift check reports no difference.

### 2026-12-05 — Dhikr offline library and media downloads

- **Offline library:** service worker `noor-v1.6.1` snapshots the public `/api/dhikr/library` response in `dhikr-library-v1` and deliberately caches the public Dhikr page navigation despite its global `no-store`, so the screen remains browsable offline after a visit. Favorites/progress remain owner-scoped and separate.
- **Offline media:** admin-uploaded audio/video cards get a download control. Files are stored in the page-owned `dhikr-media-v1` Cache API bucket and served cache-first by the service worker; the same control removes the download. Bundled seed MP3s need no download.
- **Cache correctness:** managed media URLs now include `?v=<updatedAt>`, so replacing an admin file invalidates browser and offline caches for the old version. Download failures/quota errors surface as toasts; `navigator.storage.persist()` is requested on download.
- **Verification:** 1028 unit tests; lint/typecheck 0; build `SiVhF4X2_YTo04KtiW6kj`; Playwright **36/36**; bundle budget OK. Production-service-worker tests confirmed cached media playback with the media network blocked and a full offline reload rendering all seven Dhikr cards.

### 2026-12-05 — Dhikr keyboard/focus gate

- Added `e2e/dhikr-keyboard.spec.ts`, covering arrow-key tabs, language chips, favorite heart, seek slider, repeat menu, sleep-timer popover focus restoration, and an axe scan with the player open.
- The test waits for media metadata before keyboard seeking, avoiding a production-build race where seeking was ignored before duration was known.
- **Verification:** 1028 unit tests; lint/typecheck 0; build `y7InOEF2Y-TlIABPsJAa_`; Playwright **37/37**; bundle budget OK.

### 2026-12-06 — API route contract coverage completed

- Added direct contract tests for the three remaining route files:
  - admin logout clears the HttpOnly `noor_admin_session` cookie;
  - `analytics-enabled` returns the opt-in state with a short public CDN cache and fails closed;
  - the NextAuth catch-all exports the same handler for GET and POST.
- An inventory check now shows **68/68 API route files** imported by at least one test.
- **Verification:** 1032 unit tests; lint/typecheck 0; build `QfiNR5h7SD1WQrYLf-GxG`; Playwright **37/37**; bundle budget OK.

### 2026-12-06 — Dependency advisory cleanup

- Added a root `effect@3.22.1` override for Prisma's config tooling, clearing the three high-severity ReDoS advisories that remained in `npm audit --omit=dev`.
- Verified `prisma generate`, `db:check-schema`, lint/typecheck/tests, production build and E2E with the override.
- **Verification:** `npm audit --omit=dev` reports **0 vulnerabilities**; 1032 unit tests; build `Z85ZW57V8y40DDrDcc8p4`; Playwright **37/37**; bundle budget OK.

### 2026-12-06 — Locale manifest alignment

- Removed the unreachable website catalogs `src/messages/{az,ka,tr}.json` and the one-off `scripts/i18n-fill-missing.mjs`.
- Added `locale-manifest.test.ts`: website message files must exactly match `routing.locales` (`en/ru/ar`), and app-shell dictionaries must exactly match `LOCALES` (`en/az/tr/ka/ru`).
- The website and app-shell locale sets remain intentionally different; each system now has one enforced manifest so neither can drift silently.
- **Verification:** 1034 unit tests; lint/typecheck 0; build `QsYrRQAbLsbOjZCm3ceQs`; Playwright **37/37**; bundle budget OK.

### 2026-12-06 — Large-asset caching and budgets

- Added Next/Vercel cache policies: books/icons immutable for a year, audio/galaxy/screenshots with a one-week max-age plus stale-while-revalidate, PDF worker for 30 days, `offline.html` for 5 minutes, and `sw.js` explicitly no-store with `Service-Worker-Allowed: /`.
- Added `npm run check:assets` with budgets for books (48 MiB), ZIP (40 MiB), audio (10 MiB), galaxy/screenshots (5 MiB), icons/PDF worker (2 MiB); wired into the CI lint job.
- Documented the rationale and future object-storage path in `docs/ASSET-STRATEGY.md`.
- **Verification:** 1034 unit tests; lint/typecheck 0; build `GR-QAF8FycRDpz2WYgdNQ`; Playwright **37/37**; asset budgets pass; production headers verified for audio, PDF, icon and service worker.

### 2026-12-06 — Low-priority DX and documentation cleanup

- Added `npm run build:clean`: refuses while port 3000 is occupied, clears `.next`, then runs the production build. Closes the remaining OPS-01 follow-up.
- Updated the README scripts table with `build:clean`, `check:assets` and `db:check-schema`.
- Corrected stale roadmap statements about sync, Lighthouse and the historical top-actions snapshot.
- **Verification:** 1034 unit tests; lint/typecheck 0; clean build `C5wC4SedeZ0fQcwoXRrUS`; Playwright **37/37**.

### 2026-12-06 — Auth timing padding

- Added `src/lib/auth-timing.ts`: forgot-password and verification-resend responses share a 400–600 ms jittered floor, narrowing the unknown-email vs token/email timing gap.
- Added unit tests for the delay floor/jitter and documented the residual provider-latency limitation. Registration still returns an explicit conflict for an existing verified account by design.
- **Verification:** 1037 unit tests; lint/typecheck 0; build `e_yUJiJdNJCPt4jr61ihP`; Playwright **37/37**.

### 2026-12-06 — Component tests for Dhikr download control

- Extended the Vitest include to `.test.tsx` and added React Testing Library coverage for `DhikrDownloadButton`: download, remove, failure toast/idle recovery and the null render for bundled seed media.
- **Verification:** 1040 unit tests; lint/typecheck 0; build `xGZX1Jc-wlfNhzwdbA9dk`; Playwright **37/37**.

### 2026-12-06 — Patch-level dependency refresh

- Ran `npm update`: 15 added, 18 removed and 75 changed packages within existing semver ranges; the `effect@3.22.1` override remains in force.
- `npm audit --omit=dev` and the runtime audit report **0 vulnerabilities**. Only ADR-gated majors remain outdated: `@types/node`, `framer-motion`, `prisma` (8 RC) and `typescript` (7 unsupported by typescript-eslint).
- **Verification:** 1040 unit tests; lint/typecheck 0; Prisma generate and schema check clean; build `XFIvE_-kNPnnt3v2NLDMz`; Playwright **37/37**; bundle and asset budgets pass.

### 2026-12-06 — Architecture documentation refresh

- Updated `public/ARCHITECTURE.md` for the current system: 68 API routes, 27 Prisma models, the Dhikr content/collection/favorite/progress models, admin/public Dhikr endpoints, `DhikrView` and the Dhikr hooks, owner-scoped anonymous storage, and the `noor-v1.6.1` service worker with `dhikr-library-v1`/`dhikr-media-v1` offline caches.
- Removed stale tasbeeh-counter and pre-library references.
- Documentation-only change; no runtime or build impact.

### 2026-12-06 — Remove dead Dhikr-session sync code

- Removed the unused `useLocalDhikr` hook, `src/lib/dhikr-sync.ts` and their 18 tests (678 lines total). The legacy `/api/dhikr` session route and `DhikrSession` model remain for compatibility; nothing in the app imports the removed code.
- **Verification:** 1022 unit tests; lint/typecheck 0; build `0fkY3gZKSCpY6LDuzAKMX`; Playwright **37/37**; coverage statements 82.87%, branches 77.48%, functions 80.66%, lines 85.34%.

### 2026-12-06 — README/AGENTS refresh and branch cleanup

- README now describes the Dhikr library (not the removed counter), splits website/app-shell locales correctly, refreshes the test count and CI gates, and fixes the TypeScript/“tajweed” copy.
- AGENTS documents `npm run build:clean` as the Windows-safe dev/build path.
- Deleted the 28 merged local feature branches; only `main` remains locally. Remote merged branches were left in place.
- Documentation/housekeeping only; no runtime impact.

### 2026-12-06 — PWA rotation and native window frame

- Removed `orientation: 'portrait-primary'` from the generated manifest, so installed PWAs follow the device rotation setting instead of being locked to portrait.
- Removed `display_override: ['window-controls-overlay', 'standalone']`: WCO had hidden the native Windows title bar and the app defined no `app-region` drag area, leaving the installed window impossible to move. `display: standalone` now restores a native, draggable frame.
- Bumped the service worker to `noor-v1.6.2`; `/manifest.json` is network-first with a precached offline fallback, and the route/Vercel/Caddy cache policy changed from one hour to `no-cache`.
- `isStandalone()` now recognises `standalone`, `window-controls-overlay` and `minimal-ui` (not browser F11 fullscreen), so existing WCO installs and future modes are treated as installed apps.
- Added manifest unit assertions, installed-mode unit tests and `e2e/pwa.spec.ts` (manifest locale/rotation/window fields plus a portrait-to-landscape reflow check).
- **Verification:** 1029 unit tests; coverage 82.95/77.55/80.79/85.42 (floors 78/73/73/80); lint/typecheck 0; build `DednQbPXoW4w3KHR-RQd3`; Playwright **40/40**.

### 2026-12-06 — Safe-area and landscape pass

- Enabled `viewportFit: 'cover'` and added safe-area utilities. The Noor shell and Quran shell inset the top/left/right edges, bottom navs consume the bottom inset, document pages inset all four sides, and the account/admin/auth/legal/landing/content shells use the shared classes.
- Fixed floating UI offsets for the install banner, offline pill, Quran mini-player, audio player, reader action, dev-tools menu, feedback widget, and landing scroll-to-top so they clear the home indicator and landscape notches.
- Reworked the Quran Download Center from a fixed inner scroll pane to a whole-panel scroll with a sticky tab bar. The old `100vh - 340px`/300px-minimum pane left zero usable height in phone landscape.
- Replaced `h-screen`/remaining dialog `vh` limits with `dvh`-aware sizing, including the admin shell and video/read/download dialogs.
- Added a landscape Download Center E2E check and a `viewport-fit=cover` assertion to the PWA spec.
- **Verification:** 1029 unit tests; coverage 82.95/77.55/80.79/85.42 (floors 78/73/73/80); lint/typecheck 0; build `8ympl2VpREGR9zi4WhT4R`; Playwright **41/41**.

### 2026-12-06 — Landscape bottom-nav compaction

- In short landscape viewports (`orientation: landscape` and `max-height: 520px`) both the Noor and Quran bottom navs hide their labels visually, reclaiming the label row while keeping the icon targets at 44px.
- Added explicit `aria-label` names to both navs so icon-only buttons remain announced correctly; the labels stay in the DOM using a clipped screen-reader-only style.
- Added an E2E check that both navs stay under 50px tall in phone landscape while `Settings` and `More` remain accessible.
- **Verification:** 1029 unit tests; coverage 82.95/77.55/80.79/85.42 (floors 78/73/73/80); lint/typecheck 0; build `tdKoDt9ZI3PB9Tf2Hn8kI`; Playwright **42/42**.

### 2026-12-06 — Qibla landscape layout

- On short landscape viewports the Qibla view now uses a two-column layout: a 14rem compass on the left, status/readouts on the right, and a full-width header above them.
- Scaled the compass label/marker/tick radii with its smaller landscape size; portrait and desktop layouts are unchanged.
- Added a landscape E2E check that the compass is at most 240px wide, sits beside the details column, and does not overflow the viewport.
- **Verification:** 1029 unit tests; coverage 82.95/77.55/80.79/85.42 (floors 78/73/73/80); lint/typecheck 0; build `3O9wnh58a_TxGZt033lGb`; Playwright **43/43**.

### 2026-12-06 — Admin mobile drawer cleanup

- Removed the mobile overlay/aside and `mobileOpen` prop from `AdminSidebar`; the component now renders either the desktop aside or, with `inline`, only its navigation content.
- The admin `Sheet` now renders exactly one navigation surface inside its own overlay/focus trap. Selecting a section or Back closes the drawer; the Sheet's native close button handles dismissal.
- Added a phone-width E2E test that the drawer contains one navigation, shows a Close control, and closes after selecting Media.
- **Verification:** 1029 unit tests; coverage 82.95/77.55/80.79/85.42 (floors 78/73/73/80); lint/typecheck 0; build `AM4yN7Zmx2wx41rs6DWn_`; Playwright **44/44**.

### 2026-12-06 — Mobile touch-target pass

- Added a `touch-target` utility that enforces 44×44px minimum hit areas below the 1024px app breakpoint.
- Applied it to compact prayer-time notices/refresh, Qibla location/compass actions, calendar month controls, Dhikr filters/cards/player/downloads, settings download/selects, Quran header controls, language switching, and ebook/note actions.
- Added accessible names to previously icon-only ebook download and note-delete controls.
- Added an E2E check that representative mobile controls measure at least 44×44px.
- **Verification:** 1029 unit tests; coverage 82.95/77.55/80.79/85.42 (floors 78/73/73/80); lint/typecheck 0; build `96jfC-j9qibIwk-QiR7ZI`; Playwright **45/45**.

### 2026-12-06 — Install prompt localization

- Moved `InstallPrompt` out of the unlocalized root layout and into `[locale]/layout`, inside `NextIntlClientProvider`.
- Replaced every hardcoded banner/dialog string with `pwa.*` catalog keys: install/dismiss labels, iOS and desktop instructions, step titles/bodies, and confirmation.
- Expanded the pwa catalogs in English, Russian, and Arabic; Russian previously had an untranslated pwa namespace.
- Added an E2E test that loads `/ru`, adopts a captured install prompt, and asserts the Russian banner and manual-instructions dialog.
- **Verification:** 1029 unit tests; coverage 82.95/77.55/80.79/85.42 (floors 78/73/73/80); lint/typecheck 0; build `kUWMcnWZKXWmsrkw_xEkI`; Playwright **46/46**.

### 2026-12-06 — Dhikr returns to the navigation

- `APP_ROUTES` now marks Dhikr `inNav: true` and orders it after Library, so it appears in both the mobile bottom nav and desktop sidebar alongside Qibla and Calendar.
- Removed the old active-state special case that highlighted Settings whenever Dhikr was open; the Dhikr tab now owns its active state.
- The Settings Dhikr shortcut remains as a second entry point.
- Updated the navigation unit test and smoke test to cover the direct Dhikr tab and the retained Settings shortcut.
- **Verification:** 1029 unit tests; coverage 82.95/77.55/80.79/85.42 (floors 78/73/73/80); lint/typecheck 0; build `y5DNf21xSAIAU5HYi2Nod`; Playwright **46/46**.

### 2026-12-06 — Remove static Dhikr content

- Deleted the bundled `SEED_DHIKR_ITEMS` catalogue, the audio-only fallback, and the fallback notice. The public library now renders only admin-managed database rows.
- `/api/dhikr/library` now returns `503` when the database is unavailable or the query fails, instead of serving static audio; the UI shows its normal error/empty state.
- Added migration `20261206180000_remove_dhikr_seed_content` to delete the original seven `seedKey` rows from existing databases. The bundled `/audio/dhikr/*.mp3` files remain as reusable assets.
- The E2E database now creates a single `SubhanAllah` fixture after migrations, so the admin/public specs no longer depend on production seed data.
- Removed the duplicate seed/fallback unit tests and added API coverage for the 503 paths; refreshed Dhikr admin/audio/asset docs.
- **Verification:** 1025 unit tests; coverage 82.95/77.55/80.79/85.42 (floors 78/73/73/80); lint/typecheck 0; build `wnZi5kUmwyJNhNk9rgspZ`; Playwright **46/46**.

### 2026-12-06 — Public Dhikr filter panels

- Replaced the language chips, collection chips and Audio/Video/Read tabs with one horizontally scrolling filter bar: Language, Type and Category dropdown panels (Radix radio menus), plus Favorites/Featured toggles, a Clear control and a live result count.
- Language and Category refetch `/api/dhikr/library`; Type, Favorites and Featured filter the already-fetched groups client-side through `src/lib/dhikr-filters.ts`. Results render as grouped type sections, and rails, counts and empty states respect the active filters.
- Collections are surfaced publicly as “Categories”; no schema or API change was needed. Added the `dhikr.*` filter keys to all five app locales with parity preserved.
- Added a text/English `Test Dua` E2E fixture so type and language filters are observable, added `e2e/dhikr-filters.spec.ts`, and rewrote the smoke, keyboard, sync and admin-collection expectations for the filter bar (including dropdown arrow/Escape/focus-return coverage).
- **Verification:** 1029 unit tests; coverage 83.01/77.60/80.96/85.48 (floors 78/73/73/80); lint/typecheck 0; build `vW658fI__H_USZURKnMZi`; Playwright **50/50**.

### 2026-12-06 — Default Dhikr categories

- Migration `20261206200000_seed_dhikr_categories` installs 13 admin-editable categories (General, Quran Studies, Hadith, Aqeedah, Fiqh, Tafsir, Seerah, Islamic History, Dua & Dhikr, Marriage & Family, Children, Spirituality, Arabic Language) as `DhikrCollection` rows with stable `seed-cat-*` ids and sort order. Existing collections with the same normalized name are left untouched.
- The public library response now includes empty collections with count 0, so the Category filter lists every category; selecting an empty one shows the existing collection empty state.
- E2E preserves the seeded categories (`prepare-db` clears only non-seed collections) and covers the full category list, selection and reset in `dhikr-filters.spec.ts`.
- **Verification:** 1029 unit tests; coverage 83.01/77.60/80.96/85.48 (floors 78/73/73/80); lint/typecheck 0; build `mWZHHntegXsVXfNWxepde`; Playwright **51/51**.

### 2026-12-07 — Quran reader loading experience

- Replaced the gold `bg-accent` ayah bars with a neutral, ayah-shaped skeleton (muted theme colors, no duplicate bismillah or ornament placeholders) that appears only after 150 ms, so cache-warm and fast loads never flash.
- Extracted the surah loader into `src/hooks/use-surah-data.ts`: IndexedDB-first, shape-validates cached and network payloads, links the React Query abort signal to a 20 s timeout, retries only transient failures, uses `networkMode: 'always'` for the offline IndexedDB path, and keeps previous data only for translation changes on the same surah. Prefetches the target surah from the list, next/previous, swipe and jump actions.
- Hoisted the browser QueryClient to a singleton so leaving the Quran section and returning keeps surahs cached; server renders still get a fresh client.
- The reader now keeps loaded content when a background refresh fails (non-blocking notice), no longer gates content on tajweed loading, and resets scroll on surah change. Loading/error/refresh text is localized in all five app locales.
- The surah-detail API validates upstream bodies (`code: 200` + non-empty ayahs), uses `cache: 'no-store'` with an 8 s timeout, never caches partial translations, ignores previously poisoned cached payloads, and maps failures to 404/502. The service worker is bumped to `noor-v1.7.0` so activation purges stale API caches.
- Tests: new `use-surah-data` and load-state unit tests, extended API route tests, and `e2e/quran-reader.spec.ts` covering the loading state, surah switching/scroll reset and cross-route cache retention.
- **Verification:** 1044 unit tests; coverage 82.99/77.53/81.18/85.48 (floors 78/73/73/80); lint/typecheck 0; build `63Hvm7l8e-120K_8IjIrp`; Playwright **54/54**.

### 2026-12-07 — Dynamic Library (ebooks)

- Deleted the 18-book static catalogue, `ensureCuratedEbooks`, the persistent seed marker and every static fallback in the public catalog, stream and download routes. The 18 existing DB rows and the bundled PDFs remain.
- `/api/ebooks` is DB-only: it validates `search`, `category`, `language`, `sort` and `limit`/`offset`, runs parallel count/list/facet/featured queries, returns category and language facets with counts plus `total`/`hasMore`, and returns 503 instead of static content when the DB is unavailable.
- Rewrote the public Library around `useInfiniteQuery` (`use-ebook-library`): debounced server search, category/language chips from DB facets, Newest/Title/Most-downloaded sorting, clear filters, load more, a featured rail independent of pagination, real loading/error/empty states, cover URLs, localized dates, and downloads through `/api/ebooks/[id]/download`.
- Admin: categories are free text with DB-derived suggestions; languages use the canonical `BOOK_LANGUAGES` list; admin GET returns `{ebooks,categories}`; uploads default to `en`.
- Added `ebook-catalog` helpers/tests, rewrote the API/seed/stream tests, added 26 deterministic E2E fixtures and `e2e/ebooks-library.spec.ts`, and updated the architecture, audit, asset, deploy and seed docs.
- **Verification:** 1049 unit tests; coverage 83.35/77.64/81.65/85.81 (floors 78/73/73/80); lint/typecheck 0; build `mMblWapCVUEyvzLwiRZRD`; Playwright **57/57**.

### 2026-12-07 — Library filter panels

- Replaced the Library's category and language chip rows with the same foldable dropdown panels used on the Dhikr page. Extracted the shared `FilterMenu` into `src/components/noor/filter-menu.tsx` (both features use it) and added `LibraryFilterBar`.
- Category and language options now show the selected trigger label, counts and language flags; a selected value stays visible with count 0 if it drops out of the facets. Search, sort, Clear filters and load-more behavior are unchanged.
- Added `books.filters/categoryFilter/allCategories/languageFilter/allLanguages` to all five app locales and updated the Library E2E spec to drive the menus.
- Gave the Library view its own padded, scrollable container, fixing the title touching the left edge on phones and allowing the card grid to scroll under the bottom navigation.
- **Verification:** 1049 unit tests; coverage 83.35/77.64/81.65/85.81 (floors 78/73/73/80); lint/typecheck 0; build `hZJdaM34f6ObrprBxxJaS`; Playwright **58/58**.

### 2026-12-09 — Admin Library upgrades

- `GET /api/admin/ebooks` now supports server-side `search`, `category` and `language` filters plus `limit`/`offset` pagination, and returns `{ebooks,categories,languages,total,hasMore,stats}`. Stats (total books, total size, featured, categories) cover the whole catalog, and the route returns 503 rather than an empty list when the DB is unavailable.
- The admin Books screen uses the debounced server query with a language filter, Previous/Next pagination, accurate stats and a loading indicator; row actions gained accessible labels.
- Added an optional cover-image URL field to create and edit. `https://` URLs and site-relative paths are accepted; protocol-relative, `data:` and `javascript:` values are rejected.
- New `e2e/admin-library.spec.ts` drives search/filter/pagination/cover editing using a signed admin cookie + persisted auth flag, so it does not consume the 5/min admin login limiter. API tests cover filters, pagination, stats and cover validation.
- **Verification:** 1052 unit tests; coverage 83.36/77.73/81.69/85.83 (floors 78/73/73/80); lint/typecheck 0; build `MkItVOH0x0QXJBtWogx0n`; Playwright **60/60**.

### 2026-12-09 — Quran playback, downloads and cache reliability

- Centralized playback reset in `useQuranStore.setCurrentSurah`: a surah change now clears per-surah text, playback flags, the repeat counter and any pending jump in the same store update; `resetPlayback()` serves unmount/account reset. `AudioPlayer` stays mounted in the reader (the `key={currentSurah}` remount is gone) so its surah-change effect runs, and unmounting resets playback state. Redundant `setCurrentSurahData(null)`/`setTranslationData(null)` calls were removed from every navigation entry point, so a same-surah jump no longer wipes live data.
- Downloads are honest end to end. `translation-cache.downloadTranslation`, `audio-cache.downloadSurahAudio` and `downloadFullQuranAudio` accept the caller's `AbortSignal`, pass it through every fetch, emit a final `isDownloading: false` progress event, verify the actual cached records before reporting success, and throw `AbortError`/`DownloadIncompleteError` for cancellation and partial sources. Download Center, the reader's audio player and Settings show cancelled/partial-count toasts instead of success, and the preview request now uses an abort controller plus request id so a stale response cannot overwrite a newer preview.
- Translation cache: the 500-record cap (which could not hold 5 translations + Arabic = 684) is now 912, with a 90-day TTL and whole-edition eviction — partial editions first, the in-flight edition protected, and any edition that loses a record loses its "fully downloaded" marker. Pre-scan/verification read keys only, and the expensive eviction scan is amortized (over cap or every 32 writes, one shared in-flight run).
- Deterministic jump-to-ayah: `pendingScrollAyah` replaces the fixed 1.5 s `setTimeout` navigation in bookmarks, collections, Juz and search; the reader consumes the target after content loads (rAF), scrolls it to center and sets last-read, in both reading modes. Fixed the audio player's literal `${...}` download-button class string.
- New tests: Quran-store reset suite, translation-cache abort/partial/eviction/TTL cases, audio-cache abort/partial/signal-path cases, `e2e/quran-reader.spec.ts` playback-reset and gated bookmark-jump cases, and `e2e/quran-downloads.spec.ts` (cancel shows the cancelled toast, never success). Architecture §9 documents both caches.
- **Verification:** 1066 unit tests; coverage 83.71/77.89/81.88/86.11 (floors 78/73/73/80); lint/typecheck 0; build `HJbJ4Cv6HXOZMzMa1SjAp`; Playwright **63/63**, with the six Quran specs re-run green on the final build.

### 2026-12-09 — Word-by-word via quran.com + full-surah reciter streaming

- Word-by-word now proxies quran.com v4 (`verses/by_chapter`, 50 verses per page, remaining pages fetched in parallel) through `/api/quran/wordbyword/[id]`: surah 1-114 validation, languages normalized to the six that have real word translations (`en/ur/tr/id/bn/fa`), detection of the language quran.com actually returned (`fallbackToEnglish`), 24h KV + CDN caching, 120/min/IP, 499 on client abort and 502 on upstream/empty payloads.
- Replaced the legacy edition picker (`en.word`, `fr.hamidullah`, `az.*`, …) with language codes, added the Persian flag, and migrated persisted store data v2→v3: legacy ids map to supported codes, and languages without a real word translation migrate to English.
- The reader renders Arabic, translation and transliteration per word (`dir="auto"`), and now discloses an English fallback with a localized notice instead of silently showing English; a failed word-by-word request shows an inline error with retry.
- Full-surah reciters: a shared `surah-audio-url` validator (https, exactly one `{surah}`, no credentials/custom port/fragment, host allowlist including archive.org storage nodes and Vercel Blob) is used by the admin schema and the public catalog; invalid stored templates are omitted. The new `/api/quran/audio/surah/[reciter]/[surah]` streams Range audio through a manual ≤3-hop redirect chain with a per-hop allowlist, serves only `audio/*`, and is limited to 30/min/IP with a 1h CDN cache.
- `getPublicReciters()` centralizes the DB/static catalog and its cache key (bumped to v3). The player uses the same-origin full-surah route without the old per-ayah cache fallback; the Download Center and reader hide download controls for streaming/unknown reciters and show a localized streaming-only note, and `audio-cache` throws `AudioNotDownloadableError` for them.
- Tests: word mapping/language/fallback units, template and redirect validation, word-by-word and surah-audio route suites (pagination, Range, 400/404/429/499/502), admin/public catalog template validation, audio-cache non-downloadable cases, store migration and an E2E word-by-word fallback render. The architecture API table documents the new upstream and route.
- **Verification:** 1105 unit tests; coverage 84.16/78.49/82.22/86.56 (floors 78/73/73/80); lint/typecheck 0; build `j2T2EPVtIsX75Dzo57Crv`; Playwright **64/64**.

### 2026-12-09 — Auto-merge deploy pipeline

- Root cause: the merge gate merges with `GITHUB_TOKEN`, which emits no push event, while `deploy-hostinger.yml` only reacted to push-triggered CI `workflow_run`s. Every auto-merged PR since 2026-12-03 was therefore undeployed. A second, larger issue: no `VPS_*` secrets exist, so all past deploy runs skipped the SSH step and still reported success.
- `merge-gate.yml` now carries `actions: write`, resolves the merge-commit SHA after merging, and dispatches `deploy-hostinger.yml` at that exact SHA (`workflow_dispatch` is exempt from GitHub's no-cascade rule).
- `deploy-hostinger.yml` accepts an optional 40-character `sha` dispatch input, validates that it is contained in `main` through the compare API, and uses it for `DEPLOY_SHA`. Missing `VPS_HOST`/`VPS_APP_DIR` now fails the job with an actionable error instead of silently skipping the deploy.
- Added a workflow tripwire test that fails if the dispatch wiring, SHA validation or fail-loud guard is removed; updated the deploy runbook and architecture notes.
- **Blocker:** the repository and `production` environment currently have no `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY` or `VPS_APP_DIR` secrets. The first deployment after this change will fail (correctly) until those are added; the backfill dispatch is pending them.
- **Verification:** 1109 unit tests; coverage 84.16/78.49/82.22/86.56 (floors 78/73/73/80); lint/typecheck 0; both workflow files parse; CI validates them on the PR.

### 2026-12-09 — Self-hosted correctness (uploads + Caddy)

- Caddy no longer overrides `/api/quran/surah/*` with a 7-day browser cache, and its dead `/api/quran/everyayah/*` matcher is gone. API `Cache-Control` now passes through from the routes (surah 30 min, word-by-word 24 h, per-ayah audio 7 d immutable, full-surah 1 h + SWR); static/icon/service-worker/manifest policies are unchanged.
- Uploaded media is served dynamically. Next indexes `public/` only at server boot, so files written afterwards used to 404. New `app/{uploads,media,images,covers,books}/[...path]` routes stream from the same folders with path containment, immutable caching and single-range support.
- Deploys persist runtime data. `standalone/public/{uploads,media,images,covers,books}` and `standalone/.data/dhikr-media` are migrated into `$APP_DIR/persistent/{public,data}`, seeded with build-shipped files without clobbering uploads, and symlinked into each release; deletes remove the persistent file, so nothing resurrects. Backup commands now target `persistent/public` and `persistent/data`.
- Added file-serving unit tests (containment, hidden files, directories, MIME, Range) and Caddy/deploy configuration tripwires. Verified on the production standalone server: a file created **after** startup served through `/uploads/...` returned 200 with the right body, and a bundled PDF through `/books/...` returned 206 for a Range request.
- **Verification:** 1120 unit tests; coverage 84.23/78.60/82.21/86.62 (floors 78/73/73/80); lint/typecheck 0; build `E3xR47dFRo2vyJ42QAAOp`; Playwright **64/64**.

### 2026-12-09 — Email delivery diagnostics (Resend)

- Added pure `email-config` helpers for sender parsing, `@resend.dev` testing-sender detection and Resend's testing-mode rejection message.
- `sendEmail` now maps testing-mode failures to a distinct `testing_mode` code (separate from generic provider rejection and network failures), preserving the provider text for logs.
- Production and development env validation warn — without aborting the app — when `EMAIL_FROM` uses Resend's testing sender. The admin stats API exposes non-sensitive `emailConfigured`/`emailTestingSender` flags, and the dashboard shows a red banner when email is unconfigured and an amber banner when only the Resend account owner can receive mail. The stale "Next.js 15" system-info label is corrected.
- `.env.example` and the deploy runbook now explicitly forbid `onboarding@resend.dev` in production and point to domain verification.
- **Verification:** 1133 unit tests; coverage 84.42/78.95/82.40/86.80 (floors 78/73/73/80); lint/typecheck 0; build `EcLDDMx9yIi_qsVyLY_ei`; Playwright **64/64**.

### 2026-12-09 — rememberMe session lifetime

- Root cause: `session.maxAge` was statically 7 days, so NextAuth re-signed the JWT with a 7-day expiry for every login. The 30-day DB `UserSession` row created for "remember me" was unreachable — those users were signed out after 7 days anyway.
- Raised the JWT ceiling to 30 days and kept the DB row authoritative: the `jwt` callback already returns `null` for a missing, revoked or expired row, so default sessions still end at 7 days while remember-me sessions now reach 30. Architecture session docs and the known-quirks entry were updated.
- **Verification:** 1134 unit tests; coverage 84.42/78.95/82.40/86.80 (floors 78/73/73/80); lint/typecheck 0; build `OCI52OzjdS9R_6w_Aibjb`; Playwright **64/64**.

### 2026-12-09 — OAuth email attestation

- GitHub logins no longer trust the public profile email. `signIn` resolves `https://api.github.com/user/emails` with the OAuth token, accepts only `verified` entries (preferring the address NextAuth chose, then the primary verified one), and fails closed when none exists. The fabricated `<login>@github.local` fallback and the phantom `profile.verified` check (always false) are gone.
- Google logins require `email_verified`; unverified provider emails are rejected before any DB lookup or account linking, closing the pre-hijacking path where an unverified provider address could claim an existing verified account. Emails are lowercased before the unique lookup.
- OAuth users with an attested email are created/linked with `emailVerified`, so GitHub users no longer start unverified.
- The login page maps `?error=AccessDenied` to a localized, actionable message (en/ru/ar).
- Tests cover verified-email resolution (preferred/primary/first, unverified ignored, fail-closed), GitHub/Google sign-in rejection and linking, and the E2E AccessDenied message.
- **Verification:** 1142 unit tests; coverage 84.46/79.00/82.51/86.83 (floors 78/73/73/80); lint/typecheck 0; build `ZS4vZPmvVXiWMOfODawx0`; Playwright **65/65**.

### 2026-12-09 — Admin auth UX (session probe)

- Added `GET /api/admin/auth`: a no-store `{authenticated}` probe using the same HMAC cookie/Bearer verification as every admin route.
- `AdminPanel` verifies the persisted `noor-admin-auth` flag on mount (including late persistence hydration and fresh logins). A missing/expired cookie or rotated `ADMIN_TOKEN_VERSION` now returns the login screen instead of flashing the dashboard and only discovering the dead session on the first query 401. The existing QueryCache/MutationCache 401 fallback remains.
- Tests cover the probe (anonymous, authenticated, `no-store`) and an E2E case that seeds a stale local flag with no cookie, asserting the flag clears and the login form renders.
- **Verification:** 1143 unit tests; coverage 84.46/79.00/82.53/86.84 (floors 78/73/73/80); lint/typecheck 0; build `GAtEq6OLWcvRiOLVpPzHn`; Playwright **66/66**.

### 2026-12-09 — Documentation drift refresh

- README/architecture now match the installed stack: Next.js 16.5.0 (`next ^16.4.5`), React 19.3.1, next-intl 4.16.3, 69 API routes, service worker `noor-v1.7.0`, and a current test-count phrasing.
- Corrected the `build:clean` description (it refuses while :3000 is occupied rather than stopping the dev server).
- Removed the fixed `quran/surah/[id]` validation quirk and documented Resend testing-mode detection; updated the admin auth API row (GET session probe + POST login) and the eight-section admin registry.
- **Verification:** docs-only change; lint/typecheck/tests remain green; CI validates the build and asset freshness.

### 2026-12-09 — Audio-bundle global upstream semaphore (SEC-04)

- Closed the last non-deferred security mitigation: each bundle already capped its own upstream workers at 12, but rate limiting is per IP, so concurrent bundles multiplied upstream connections/body buffers without bound.
- New `src/lib/upstream-semaphore.ts`: a FIFO, abort-aware, idempotent-release counting semaphore. The bundle route now acquires a process-wide slot before opening each upstream stream and holds it until the frame is written; the wait is abortable (client gone / circuit open) and bounded at 10 s, after which the ayah is skipped and the client falls back to the per-ayah route.
- Tests cover immediate grants up to the limit, FIFO hand-off, queued-abort cleanup (no slot leak), already-aborted acquisition and repeated release; the existing frame-streaming tests still pass.
- **Verification:** 1149 unit tests (95 files); lint/typecheck 0; build `DRU9NT-MFPZuJvnDHzqW2`; Playwright 66/66; bundle/asset budgets pass.

### 2026-12-09 — Upload-storage readiness in /api/health

- `src/lib/storage.ts` already exposed `storageInfo()` explicitly for the health probe, but `/api/health` never called it. The probe now reports `storage: { driver, ready }` alongside database, cache and rate-limit state.
- `ok` remains database-gated on purpose: a blob driver selected without a token makes admin uploads return 503 but does not stop the app from serving, and a release rollback cannot repair the host's environment.
- Architecture and backend-audit docs updated; the health route tests assert the new field and keep the reconnaissance-free key set.

### 2026-12-09 — Reduced-motion preference honored globally

- The landing `Reveal` and both galaxy canvases already checked `prefers-reduced-motion`, but framer-motion's animations across the app shell, auth pages, admin panel and Quran reader still moved regardless of the OS setting.
- New `MotionProvider` wraps the root layout's children in `<MotionConfig reducedMotion="user">`: transform/layout animations are skipped and opacity crossfades remain. The root layout stays static (the provider is a client boundary, and no request APIs were added).
- A jsdom test asserts the provider supplies `reducedMotion: 'user'` to framer-motion's context and renders children.
- **Verification:** 1150 unit tests (96 files); lint/typecheck 0; build `3jfMV_o5C0xQVLUoMmn5g`; bundle total unchanged at 4325 KiB; Playwright 66/66.

### 2026-12-09 — Full-surah offline downloads

- Reciters with an admin `surahUrl` template were streaming-only: the Download Center and player showed a "streaming only" note and `audio-cache` rejected them.
- `downloadFullSurahAudio` now caches one MP3 per surah under the same `quran-audio-<reciter>` bucket, keyed by the same-origin `/api/quran/audio/surah/{reciter}/{surah}` URL. The response body is teed: one branch feeds `cache.put` while the other counts bytes for `Content-Length`-based progress, so large surahs are never buffered in memory. A declared-length mismatch or unreadable cache entry deletes the entry and raises `DownloadIncompleteError`; quota errors still map to `AudioStorageError`.
- `isSurahCached`, `getCachedSurahs`, `deleteSurahAudio` and the cache-size readout are full-surah aware; the player prefers a cached blob URL for offline playback, and the download button works in full-surah mode.
- Download Center: streaming reciters show a localized "one MP3 per surah" note (five app locales) plus the per-surah list with byte-based progress; size estimates are hidden where they would be wrong.
- Tests: success/progress/percent, cache queries and size, blob playback URL, truncation, upstream 502, cancellation, quota mapping, deletion, and the existing rejection by the per-ayah downloader.
- **Verification:** 1165 unit tests (98 files); lint/typecheck 0; build `FZk4VpMHVRuP3mgyVJQwb`; bundle 4332 KiB / 4688 KiB; Playwright 66/66.

### 2026-12-09 — Locale key-parity CI guard

- The Phase 5 exit metric ("locale key parity 100%") had no automated check — the earlier `common.subscribe` regression on RU/AR blog pages was only found manually.
- New `src/lib/__tests__/locale-parity.test.ts` flattens both catalog sets and requires every non-English catalogue to expose exactly the English key set: `src/messages/{ru,ar}.json` against `en.json`, and the four app-shell dictionaries (az/tr/ka/ru) against `en`. Both sets are already at exact parity, so this lands as a regression guard, not a data change.
- Runs in `npm test`, so CI enforces it with no workflow changes.
- **Verification:** 6 new assertions; lint/typecheck 0; 98 files / 1165 tests passed; CI runs the build/E2E gates (test-only change).

### 2026-12-09 — Translation-cache byte budget

- Closes the last deferred item from the accepted Quran plan: the 912-record cap could not bound IndexedDB growth, because 912 records of a footnote-heavy edition can run well past a complete Quran text.
- `evictTranslations` now enforces a 64 MiB total-byte budget alongside the entry cap and TTL, evicting whole editions in the same order (partial before complete, oldest first, in-flight edition protected). New records store their JSON payload size; pre-upgrade records fall back to a conservative 64 KiB estimate instead of re-serializing every payload during the background scan.
- Tests cover byte-only eviction while under the entry cap, partial-before-complete under byte pressure, and protection of the in-flight edition.
- **Verification:** 1168 unit tests (98 files); lint/typecheck 0; build `0nXlQlVyDlLCvNAyIhOfs`; bundle 4332 KiB / 4688 KiB; Playwright 66/66.

### 2026-12-09 — Reading plans (local-first)

- Phase 7 engagement: `src/data/reading-plans.ts` defines 30/60/90-day plans whose days are contiguous ayah slices derived from the surah table, so every plan covers all 6,236 ayahs exactly once. `nextPlanDay` returns the first incomplete day, tolerating out-of-order completions.
- The persisted Quran store now holds `readingPlan` (`planDays`, `startedAt`, `completedDays`) with `startReadingPlan` / `completeReadingPlanDay` / `endReadingPlan`; account resets clear it and the field is included in `partialize`.
- The home renders a Reading Plan card (hydration-safe, like the streak/goal): plan picker, Day X of Y, next portion, progress bar, Continue (sets the pending scroll target and opens the reader at the portion start) and Mark done. Eleven new keys in all five app locales.
- Verified in the running app: starting a 30-day plan persists and renders Day 1 (Al-Fatihah · Ayah 1 · 208 ayahs); Continue navigates to `/en/quran` at Al-Fatihah.
- Tests cover plan coverage/contiguity/boundaries, invalid days, next-day selection, store actions, account reset and persistence.
- **Verification:** 1181 unit tests (99 files); lint/typecheck 0; build `v_OjySWI0uKOo_QZSDxkX`; bundle 4339 KiB / 4688 KiB; Playwright 66/66.

### 2026-12-09 — Reading plan cross-device sync

- The plan model now carries `updatedAt` and an optional `endedAt`; ending a plan keeps the record (marked ended) instead of deleting it, so the end state can sync without resurrecting on another device.
- New `ReadingPlan` table (one row per user, cascade delete) with migration `20261209181935_reading_plan`; `GET/PUT /api/reading-plan` validates the plan with zod (days within the plan), requires a signed-in account, and is `NO_STORE` with a 60/min PUT limit.
- `mergeReadingPlans` merges on sign-in: a newer `startedAt` supersedes the old plan, while the same plan instance unions completed days and never un-ends. `use-reading-plan-sync` (mounted beside `useQuranSync`) pulls once per session, applies the merged value locally, pushes when the server is stale, and debounces later changes (failed uploads retry on the next change; local state stays authoritative).
- The home card treats an ended plan as inactive; choosing a new pace starts a fresh plan.
- Tests cover the merge rules (empty sides, union, end propagation, newer-plan-wins, invalid days), the API (auth, validation, upsert, ended plans, DB-unavailable) and the extended store actions; `db:check-schema` and `db:check-indexes` pass.
- **Verification:** 1205 unit tests (101 files); lint/typecheck 0; build `hf4LeKn_ik0WcWiSD_Dt1`; bundle 4342 KiB / 4688 KiB; Playwright 66/66.

### 2026-12-09 — Reading-plan E2E coverage

- New `e2e/reading-plans.spec.ts` drives the real home card: starting a 30-day plan renders Day 1 and the Al-Fatihah portion, the plan survives a reload through the persisted store, and Continue lands on `/en/quran`; the second test starts a 60-day plan, marks day 1 done (advances to Day 2) and ends the plan back to the picker.
- Each test runs in a fresh browser context, so no stored plan leaks between tests.
- **Verification:** full Playwright suite 68/68; lint/typecheck/tests unchanged; CI validates the build and ZIP freshness.

### 2026-12-09 — Web Push reminders: server foundation

- New `PushSubscription` table + migration `20261209185632_push_subscriptions`: one row per browser endpoint with its owner (user or signed anonymous device), location, IANA timezone, calculation method, quiet hours, enabled prayers, notification locale and the `lastSentDate`/`sentToday` dedupe state.
- `src/lib/push-scheduler.ts` is pure: it computes the subscription's local date and prayer times, returns prayers whose 10-minute window contains "now", and suppresses (but marks) due prayers during quiet hours. `src/lib/push-dispatch.ts` sends through the VAPID-configured `web-push` client, prunes subscriptions the push service reports as 404/410, records handled prayers, and only writes when the local date or handled set changed.
- APIs: `GET/POST/DELETE /api/push/subscribe` (config + registration; an anonymous row can be claimed on sign-in but never reassigned across accounts) and `GET/POST /api/push/dispatch` (constant-time secret check; 503 when VAPID is absent; GET supports Vercel-style cron).
- Scheduling: the job queue runs a dispatch pass every five minutes when VAPID keys are configured (self-hosted); the secret endpoint covers external cron and serverless. Deploy docs include key generation and the cron line; `.env.example` documents the variables; env validation warns on a half-configured keypair.
- Service worker bumped to `noor-v1.8.0` with `push` and `notificationclick` handlers (opens the prayer-times route; cross-origin targets are ignored).
- The Settings UI that creates subscriptions follows in the next slice.
- **Verification:** 1239 unit tests (105 files); lint/typecheck 0; webpack build `N_9GoOvk4WeNBxBHIoaq2` (Turbopack hit the known Windows junction EPERM locally; CI validates the standard build); bundle 4435 KiB / 4688 KiB; Playwright 68/68; `db:check-schema`/`db:check-indexes` pass; runtime audit clean.

### 2026-12-09 — Web Push reminders: Settings UI

- The Settings screen gains a Notifications card: a switch enables/disables the browser subscription, status copy covers unsupported browsers, a server without VAPID keys, blocked permission, and on/off states, and two selectors set the quiet-hour window once subscribed.
- `use-push-reminders` requests permission (inside the switch gesture), subscribes through the service worker with the server's VAPID key, POSTs the endpoint/keys plus location, method, timezone, quiet hours and language, and re-sends those preferences (debounced) when any of them changes. Disabling removes the server row and unsubscribes the browser.
- `src/lib/push-client.ts` isolates the URL-safe base64 ↔ bytes conversion and the exact subscription payload; quiet hours persist locally so the UI and the server stay in step across reloads.
- Fourteen new keys in all five app locales; the app-shell locale is sent to the server for notification copy.
- **Verification:** 1244 unit tests (106 files); lint/typecheck 0; webpack build `qQmRuvEWY9sUHxP81VBF2` (CI validates the Turbopack build on Linux); bundle 4446 KiB / 4688 KiB; Playwright 68/68.

### 2026-12-09 — Quran search: repair the upstream contract

- Verified live that alquran.cloud no longer serves per-edition search (`/search/{q}/{edition}` returns 404 for every query), so every verse search in the app failed with a 502 even for common words.
- The route now calls the global `/search/{q}` endpoint and selects the edition the reader uses: `en.sahih` first for English (then other well-known translations), `quran-simple` for Arabic with a Quran-text fallback. Arabic tafsir matches (the global response mixes in `ar.qurtubi`, `ar.baghawi`, …) are excluded, duplicate verses are collapsed by surah/ayah, and results are sorted by verse.
- `data.count` is now the filtered verse count instead of the edition-duplicated upstream count; an upstream 404 means "no results" (cached as an empty 200), while real upstream errors still map to 502.
- Live checks: `mercy` → 143 `en.sahih` verses; `الرحمن` → 167 `quran-simple` verses starting at 1:1; a nonsense query → 200 with 0 results.
- **Verification:** 1247 unit tests (106 files); lint/typecheck 0; webpack build `pwIoKyFbk3r2RXXrVn5hv` (CI validates the Turbopack build); bundle 4446 KiB / 4688 KiB; Playwright 68/68.

### 2026-12-10 — Admin users CSV export

- The admin Users screen gains an **Export CSV** button backed by `GET /api/admin/export?type=users`: an admin-only, 10/min endpoint that returns every account (bounded to 10,000 rows) with id, email, name, provider, verification, join/login timestamps and activity counts.
- `src/lib/csv.ts` serializes RFC-4180-style cells (quotes doubled, commas/newlines quoted) and prepends a UTF-8 BOM so spreadsheets open non-Latin names correctly. The response is a `text/csv` attachment with `no-store` and `nosniff`.
- Tests cover escaping (commas, quotes, CRLF), BOM bytes, attachment headers, the auth denial, unknown types, DB-unavailable and query failures.
- **Verification:** 1257 unit tests (108 files); lint/typecheck 0; webpack build `iwuSOu6RK1tmMHYksnDJd` (CI validates the Turbopack build); bundle 4448 KiB / 4688 KiB; Playwright 68/68.

### 2026-12-10 — Feature flags (kill switches)

- New `FeatureFlag` table + migration `20261210110224_feature_flags` (key/boolean), with shipped defaults in `src/lib/feature-flags.ts`: `reading_plans` and `push_reminders` are on when no row exists.
- `feature-flags-server.ts` overlays the stored rows and caches the result for 30 seconds per process (defaults on a flag-store outage); admin writes clear the cache immediately.
- `GET /api/features` feeds the app shell (`useFeatureFlags`): the home reading-plan card and the Settings notifications card disappear when their flag is off. The server enforces the same switches — push subscription registration returns 503 and the dispatcher sends nothing; reading-plan GET/PUT return 503 — so a kill switch stops behavior, not just pixels.
- Admin → Settings gains a **Feature Flags** card (`GET/PATCH /api/admin/features`, 30/min PATCH) with a switch per flag and an "overridden" marker when a stored value differs from the shipped default.
- Tests cover defaults, overrides, unknown keys, the 30s cache, cache clearing, DB failure fallback, the public/admin routes, and each gated server path.
- **Verification:** 1276 unit tests (110 files); lint/typecheck 0; webpack build `hUNMvaNPeFNlDRh0HACNu` (CI validates the Turbopack build); bundle 4453 KiB / 4688 KiB; Playwright 68/68; `db:check-schema`/`db:check-indexes` pass.

### 2026-12-10 — Daily reading-plan push reminder

- Completes the Phase 7 "reading plans and reminders via Web Push" line. `PushSubscription` gains `planReminderEnabled`/`planReminderHour` (migration `20261210112102_plan_reminders`); the subscribe API accepts them as optional fields with defaults so older clients keep working.
- The scheduler emits a daily plan reminder inside the same 10-minute window, deduped with a `plan` key in `sentToday` and suppressed (but marked) during quiet hours. The dispatcher only sends it for signed-in subscriptions whose `ReadingPlan` row exists, is not ended and is not complete; the payload includes the next day and total, localized in the five app languages, and links to the prayer-times/home route. With no active plan the slot is marked handled so the window is not re-queried every tick.
- Settings → Notifications gains a **Reading plan reminder** switch and hour selector once subscribed; both persist locally and re-sync with the server through the existing preference effect. Three new keys in all five app locales.
- Tests cover window/dedupe/quiet/disabled scheduling, dispatch for signed-in vs anonymous vs missing/ended plans, and API persistence.
- **Verification:** 1284 unit tests (110 files); lint/typecheck 0; webpack build `vziC_LILKA-yfRj5PtGvX` (CI validates the Turbopack build); bundle 4456 KiB / 4688 KiB; Playwright 68/68; `db:check-schema` passes.

### 2026-12-10 — Per-prayer reminder selection

- The Settings notifications card now exposes Fajr/Dhuhr/Asr/Maghrib/Isha as toggle chips. The selection is sent as the subscription's `reminders` array (the scheduler and API already supported subsets), persisted locally and re-synced through the existing preference effect.
- `normalizeEnabledPrayers` keeps stored selections in canonical order, drops duplicates/unknown values, preserves an explicit empty selection, and defaults to all five when nothing is stored.
- One new key ("Remind me for") in all five app locales; the prayer labels reuse the existing catalogue.
- **Verification:** 1287 unit tests (110 files); lint/typecheck 0; webpack build `XGThf1xBknCfOYGHFcpVA` (CI validates the Turbopack build); bundle 4457 KiB / 4688 KiB; Playwright 68/68.

### 2026-12-10 — Live sweep refresh

- `npm run verify:live` against the running app now passes **42/42**. Removed the stale `/api/admin/content` probe (that route was deleted with the dead CMS editor) and added coverage for the new surfaces: `GET /api/features` and `GET /api/push/subscribe` (public, asserted shape) plus the 401 gates on `/api/reading-plan`, `/api/admin/export` and `/api/admin/features`.
- **Verification:** 42/42 live checks; lint clean; script-only change (CI validates build, tests and ZIP freshness).

### 2026-12-10 — Service-worker push handlers verified

- A real Push round-trip cannot be completed in automation: Chrome refuses FCM registration for automated profiles even with notification permission granted, so the worker is now unit-tested directly. `public/sw.js` is loaded into a sandbox with a fake `self`, and its `push`/`notificationclick` handlers are dispatched.
- Coverage: notification title/body/tag/data from the payload, defaults for empty and malformed payloads, opening the target when no window exists, navigating a focused window, focusing a window already on the target, and ignoring cross-origin targets.
- **Verification:** 7 new tests (111 files / 1294 total); lint/typecheck 0; CI validates build and ZIP freshness.

### 2026-12-10 — Push delivery hardening (review fixes, part 1)

- An independent review of the push/feature-flag code found an SSRF path: a caller could store any endpoint URL and the dispatcher would later fetch it. New `isAllowedPushEndpoint` restricts subscriptions — and stored rows at dispatch time — to the browser push services (HTTPS, default port, no credentials). Subscribe rejects other endpoints with 400; the dispatcher prunes invalid stored rows.
- Sends now pass a 10-second `web-push` request timeout, and a dispatch pass stops starting new sends after 45 seconds, so a stalled endpoint cannot pin a job-queue worker or the route budget indefinitely.
- Invalid VAPID material now yields a failed send instead of aborting the whole pass; the reading-plan nudge honours the `reading_plans` kill switch; scheduling compares seconds, so a reminder can no longer fire up to 59 seconds early.
- The client replaces an existing browser subscription when its `applicationServerKey` differs from the current VAPID key, so key rotation no longer silently bricks reminders.
- Fair endpoint rotation and cross-instance send dedupe follow in part 2.
- **Verification:** 1309 unit tests (113 files); lint/typecheck 0; webpack build `Qp1Y1wmJMisdQFdExtDmT` (CI validates the Turbopack build); bundle 4457 KiB / 4688 KiB; Playwright 68/68.

### 2026-12-10 — Push delivery hardening (review fixes, part 2)

- Cross-instance send dedupe is now atomic. A `PushSendClaim` row — unique per `(subscriptionId, dateKey, kind)` — is written before every send, so two overlapping dispatch passes (the in-process queue plus an external cron hit) can no longer double-notify. The loser of the race skips that reminder and leaves the winner's state untouched; a failed send deletes its claim so a later pass retries; claims are pruned after seven days.
- Dispatch now rotates fairly: subscriptions are scanned least-recently-seen first (`lastDispatchedAt`, nulls first) and the cursor advances in one bulk write per pass. Previously every pass re-scanned the same first 500 rows in `createdAt` order, so subscribers past that page were never reached.
- Fixed job-queue retry backoff: a retried job stays `pending` with a future `scheduledAt`, but the selector ignored `scheduledAt` for pending jobs, so retries ran on the next 1-second tick regardless of the exponential delay. Pending and scheduled jobs now share the same due-time rule.
- Deferred: the scheduler's reminder window still keys off the pre-midnight local date during the 10-minute window that straddles midnight. The dedupe stays correct (the next day has a fresh date key, so no double-send), but a reminder due exactly then can be skipped; a date-boundary-aware window is a follow-up.
- **Verification:** 1315 unit tests (113 files); lint/typecheck 0; webpack build `jHyE8ZPqLJEryRnCpXqUx` (CI validates the Turbopack build); bundle 4457 KiB / 4688 KiB; Playwright 68/68; `db:check-schema` clean; `db:check-indexes` 5/5.

### 2026-12-10 — Reminders that cross local midnight

- A prayer due just before local midnight (typically Isha at 23:5x) is still inside its 10-minute window after midnight, but the scheduler only looked at the new day's times, so the reminder was silently skipped. `planPushReminders` now also evaluates the previous local day's prayer times while that post-midnight window is live and reports `previousDateKey` + `lateSend`/`lateQuiet`.
- The dispatcher claims and tags those reminders with the previous day's key, so the atomic claim and the notification tag match the day the prayer belongs to; tonight's Isha is unaffected. Quiet late reminders are claimed (marked handled) without sending. The previous date comes from calendar arithmetic rather than a 24-hour subtraction, so DST and month/year boundaries are safe; plan reminders are capped at 23:00 and can never cross.
- **Verification:** 1322 unit tests (113 files; +7 midnight-crossing tests); lint/typecheck 0; webpack build `KuUKOl9o878E91Z59lDbF` (CI validates the Turbopack build); bundle 4457 KiB / 4688 KiB; Playwright 68/68.

### 2026-12-10 — Dependency audit clean

- Removed the unused `vscode-langservers-extracted` devDependency. Nothing in the repo references it — no npm script, CI job, editor config or doc — and it was the sole path behind the five remaining `npm audit` advisories (`css-what` via `css-select` → `node-html-parser` → `vscode-markdown-languageservice`). Both `npm audit` and `npm audit --omit=dev` now report **0 vulnerabilities**.
- **Verification:** 1322 unit tests (113 files); lint/typecheck 0; webpack build `XRzyT4Xpg53fYbuLv4_mk` (CI validates the Turbopack build); bundle 4457 KiB / 4688 KiB; Playwright 68/68; `npm audit` 0 / `npm audit --omit=dev` 0.

### 2026-12-10 — Admin E2E: shared session + flag/export coverage

- Added E2E coverage for two admin surfaces that had none: the feature-flag kill switch (toggle off → public `/api/features` reports false → restore, then reload to prove the database value persisted) and the users CSV export (download event, filename and the seeded user's row).
- The existing suite already used four of the admin login route's five attempts/minute/IP; the two new tests' sign-ins were the sixth and met a 429, failing `admin.spec.ts` in a full run. `e2e/global-setup.ts` now signs in once and writes a gitignored storage state (HttpOnly cookie plus the zustand auth flag) that the admin specs reuse. Only the dedicated login/logout test still signs in — two attempts per run in total, leaving headroom for CI retries.
- **Verification:** 1322 unit tests (113 files); 70/70 Playwright; lint/typecheck 0; no app-source change (CI validates build and ZIP freshness; ZIP regenerated).

### 2026-12-10 — Quran search survives common-query upstream errors

- alquran.cloud's global search deterministically returns HTTP 500 for some very common queries — verified live for `الله`, `محمد` and `إيمان` across repeated attempts — so readers saw a hard 502 for the most obvious searches. `GET /api/quran/search` now falls back to quran.com v4 search when the primary errors, times out (8 s) or returns an error body, and maps its results into the existing contract: English translation text (with `<em>`/`<sup>` markup stripped) for the English UI, Arabic verse text for Arabic, real surah/ayah keys, accurate global ayah numbers and `total_results` as the count. The fallback payload is cached under the same 5-minute key; if both upstreams fail the original 502 is preserved.
- Live verification on the dev server: `الله` → 2344 matches, `محمد` → 4, `mercy` still served by the primary (`en.sahih`, 143).
- **Verification:** 1325 unit tests (113 files; 3 new fallback tests plus updated 502 paths); lint/typecheck 0; webpack build `lFDKvjI7FL5Ny-T2bAWbY` (CI validates the Turbopack build); bundle 4457 KiB / 4688 KiB; Playwright 70/70.

### 2026-12-10 — Zakat calculator

- New local-only Zakat screen (Phase 7's product-intelligence scope, not in the original checklist): chooses the nisab basis (gold 85 g or silver 595 g), takes the current metal price per gram, sums zakatable assets (cash, bank, gold/silver value, investments, business inventory, receivables), subtracts debts due now, and reports 2.5% when net wealth reaches a positive nisab threshold. Invalid, negative or missing values are treated as zero, and zakat is never reported due without a nisab price.
- `src/lib/zakat.ts` holds the pure calculation (`calculateZakat`, `nisabAmount`, `parseAmount`); `ZakatView` persists inputs locally (no server calls), formats amounts with `Intl.NumberFormat` in the chosen currency, and reports a progress-to-nisab bar and a below-nisab state. It opens from a Settings card and the `/zakat` deep link (`inNav: false` — the bottom nav is full). All five app locales and the three website metadata catalogs gained the new keys.
- **Verification:** 1337 unit tests (114 files; 12 new zakat tests); lint/typecheck 0; webpack build `IxVSoukSsv9Mn0gc-iwuC` (CI validates the Turbopack build); bundle 4489 KiB / 4688 KiB (+32 KiB for the lazy view); Playwright 72/72 (2 new: calculation/persistence/basis switching and the Settings entry).

### 2026-12-10 — Deploy preflight

- The first real deployment can now fail before it touches anything: `scripts/deploy-hostinger.sh` runs a preflight after `npm ci` and before migrations/build. `src/lib/deploy-preflight.ts` applies the same production rules the server enforces at startup (secrets, HTTPS URLs, verified sender, proxy trust) and adds deploy-specific checks: a parseable `postgresql://` DATABASE_URL, an all-or-nothing VAPID trio (65/32-byte P-256 material, `mailto:`/`https:` subject), a 32+ character `PUSH_DISPATCH_SECRET`, and paired Upstash credentials. It prints variable names only — never values — and a failure leaves the previous release serving.
- `npm run deploy:preflight` runs the same check manually; `.env` is loaded without overriding real environment variables, so systemd-provided values work. Documented in DEPLOY-HOSTINGER §3, §4 and §7.
- **Verification:** 1345 unit tests (115 files; 8 new preflight tests); lint/typecheck 0; shell syntax check on the deploy script; CLI run twice against the local `.env` (fails on the dev URL/proxy settings, passes with production overrides); no app-source change (CI validates build and E2E; ZIP regenerated).

### 2026-12-10 — Post-deploy live smoke

- Every deploy now finishes by running the 42-check live sweep against the local standalone server after the health check. It is deliberately non-fatal: the release is already live, and an upstream hiccup must not trigger a rollback, but any failing route appears in the deploy log. `SMOKE_URL` overrides the derived base URL.
- The sweep gained per-request timeouts (15 s default, `SMOKE_TIMEOUT_MS` override) on every check and on both admin round-trip requests; previously a hung upstream could stall `verify:live` indefinitely.
- **Verification:** 1345 unit tests (115 files); 42/42 live checks against the production standalone build `IxVSoukSsv9Mn0gc-iwuC` with the E2E admin credentials; lint/typecheck unaffected; shell and JS syntax checks clean; no app-source change (CI validates build and E2E; ZIP regenerated).

### 2026-12-10 — Accessibility gate covers calendar and zakat

- The axe route list now includes `/calendar` and `/zakat` (11 routes). Both surfaced real serious contrast violations:
  - The calendar dimmed out-of-month days with a blanket `opacity-35`, which dropped the day numbers below AA contrast; those cells now use `text-muted-foreground` with no tint/opacity, so they stay visually secondary but readable.
  - The Zakat screen's selected basis button rendered white text on amber-600 (≈3:1); it now uses amber-700 (≈5:1).
- **Verification:** 11/11 axe routes pass (was 9); 1345 unit tests (115 files); lint/typecheck 0; webpack build `9-700s2qSrTzXUam2BQ5C` (CI validates the Turbopack build); bundle 4489 KiB / 4688 KiB; Playwright 74/74.

### 2026-12-10 — Admin panel joins the accessibility gate

- The axe gate now also audits the authenticated admin panel — Dashboard, Media, Books, Dhikr, Users, Jobs and Settings — using the shared admin session. It surfaced and fixed eight real defects:
  - Logout text (`stone-500` on the admin's forced-dark surface, ≈3.5:1) is now `dark:text-stone-400`.
  - The per-user actions menu in Users had no accessible name; it now announces `Actions for <email>`.
  - The Install Prompt and Analytics switches had no accessible names.
  - The custom-colour label failed contrast and the hex colour input had no label.
  - Primary action buttons (Upload New Book, Add content, Add collection, Save) put light text on emerald-600 (≈3.8:1); they are emerald-700 (≈5.5:1), with explicit `text-white` where the default variant's dark foreground leaked through.
  - The five Dhikr filter comboboxes had no accessible names; each is now labelled by its filter.
- **Verification:** 12/12 axe tests pass (11 public routes + the admin walk); 1345 unit tests (115 files); lint/typecheck 0; webpack build `eGgMBXUluJILRf2_ogeCD` (CI validates the Turbopack build); bundle 4489 KiB / 4688 KiB; Playwright 75/75.

### 2026-12-10 — Sitemap, robots and admin noindex

- The site had no sitemap or crawl policy. `/sitemap.xml` now lists all 16 public routes in en/ru/ar with hreflang alternates — including the localized app screens and the new `/zakat` — plus published blog posts from the database (skipped when the build has no database; regenerated hourly). `/robots.txt` allows the public site, disallows `/api/`, `/admin` and every locale's admin/account path, and points at the sitemap. The admin locale layout emits `noindex, nofollow`.
- Implemented as route handlers rather than Next metadata routes: the metadata-route loader inlines the absolute file path into generated code, which breaks a local Windows build when the project path contains an apostrophe. The served URLs are identical.
- `verify:live` gained both routes (44 checks) and now scopes its request-id assertion to `/api/` responses (metadata routes are not API responses).
- **Verification:** 1351 unit tests (116 files; 6 sitemap tests); 44/44 live checks against the standalone build; lint/typecheck 0; webpack build `3PJm2oTPpuVUAiexA5BiP` (CI validates the Turbopack build); bundle 4493 KiB / 4688 KiB; Playwright 75/75.

### 2026-12-13 — Landing page: new feature cards and Russian copy

- The landing page now advertises the Zakat calculator and Reading Plans alongside the six original features — eight cards in a four-column desktop grid (2×4 tablet, 1×8 mobile), with the container width and card padding adjusted for the denser layout.
- The Russian landing still served English copy in the hero (six strings), the features block (title, subtitle and five cards) and the CTA (three strings) despite the earlier localization pass. All of it is now translated; the Arabic page was already complete.
- E2E guards added: the English landing must list both new features, and `/ru` must render the translated hero, feature and CTA copy.
- **Verification:** locale parity 6/6; 1351 unit tests (116 files); lint/typecheck 0; webpack build `daBxF6o53QRpqGRDY5eRR` (CI validates the Turbopack build); bundle 4495 KiB / 4688 KiB; Playwright 77/77.

### 2026-12-13 — Stop loading Vercel Analytics on self-hosted builds

- A console sweep of the running app showed every page logging a CSP violation: `@vercel/analytics` injects `https://va.vercel-scripts.com/v1/script.debug.js` in development, which `script-src` blocks. On a self-hosted production build the SDK instead requests `/_vercel/insights/script.js`, an endpoint that only exists on Vercel (a 404 and no data path). `<Analytics />` now renders only when `process.env.VERCEL` is set; self-hosted analytics continue through `AnalyticsProvider` (GTM/PostHog/Mixpanel).
- **Verification:** console sweep of `/en`, `/en/zakat` and `/ru` on the dev server is clean (was one CSP error per page); 1351 unit tests (116 files); lint/typecheck 0; webpack build `CCXXhup_lErNBeQdw9FyF` (CI validates the Turbopack build); bundle 4495 KiB / 4688 KiB; Playwright 77/77.

### 2026-12-13 — Pre-deploy database backup and migration runbook

- `scripts/deploy-hostinger.sh` now writes a custom-format `pg_dump` to `$APP_DIR/backups/pre-deploy-<sha>-<timestamp>.dump` before `prisma migrate deploy`, keeping the ten newest. It is best-effort: a host without `pg_dump` (Docker-only Postgres) logs a warning and continues; `BACKUP_DIR` and `KEEP_DEPLOY_BACKUPS` override the location and retention. The dump URL is resolved from the process env or the app's `.env` (quoted values, CRLF and query strings with `=` are handled).
- `docs/DEPLOY-HOSTINGER.md` gains a "Migrations and restore points" runbook: failed-migration recovery via `prisma migrate status` and `migrate resolve --rolled-back`, the forward-only migration model alongside app rollback, and restoring a dump into a scratch database first.
- **Verification:** helper exercised with a stub `pg_dump` (quoted/CRLF URL extraction, dump creation, URL passed as the database argument) and with no `.env` (skip + warning, exit 0); `bash -n` clean on both scripts; 1351 unit tests (116 files); lint/typecheck 0; no app-source change (CI validates build and E2E; ZIP regenerated).

### 2026-12-13 — PWA manifest: Zakat shortcut

- The localized PWA manifest offered shortcuts for Prayer Times, Quran and Dhikr but not the new Zakat calculator. It now ships a fourth shortcut (`/zakat`) with localized names in en/ru/ar, so an installed app can jump straight to the calculator.
- **Verification:** 1352 unit tests (116 files; new shortcut/localization assertions); live `/manifest.json` check on the dev server for en, ru and ar (localized names and `/zakat` URLs); lint/typecheck 0; no client-bundle change (CI validates the build and E2E; ZIP regenerated).

### 2026-12-13 — Memorization practice gains per-ayah audio

- The memorization screen was a recall-only drill: hide the words, reveal them, move on. Each ayah now has a play/pause control next to its badge, using the reader's selected reciter through the same-origin audio proxy. Surah-streaming reciters fall back to the default per-ayah reciter (Alafasy) because a single surah MP3 cannot start at an arbitrary ayah. Playback stops when the ayah changes or the view unmounts; a spinner covers buffering and an inline message reports a failed load.
- `ayahAudioUrl` lives in `src/lib/audio-cache.ts` with unit tests (reciter quality, everyayah zero-padding, fallback for unknown and streaming reciters).
- **Verification:** browser check on the dev server (Memorize → Al-Fatihah → Play switches to Pause, no page errors); 1356 unit tests (117 files); lint/typecheck 0; webpack build `bw_geowF9586GxMSZOcox` (CI validates the Turbopack build); bundle 4496 KiB / 4688 KiB; Playwright 77/77.

### 2026-12-13 — Memorization: repeat the ayah while practising

- Beside the per-ayah play control, a repeat button cycles **1× → 3× → 5× → ∞**. The ended handler replays the same audio element, so a learner can drill one verse without touching the screen; changing the count mid-play applies to the next repeat without restarting. Playback still stops when the ayah changes or the view unmounts.
- Reuses the existing `quran.repeat` catalog key (the audio player already had one), so no new locale strings were needed.
- **Verification:** browser check — the repeat label cycles 1×→3×→5×→∞, infinite playback is still running 14 s after starting (a single ayah is ≈6 s), and Pause returns the control to Play; 1356 unit tests (117 files); lint/typecheck 0; webpack build `AkaofLa8MuJgxfF2zizne` (CI validates the Turbopack build); bundle 4497 KiB / 4688 KiB; Playwright 77/77.

### 2026-12-13 — Memorization progress persists

- Completed ayahs were session-only: leaving the screen lost the practice history. `src/lib/memorization-progress.ts` now stores completed ayah numbers per surah in localStorage (versioned key, defensive parser that drops malformed/out-of-range data) and the practice screen marks an ayah as soon as it is fully recalled. The progress dots include saved completions, the header shows "{done} / {total} memorized", and the state survives reloads. Storage failures degrade silently.
- New `quran.memorizedAyahs` copy in all five app locales; locale parity passes.
- **Verification:** browser check on the dev server (0/7 → Reveal All → 1/7 → reload → 1/7); 1362 unit tests (118 files; 6 new progress tests); lint/typecheck 0; webpack build `9HFks2AonLP5KVuiDd75G` (CI validates the Turbopack build); bundle 4499 KiB / 4688 KiB; Playwright 78/78 (new progress spec with a mocked surah payload).

### 2026-12-13 — Memorization: clear saved progress

- Persisted progress had no way to start a surah fresh: completed ayahs stayed green forever. The practice header now shows a **"Clear progress"** action whenever the current surah has saved completions; it removes that surah's record from localStorage and resets the dots, and the cleared state survives a reload.
- New `quran.clearMemorization` copy in all five app locales; the progress E2E spec now covers reveal → clear → reload.
- **Verification:** browser check on the dev server (Reveal All → 1/7 → Clear progress → 0/7 → reload → 0/7); 1362 unit tests (118 files); lint/typecheck 0; webpack build `tSpU10zZg-turlqqye2Vr` (CI validates the Turbopack build); bundle 4499 KiB / 4688 KiB; Playwright 78/78.

### 2026-12-13 — Memorization: progress badges on surah cards

- Persisted progress was only visible after opening a surah. The selection screen now shows a per-surah badge: the saved count (e.g. `3/7`) when work exists, a check mark when every ayah is complete, and the plain ayah count otherwise. Counts refresh whenever the selection screen is shown, so returning from practice or clearing progress is reflected immediately.
- No new locale strings (numbers only). The progress E2E spec now also asserts the `1/7` badge after going back.
- **Verification:** browser check on the dev server (Reveal All → Back → card shows 1/7 → re-enter preserves progress); 1362 unit tests (118 files); lint/typecheck 0; webpack build `KBPNmD5A1dh9SvPOer1fZ` (CI validates the Turbopack build); bundle 4500 KiB / 4688 KiB; Playwright 78/78.

### 2026-12-13 — Memorization statistics

- The Statistics screen now has a Memorization card summarising the persisted practice record: total ayahs completed, surahs practiced, surahs fully complete, and a progress bar against the 6,236-ayah Quran. With no history it offers a "Practice memorization" shortcut into the practice screen.
- `summarizeMemorization` lives in `src/lib/memorization-progress.ts` with unit tests; the card uses three new localized labels in all five app languages (plus the existing memorized/total key).
- **Verification:** browser check with seeded progress (Statistics shows "3 Ayah", 1 surah practiced, 0 complete); 1364 unit tests (118 files; 2 new summary tests); lint/typecheck 0; webpack build `EPuSvKZ76wrpzbLBmfaPh` (CI validates the Turbopack build); bundle 4504 KiB / 4688 KiB; Playwright 79/79 (new seeded-storage statistics test).

### 2026-12-13 — Monthly prayer timetable

- The home prayer-times card now toggles between today's tiles and a **month-long timetable** computed locally with the same calculator the offline fallback and reminders use — no extra API requests. The table shows every day (localized weekday + date), the five prayers in the chosen 12/24-hour format, and highlights today.
- `buildMonthPrayerRows` lives in `src/lib/prayer-month.ts` with tests (leap February, month lengths, formatted times, requested dates). New `home.monthly` label in all five app languages.
- **Verification:** browser check (`/en/prayer-times` → Month → 31 rows + Fajr header → Today restores the tiles); 1368 unit tests (119 files; 4 new); lint/typecheck 0; webpack build `cIuSV-UcpbsswOK6UZ2LH` (CI validates the Turbopack build); bundle 4506 KiB / 4688 KiB; Playwright 80/80 (new toggle spec).

### 2026-12-13 — Monthly timetable: month navigation

- The monthly table can now move to previous/next months with localized controls; the label shows the selected month, and the "today" highlight only appears when the current month is shown. Switching back to the Today tiles resets to the current month.
- New `home.previousMonth`, `home.nextMonth` and `home.dateLabel` labels in all five app languages; the first column now has a proper "Date" header.
- **Verification:** browser check (December 2026 → January 2027 → back; 31 rows for January; Today restores the tiles); 1368 unit tests (119 files); lint/typecheck 0; webpack build `06t_8SlAzwvq0WP6MO8dU` (CI validates the Turbopack build); bundle 4508 KiB / 4688 KiB; Playwright 80/80 (toggle spec extended with navigation).

### 2026-12-13 — Localize the memorization practice UI

- The memorization screen still had English literals in every language: the surah browser ("Showing N surahs", Short/All 114), the difficulty selector, ayah-progress lines, reveal/previous/next controls, the completion card and the load-failure state. All are now catalog keys, and the hero subtitle no longer reuses "No verses being memorized" (it describes the practice flow).
- 16 new keys across en/az/tr/ka/ru; the locale-parity guard passes.
- **Verification:** Russian browser check (showing/difficulty/reveal-all and the ayah progress line render translated); 1368 unit tests (119 files); lint/typecheck 0; webpack build `pK9rFscCD3UOhsfg9yMlK` (CI validates the Turbopack build); bundle 4511 KiB / 4688 KiB; Playwright 80/80.

### 2026-12-13 — Localize the Statistics screen

- The Statistics screen rendered English in every app language — hero subtitle, stat cards, streak labels, heatmap legend, last-read and suggested lists — and formatted heatmap month and weekday labels with a hardcoded `'en'` locale. All copy is now cataloged, and the heatmap and week bars follow the active app language.
- 17 new keys across en/az/tr/ka/ru (reusing `bookmarks`, `lastRead`, `ayah` and `days`); the hand-rolled English plurals (`day{s}`) were replaced with interpolation.
- **Verification:** Russian browser check (subtitle, total days, legend and suggested list render translated); 1368 unit tests (119 files); lint/typecheck 0; webpack build `xwKNg3u-oYsHPsUkxXG39` (CI validates the Turbopack build); bundle 4515 KiB / 4688 KiB; Playwright 80/80.

### 2026-12-13 — Localize the Quran navigation

- The Quran app's navigation was hardcoded English in the desktop sidebar, mobile bottom bar and More sheet (including "More Options" and the "The Noble Quran" brand line). Labels and descriptions now resolve from the catalog, so the whole Quran nav follows the app language.
- 20 new keys across en/az/tr/ka/ru (reusing `quran.bookmarks` and `quran.theNobleQuran`).
- **Verification:** Russian browser check on desktop and a 390 px viewport — sidebar labels/descriptions, bottom bar and More sheet all render translated; 1368 unit tests (119 files); lint/typecheck 0; webpack build `AX57JlD5WGAuXqcU0OJIp` (CI validates the Turbopack build); bundle 4519 KiB / 4688 KiB; Playwright 80/80.

### 2026-12-14 — Localize the Quran reader and audio player

- The reader header, ayah action tooltips and dialogs ("Surahs", "Translations", "Page settings", "Play", "Tafsir", "Share", "Tajweed legend", "Copy verse", "Jump to surah"), the revelation-type/juz/ayah badges, the copy-failure toast, and the audio player (transport controls, expanded range/repeat/auto-scroll/offline sections, download button, "Play {{name}}" status) now follow the app language.
- Audio error states are stored as catalog keys instead of English strings, so playback failures (not found, network, decode, autoplay blocked) render translated too.
- 31 new keys across en/az/tr/ka/ru (reusing `a11y.*`, `common.close`/`common.retry` and existing `quran.*` keys).
- **Verification:** Russian browser check (reader actions, expanded audio player range/repeat/offline sections, error state render translated); 1368 unit tests (119 files); lint/typecheck 0; webpack build `QNzZtE97WJGek7Qon4RXq` (CI validates the Turbopack build); bundle 4527 KiB / 4688 KiB; Playwright 81/81 (new localized reader + audio player spec).

### 2026-12-14 — Localize the remaining Quran panels

- The floating settings panel (section headers, reading modes, sliders, translation add/remove, daily goal, reset/open-settings actions, FAB label), juz list (Hizb/Rub counters, status badges), command palette (dialog title/description, placeholder, result counts, empty state), tajweed legend (title, subtitle, about copy, enable note, close label), share sheet (all option labels/descriptions, toasts, title, ayah reference), bookmarks import (errors, import summary, Uncategorized), search hints (English/Arabic) and the reciter picker placeholder now follow the app language.
- 42 new `quran.*` keys across en/az/tr/ka/ru; existing `a11y.*`, `common.close`, `quran.inProgress`/`complete`/`notStarted`, bookmark toast and translation keys reused where they already existed.
- **Verification:** Russian E2E check extended (floating settings panel opens with "Отображение"/"Действия" and closes on Escape); 1368 unit tests (119 files); lint/typecheck 0; webpack build `I_dE8x5dFCWGA9f8wdeGr` (CI validates the Turbopack build); bundle 4539 KiB / 4688 KiB; Playwright 81/81.

### 2026-12-14 — Localize the memorization hidden-word label

- The last English literal in the Quran components — the hidden-word button's accessible label in the memorization practice screen — now resolves from the catalog (`quran.hiddenWordReveal`, five languages).
- **Verification:** 1368 unit tests (119 files); lint/typecheck 0; webpack build `w2SgVM-CNvLwdHdDerAnF` (CI validates the Turbopack build); bundle 4540 KiB / 4688 KiB; Playwright 81/81.

### 2026-12-14 — Localize the app-shell screens and readers

- Remaining English copy outside the Quran views now follows the app language:
  - Calendar prayer-time tiles reuse `prayer.names.*`.
  - Settings: Asr-method descriptions and toast, and the audio-cache-cleared toast (translation-cache toast reuses the existing key).
  - Location picker: map loading state, search placeholder, location/satellite chips and titles, manual coordinate labels/hint, and the confirm button.
  - PDF reader and content reader: theme names, toolbar titles, bookmark toasts, loading/rendering/error states, page labels, TOC/Contents, author and footer copy.
  - Tafsir panel: title, ayah reference, error state and retry (the edition names stay as proper names).
- 49 new keys across en/az/tr/ka/ru (13 `location.*`, 5 `settings.*`, 30 in a new `reader.*` section, 1 `quran.*` addition; reuse of `common.*`, `prayer.names.*` and existing `quran.*` keys).
- **Verification:** Turkish-locale E2E check extended (calendar tiles show "İkindi"); 1368 unit tests (119 files); lint/typecheck 0; webpack build `8dgP7mNscfUlV4Ki0-9bp` (CI validates the Turbopack build); bundle 4551 KiB / 4688 KiB; Playwright 81/81.

### 2026-12-14 — Smarter Quran search: normalization, typo tolerance and highlighting

- Added `src/lib/quran-search.ts`: Arabic normalization (harakat/tatweel, alef/ya/ta-marbuta/hamza-seat unification, article stripping), Latin transliteration normalization (accents, hyphens/apostrophes, ee/oo/aa folding, sun/moon-letter article stripping), bounded Levenshtein typo tolerance, numeric and Arabic-Indic digit matching, ranked scoring (number → exact → prefix → substring → fuzzy), and a normalized highlighter that maps matches back to the original diacritized text without interpreting the query as a regex.
- SearchView, CommandPalette and SurahList now share `searchSurahs`: "yaseen", "fatiha", "rahman", "الفاتحه" and "الْفَاتِحَة" all find their surah. Verse results highlight Arabic text typed without harakat and offer matching surah shortcuts above the results; the clear button gained an aria-label.
- 19 new unit tests (`quran-search.test.ts`) and a new `quran-search.spec.ts` E2E spec (surah matching + normalized highlighting).
- **Verification:** 1387 unit tests (120 files); lint/typecheck 0; webpack build `CpoNbGrRK6DrZYSMHLGnt` (CI validates the Turbopack build); bundle 4555 KiB / 4688 KiB; Playwright 83/83.

### 2026-12-14 — Account data export

- Signed-in users can download their data from Account → Security ("Download My Data"). `GET /api/auth/user/export` returns a JSON attachment (`noor-data-export-YYYY-MM-DD.json`, `no-store`) containing the profile (no secrets), bookmarks, collections, reading progress, last read, prayer logs, dhikr sessions/favorites/progress, reading plan and their own feedback submissions.
- Password hash, 2FA secret, provider account id, session rows and push subscription endpoints/keys are never selected or returned. Per-user limit: 3 exports/hour; DB outage returns 503; missing session 401.
- New `exportData*` strings in the en/ru/ar website catalogs (`account` namespace); route documented in `public/ARCHITECTURE.md`.
- **Verification:** 6 new route tests (401, 503, 404, full payload/headers/counts with query scoping and secret exclusion, rate limit, 500); 1393 unit tests (121 files); lint/typecheck 0; webpack build `m9ljB7iS75zJ2xnWntJgv` (CI validates the Turbopack build); bundle 4558 KiB / 4688 KiB; Playwright 85/85 (new export download + 401 E2E tests).

### 2026-12-14 — Keyboard-accessible cards across the Quran app and library

- Clickable cards were `div`s with `onClick`, so keyboard and switch users could not open a surah, search result, juz, memorization surah or library book. Added a native `CardButton` primitive (real `<button type="button">` with the card styling and a visible focus ring) and converted every clickable card: SurahList (verse of day, continue reading, start reading), SearchView verse results and surah matches, JuzList, MemorizationView surah cards, SettingsPanel links, and library grid/list book cards.
- The surah grid card has a nested Info control, so its main region and the Info button were split into two sibling buttons rather than nesting interactive elements. The ReaderView header was restructured the same way: the surah-details block is a button and "Mark all read" is its own button; the "Tap for details" line is now localized (`quran.tapForDetails` in en/az/tr/ka/ru).
- New `e2e/keyboard-accessibility.spec.ts` drives Enter/Space on the surah card, info panel, mark-all-read, search result, juz card, memorization card and library book card.
- **Verification:** 1393 unit tests (121 files); lint/typecheck 0; webpack build `nIbnQQO9MJZjOihWq_rJQ` (CI validates the Turbopack build); bundle 4563 KiB / 4688 KiB; Playwright 89/89 (axe gate unchanged, 4 new keyboard specs).

### 2026-12-14 — Localize the remaining mixed JSX copy

- A TypeScript AST sweep of every JSX text node and expression string in the Quran and Noor components found the English copy that the earlier regex scans missed: the floating settings panel header/footer (Page/Global Settings, subtitles, Quick page controls / Applies everywhere, Reading/All Settings), command palette footer hints and ayah count, juz list subtitle/verse count/"You are here"/"+N more"/dot titles, memorization completion "Masha'Allah!", reader "Juz N" and "Sajdah" badges, reciter picker "Playing" and empty-search message, statistics verse count, surah info "Context" heading, translation download progress, the language menu header, the download preview description, and the prayer-method angle badges plus calculation-method/coordinates summary in Settings.
- 26 new keys per app locale (19 `quran.*`, 7 `settings.*`), reusing existing keys (`quran.verses`, `quran.juzNumber`, `quran.contextHeader`, `quran.playing`, `quran.downloadCenterView.ayahs`, `common.open`/`close`, `a11y.pageSettings`). The unreachable `OnboardingScreen` (`showOnboarding` is never enabled) remains as-is.
- **Verification:** Russian E2E check extended (settings panel footer renders "Быстрые настройки страницы"); 1393 unit tests (121 files); lint/typecheck 0; webpack build `PIOWPqsHVrBVEiNRCe_0n` (CI validates the Turbopack build); bundle 4570 KiB / 4688 KiB; Playwright 89/89.

### 2026-12-14 — Wipe local personal data on account deletion

- Noor is offline-first, so a deleted account's bookmarks, collections, read history, last read, reading plan, prayer logs, dhikr favorites/progress, book notes, memorization progress, Zakat inputs, saved location and sync bookkeeping stayed in localStorage on the device. Account deletion now removes all of them (`clearLocalUserData` in `src/lib/device-data-cleanup.ts`, including per-ebook `noor-pdf-bookmarks-*` keys) after purging Cache API responses, then does a full navigation to `/` so in-memory Zustand stores cannot re-persist anything.
- Device preferences (language, theme, reader settings, install prompt) and admin/session keys are intentionally preserved; downloaded Quran content caches stay.
- 4 unit tests (`device-data-cleanup.test.ts`) and an E2E test that seeds personal keys, mocks the DELETE response and asserts the device storage is wiped while a preference survives.
- **Verification:** 1397 unit tests (122 files); lint/typecheck 0; webpack build `8Wx0esBPAjuSR75RRp1PC` (CI validates the Turbopack build); bundle 4571 KiB / 4688 KiB; Playwright 90/90.

### 2026-12-14 — Admin feedback inbox

- Feedback submitted through the public widget was stored in the `Feedback` table but the admin panel had no way to read or triage it (only an open-count on the dashboard). Added a **Feedback** section to the admin panel: status tabs with counts (All / Open / In progress / Resolved / Closed), search over title/content/email, paginated list (priority then newest first) with type/rating/contact/URL metadata, a per-item status select and delete action.
- New admin APIs: `GET /api/admin/feedback` (filters, search, pagination, per-status counts) and `PATCH`/`DELETE /api/admin/feedback/[id]` (zod `.strict` status/priority update, id bounds, rate limits, 404 handling). Both documented in `public/ARCHITECTURE.md`.
- 10 route tests (`admin-feedback.test.ts`), an E2E spec (submit via public API → search → resolve → reload persistence → delete), and the Feedback screen joined the admin axe walk.
- **Verification:** 1407 unit tests (123 files); lint/typecheck 0; webpack build `XEu3GATw4OjtQEsMH5KkH` (CI validates the Turbopack build); bundle 4588 KiB / 4688 KiB; Playwright 91/91.

### 2026-12-14 — Always-on real platform totals on the admin dashboard

- The dashboard's analytics summary was gated behind GA4/PostHog/Mixpanel env vars, so a self-hosted admin without external providers saw only "Analytics Not Configured" and none of the real database signals.
- `/api/admin/analytics/summary` now returns `activeUsersLast7d`, `totalFeedback` and an `engagement` block (bookmarks, verses read, prayer logs, dhikr sessions) alongside the existing counts, with `Cache-Control: no-store` and the same zero-on-DB-error behavior.
- Dashboard now always renders a **Platform Activity** card ("Database totals" badge): provider status row, eight totals cards (registered/active/signups/open feedback, bookmarks, verses read, prayer logs, dhikr sessions), a "Review feedback" shortcut to the feedback inbox when open feedback exists, and a compact provider-not-configured note plus event test buttons only when a provider is enabled.
- 4 route tests (`admin-analytics-summary.test.ts`) and a new `e2e/admin-dashboard.spec.ts` (totals visible without providers, feedback shortcut works).
- **Verification:** 1411 unit tests (124 files); lint/typecheck 0; webpack build `BTr9-ikLKdW06wmkbBxkO` (CI validates the Turbopack build); bundle 4589 KiB / 4688 KiB; Playwright 92/92.

### 2026-12-14 — Deep health probes and Sentry release tagging

- `GET /api/health?deep=1` (or `deep=true`) now probes the third-party upstreams the app proxies — alquran.cloud, quran.com, aladhan prayer methods, cdn.islamic.network and verses.quran.com audio (one-byte Range requests, 2.5s timeout, body cancelled after headers). Results are cached in-process for 60s so monitors cannot turn probes into upstream load. Deep responses add `upstreams { ok, cached, checkedAt, results }` and `ready`; status is 503 when the DB or any upstream is down, while `ok` still tracks the database only. The default probe is unchanged and fast.
- Added `src/lib/app-release.ts` (`appCommit`, `appRelease` → `noor@<12 chars>`, `appEnvironment` from `NEXT_PUBLIC_SENTRY_ENVIRONMENT` / `VERCEL_ENV` / `NODE_ENV`) and wired `release` + `environment` into the node, edge and client Sentry initialisation; `/api/health` `commit` now also resolves via `appCommit()`.
- Updated `public/ARCHITECTURE.md` (health row), `docs/DEPLOY-HOSTINGER.md` (deep probe example) and `.env.example` (`NEXT_PUBLIC_APP_RELEASE`, `NEXT_PUBLIC_SENTRY_ENVIRONMENT`).
- **Verification:** live dev probe returned all five upstreams ok with `ready: true` (default health unchanged); 16 new tests (probe handling/cache, release/env resolution, deep-mode route); 1427 unit tests (127 files); lint/typecheck 0; webpack build `l5c3y02OtvrCmk-0DAyyN` (CI validates the Turbopack build); bundle 4589 KiB / 4688 KiB; Playwright 92/92.

### 2026-12-14 — Postgres restore drill (RPO/RTO rehearsal)

- Added `scripts/restore-drill.mjs` (`npm run db:restore-drill`): dumps the configured database in custom format, creates a temporary `noor_drill_*` database, restores the dump into it, compares the row count of every public table against the source, and always drops the scratch database (including on failure). It is read-only on the source and needs `CREATEDB` for the configured role.
- Tool resolution: local `pg_dump`/`pg_restore`/`psql` when present, otherwise `docker exec` into the running Postgres container (`noor-postgres` by default; localhost URLs are remapped to `127.0.0.1:5432` and Prisma-only query params such as `schema`/`connection_limit` are stripped).
- Rehearsed live against the dev database through `noor-postgres`: 33 tables, 331 rows, 17 `_prisma_migrations` rows, all table counts matched; 2.09 s first run and 1.87 s repeat; scratch database cleaned up (verified none left in `pg_database`).
- `docs/DEPLOY-HOSTINGER.md` §8 now documents the drill, the measured result and the backup posture: RPO ≤ 24 h (nightly 02:00 dump + pre-deploy dump per release), RTO target under 10 minutes; `.gitignore` already covers `backups/`.
- **Verification:** 1427 unit tests (127 files); lint/typecheck 0; webpack build `Y4uc0W7AWE6u-k7G9ej-R` (CI validates the Turbopack build); bundle 4589 KiB / 4688 KiB; Playwright 92/92.

### 2026-12-14 — Share a verse as an image

- The share sheet's "Copy Image" option was a placeholder that copied plain text marked "image export coming soon". Added `src/lib/ayah-card-image.ts`: a client-side Canvas 2D renderer producing a 1080 px PNG card — dark emerald gradient and frame, NOOR wordmark + Arabic surah name, centered Arabic ayah in the app's Amiri font, diamond divider, centered translation (RTL-aware) and a localized reference footer. Greedy word wrap with ellipsis caps long ayat (16 Arabic / 14 translation lines) so huge verses like 2:282 still export cleanly; `copyImageBlob` uses the async clipboard API and `downloadBlob` is the fallback (`noor-<surah>-<ayah>.png`).
- ShareSheet now renders the image on demand, copies the PNG to the clipboard when supported (otherwise downloads it), and reports the matching outcome. Updated `verseImageCopied`/`textWithDecoration` copy and added `verseImageDownloaded`/`imageExportFailed` across en/az/tr/ka/ru.
- 8 unit tests for wrapping/truncation/RTL detection and a new `e2e/share-image.spec.ts` (download path verifies the PNG signature and 1080 px IHDR width; clipboard path uses a stub to capture the PNG blob). Visually checked the rendered card (Arabic shaping, translation, divider, footer).
- **Verification:** 1435 unit tests (128 files); lint/typecheck 0; webpack build `2U5zWOtgqXryvst-jc39E` (CI validates the Turbopack build); bundle 4594 KiB / 4688 KiB; Playwright 94/94.

### 2026-12-14 — Remove dead onboarding screen and unused recharts dependency

- Deleted `src/components/quran/OnboardingScreen.tsx` and its dynamic import, `showOnboarding` state and render block in `QuranApp`: the screen was unreachable (`showOnboarding` was initialized to `false` and never set true) and only wrote an unused `quran-onboarding-done` localStorage flag (still preserved as a device preference by the account-deletion cleanup).
- Removed the never-referenced `recharts` imports from `DashboardView`, dropped `recharts` and the stale `@radix-ui/react-icons` entry from `optimizePackageImports`, and uninstalled `recharts` (20 packages removed from `node_modules`, lockfile −231 lines / +18).
- Bundle 4594 → 4587 KiB and 222 → 221 JS chunks.
- **Verification:** 1435 unit tests (128 files); lint/typecheck 0; webpack build `ytZ8DNcIOrZhMtIuVn-Cm` (CI validates the Turbopack build); bundle 4587 KiB / 4688 KiB; Playwright 94/94.

### 2026-12-14 — TOTP two-factor authentication

- Added RFC 6238 TOTP primitives in `src/lib/two-factor.ts` (Node crypto only): 160-bit base32 secrets, 6-digit / 30 s codes with a ±1-step window and constant-time compare, 8 single-use recovery codes (stored as SHA-256 hashes), and AES-256-GCM encryption of `{secret, recoveryCodeHashes}` stored in `User.twoFactorSecret` with a scrypt-derived key from `NEXTAUTH_SECRET`. No schema migration was needed — `twoFactorEnabled`/`twoFactorSecret` already existed.
- **Login:** the credentials provider now accepts `twoFactorCode`; when `twoFactorEnabled`, the second factor is verified before any `lastLoginAt` update or `UserSession` creation. Missing code → `TWO_FACTOR_REQUIRED` (the form switches to a code step); wrong code → `INVALID_TWO_FACTOR_CODE`; missing/corrupt secret fails closed; recovery codes are consumed with an optimistic compare-and-swap (single use); per-user 2FA attempt bucket 10 / 5 min. After the session insert, a non-2FA login re-reads `twoFactorEnabled` and revokes the just-created session if 2FA was switched on mid-login, closing the password-only race against enrollment. OAuth sign-in for 2FA-enabled accounts redirects to `/login?error=TwoFactorRequired` (a dedicated localized explanation instead of the generic "verify your email" message). `LoginForm` gains the second step with TOTP/recovery input, blank-code validation, focus management, aria-describedby/aria-invalid and localized errors.
- **API:** `GET /api/auth/2fa` (status only, never the secret); `POST /api/auth/2fa/setup` (requires the current password; stores an encrypted pending secret with a `twoFactorEnabled = false` guard; 10/h/user); `POST /api/auth/2fa/enable` (verifies a live code, returns 8 recovery codes once, CAS on the pending secret + session revocation in one transaction; 10/5 min); `POST /api/auth/2fa/disable` (password + TOTP or recovery code, CAS clear + session revocation in one transaction; 10/5 min); `POST /api/auth/2fa/recovery-codes` (a live TOTP code replaces all codes, CAS-guarded on the enabled payload; 5/15 min). Concurrent state changes return 409 `CONFLICT` rather than overwriting a newer state. All bodies zod `.strict`; all responses `no-store`.
- **Account Security:** new `TwoFactorCard` (password-confirmed setup, copyable setup key + `otpauth://` link, verify & enable, one-time recovery codes with copy, regenerate, disable). Every step is a real `<form>` (Enter submits), inputs are `readOnly` while busy (focus is preserved), focus is managed across state changes, the store key wraps with `break-all`, and the card/secret/recovery codes carry PostHog `ph-no-capture ph-mask` classes so autocapture/session replay cannot exfiltrate the TOTP secret or codes. Fixed `hasPassword` in the account page to treat `provider = null` as a password account, so Change Password / Sessions / Two-Factor now render for email/password users (they were previously hidden behind the social-only card).
- **Hardening:** removed `twoFactorEnabled` from the admin users PATCH whitelist so admins cannot desynchronize the flag from the encrypted secret; E2E seeds a dedicated `e2e-2fa@noor.test` user, resets the 2FA columns for both seeded accounts, isolates its login rate-limit bucket with an `x-forwarded-for` header, and self-heals a retry from a locally saved secret.
- **Localization:** new login/account 2FA copy in en/ru/ar; the previously English-only Russian 2FA keys plus reused common labels (Cancel/Retry/Copied/Copy/Current Password) were translated.
- **Deferred (documented follow-ups):** TOTP replay rejection within the ±1-step window, step-up TOTP for password change / account deletion, and a user-facing recovery-code status count.
- **Review:** an adversarial 7-agent review workflow (4 finder lenses + 3 verifiers) examined the staged diff; its actionable findings — enrollment race, CAS/transaction state transitions, PostHog leakage, form/Enter + focus/a11y gaps, narrow-phone overflow, blank/spaced code input, Russian fallbacks, E2E isolation/cleanup, and missing regression tests — were all fixed above.
- **Tests:** 17 `two-factor.test.ts` unit tests, 40 route tests (`two-factor-routes.test.ts`), 9 new `auth-config.test.ts` cases, an admin-user PATCH rejection case, and `e2e/two-factor.spec.ts` (OAuth-blocked message; enroll → sign out → code login → disable).
- **Verification:** 1502 unit tests (130 files); lint/typecheck 0; webpack build `C8TC4YZkI9nG9kJJHzbk_` (CI validates the Turbopack build); bundle 4610 KiB / 4688 KiB; Playwright 96/96.

---

## 11. Metrics and review cadence

| Cadence | Review |
|---|---|
| Per PR | Gates, baseline deltas, a11y/perf impact |
| Weekly | Open findings by severity, phase burndown, dependency advisories |
| Monthly | SLO review, bundle/Lighthouse trend, restore drill, secret-scan report |
| Per release | Changelog, rollback rehearsal, post-deploy smoke (`verify:live`) |

**North-star metrics:** 0 runtime high/critical vulnerabilities · 0 P0/P1 open findings · API p95 within budget · LCP ≤ 2.5 s on mid-range mobile · 0 critical a11y violations · 100% locale key parity.

---

## 12. Deliberate non-goals

- No framework rewrite, microservice split, or database-engine change.
- No migration of reference metadata (`surahs.ts`, i18n locales) to the DB — it is compile-time, offline-first, and correct as static data.
- No major-version dependency jumps (TypeScript 7, Prisma 8 RC, React 20, etc.) without an ADR, compatibility spike, and rollback plan.
- No removal of the served `public/noor-app.zip` without replacing the landing-page download flow first.
- No "cleanup" of the documented Windows-artifact directories (`[slug`, `[slug\]`) — they are intentionally ignored.
