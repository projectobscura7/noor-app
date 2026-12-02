# Noor Backend Audit 2026-11 — Verified Findings & Integration Roadmap

> **Audit date:** 2026-11-07 · **Method:** 12 read-only scan agents (2 waves: route-level audits + contract/hygiene/schema/deps) → 305 candidate findings → **adversarial verification workflow (88 agents, 2,173 tool uses): every finding re-read in code by a skeptic told to refute it.**
> **Result:** 303 confirmed · 2 refuted · +14 new findings from completeness critics. Severities below are the *verified* severities.
> Machine-readable record: `docs/audit/findings-2026-11.json` (original) + `docs/audit/verdicts-2026-11.json` (verification).

---

## 1. Executive summary

The backend is **structurally sound** (Postgres, scoped user data, L1/L2 caching, streaming, tests, CI) but carries **live exploitable bugs**, most inherited from the last big handoff:

- **The home view of the app crashes** — `PrayerHome` consumes PascalCase `timings`/`hijri` fields while `/api/prayer-times` returns lowercase (`F065/F076`).
- **4 critical dependency CVEs** are shipped, incl. a Next.js Image-Optimization RCE (fixed only in 15.5.28+) and a DOMPurify bypass inside the Swagger UI route (`F285–F288`).
- **Session revocation is fake** — the account page's revoke actions 405 end-to-end, and even when they succeed nothing enforces them on JWT sessions (`F032/F033`).
- **Infra that never ran:** `src/proxy.ts` is dead on Next 15, so request-ids, the job queue, cache warming, and DB cleanup have never executed in production; warm-cache jobs fetch *relative URLs* and are silent no-ops (`F048/F049`).
- **Self-hosting config is dangerous:** the Caddyfile contains an open `?XTransformPort=` reverse-proxy into localhost (unauthenticated SSRF), and docker-compose publishes Postgres `postgres/postgres` + passwordless Redis on all interfaces (critic findings).
- The admin panel has **fabricated analytics**, a **mass-assignment account-takeover** path, and **stored XSS** via unsanitized ebook HTML.

## 2. Verification stats

| Severity (verified) | Count |
|---|---|
| critical | 4 (+1 critic) |
| high | 17 (+3 critic) |
| medium | 110 (+6 critic) |
| low | 172 (+3 critic) |

**Refuted (2):**
- `F052` audio-proxy SSRF-on-redirect — redirect following exists, but upstream bases come from env, not attacker input; no attacker-controlled URL reaches `fetchStreamWithFailover`.
- `F045` send-verification token reuse — the route rotates the stored token on every use, so a leaked token is single-use; impact claim did not hold.

**New findings from completeness critics (14, verified):**
| Sev | Finding |
|---|---|
| 🔴 | Caddyfile `?XTransformPort=` block proxies any request to an arbitrary localhost port — unauthenticated open reverse proxy (`Caddyfile:1-13`) |
| 🟠 | docker-compose publishes Postgres `postgres/postgres` + unauthenticated Redis on all interfaces |
| 🟠 | Service worker caches every same-origin `/api/` GET (incl. user data) in one URL-keyed bucket; never purged on logout |
| 🟠 | Self-host Caddyfile serves the app over plaintext HTTP, no TLS |
| 🟡 | Admin bearer token in localStorage, no server-side revocation; logout only clears client state |
| 🟡 | CSP is `unsafe-inline`/`unsafe-eval` on Vercel, absent on self-host |
| 🟡 | `scryptSync` in login/register blocks the event loop (CPU DoS) |
| 🟡 | Lazy seed-helpers resurrect deleted curated ebooks/editions and revert admin edits |
| 🟡 | Prayer-log offline sync loses data (only last element POSTed; stale-local-wins merge) |
| 🟢 | Unvalidated `callbackUrl` → post-auth open redirect |
| 🟢 | No CSP on self-host + weak CSP on Vercel (dup of above) |

## 3. Verified critical & high findings

### Critical

| ID | Finding | Fix |
|---|---|---|
| F065/F076 | PrayerHome consumes PascalCase `timings`/`hijri`; route returns lowercase — **home view crashes live** | Align client+route contract; guard `timeToMinutes` |
| F285 | `npm audit`: 61 advisories (4 critical, 12 high) | Phase P0 upgrades |
| F286 | **Next.js 15.5.26 Image-Optimization RCE** (fixed 15.5.28) | `next@15.5.29` + lockfile refresh |
| critic-C1 | Caddyfile `XTransformPort` open reverse proxy (SSRF into localhost) | Delete the block |
| (F287, F288) | Vitest tinypool RCE range; DOMPurify bypass via swagger-ui-react | tinypool override / vitest upgrade; delete phantom `/api/v1` + Swagger UI |

### High

| ID | Finding | Fix |
|---|---|---|
| F001/F090 | Admin `PATCH /users` mass-assigns any column incl. `passwordHash` (account takeover) | zod whitelist |
| F002 | Job queue never processes jobs when Redis enabled | process in-process + keep Redis persistence |
| F003 | Stored XSS: ebook `content` HTML rendered via `dangerouslySetInnerHTML`, no sanitizer | sanitize-html on write |
| F004 | SSRF via redirects in ebook stream (allowlist checked only on initial URL) | `redirect:'manual'` + re-validate each hop |
| F032 | Session revocation cosmetic (JWT never checked vs `UserSession`) | jti denylist check in jwt callback |
| F033 | Sessions DELETE broken end-to-end (405; handler ignores param) | fix route wiring |
| F034 | `RATE_LIMIT`/`EMAIL_NOT_VERIFIED` swallowed by dead comparison → broken UX | compare `err.message` |
| F035 | Reset/verify tokens redeemable twice concurrently (TOCTOU) | atomic `updateMany({used:false})` |
| F048 | `src/proxy.ts` dead on Next 15 → no request-ids, no app-init/jobs in prod | merge into `src/middleware.ts` |
| F049 | Warm-cache jobs fetch relative URLs → silent no-ops | absolute base URL |
| F050/F053 | Rate-limit `INCR`+`EXPIRE` race → permanent lockouts; prayer-times cache-key collision → response poisoning | atomic ops; validated JSON keys |
| F051 | Negative caching: upstream errors cached as 404 for 30min/24h | cache only success payloads |
| F054 | Audio proxy: reciter unvalidated, passthrough Content-Type cached 7d | allowlist + `audio/*` check |
| F160/F161 | Collections DELETE: no rate limit; DB failure returns 200 success | rate limit + accurate status |
| F260/F261 | `NULLS DISTINCT` unique constraints → anonymous dupes unbounded | `NULLS NOT DISTINCT` indexes (migration) |
| F262 | PrismaAdapter configured but NextAuth `Account`/`Session`/`VerificationToken` models missing → OAuth login throws | add models + migration |
| F263 | Anonymous `userId=NULL` bucket shared by all visitors | device-id cookie scoping |
| F288/F290/F292/F294/F295 | DOMPurify via swagger-ui; sharp CVEs; PostCSS pin; brace-expansion; nanoid/source-map-js/follow-redirects | P0 upgrades |

## 4. Roadmap (execution order)

> **Progress (2026-11-08):** ✅ P0 · ✅ P1 · ✅ P2 · ✅ P3 · ✅ P4 · ✅ P5 · ✅ P6. Remaining: staged major upgrades (Prisma 7, Sentry 11, vitest 5, next 16) and the app-shell language alignment.

### P0 — Dependency & config security ✅
1. ✅ `next@15.5.29` (Image RCE), `zod@4.6.7` (DoS), `sharp@0.35.5` (CVEs), `vite` updated (tinypool RCE range fixed by override + transitive updates)
2. ✅ Deleted phantom `/api/v1` tree + Swagger UI (+ `swagger-ui-react` dep) — also removes DOMPurify bypass
3. ✅ Removed unused/vulnerable deps: `nodemailer`, `@types/nodemailer`, `@mdxeditor/editor`, `react-syntax-highlighter`, `otplib`, `qrcode`, `uuid`, `fflate`, `cmdk`, `input-otp`, `embla-carousel-react`, `react-resizable-panels`, `react-hook-form`, `@hookform/resolvers`, `vaul`, `@reactuses/core`, `@dnd-kit/*`, `@tanstack/react-table`, `bun-types`, `eslint-config-next`, `@next/eslint-plugin-next` (all grep-verified zero-importers, user-approved deletion of the v1 tree + ui boilerplate)
4. ✅ `@eslint/js` pinned to 9.x; `overrides`: postcss 8.5.32, tinypool 2.1.2; nanoid/source-map-js/follow-redirects/brace-expansion/js-yaml updated; audit 61 advisories → **3 high (Prisma 7 major, staged)**
5. ✅ `tsx`/`@types/*` moved to devDependencies; `engines` added; both lockfiles refreshed
6. ✅ Caddyfile `XTransformPort` block removed; docker-compose bound to loopback
7. ✅ `scripts/typecheck-baseline.json` 93 → 0
8. ✅ `next.config.ts` shim: next-intl's dev-plugin `require` pulls raw `@swc/core`/`@parcel/watcher` (native-addon load failure) — mapped to Next's bundled SWC + no-op watcher
9. ✅ **Remaining npm audit:** 37 total (34 moderate from Sentry 9 opentelemetry tree → Sentry 11 phase; 3 high = Prisma 7 phase)

### P1 — Critical code fixes ✅ (core batch)
- ✅ `src/middleware.ts` = node middleware: request-ids (`proxy.ts` now actually loads — F048) + app-init with rejected-promise reset (F055); job-queue processes jobs with Redis enabled (F002) + `resolveAppUrl` absolute warm-cache URLs (F049) + NaN maxAttempts guard
- ✅ prayer-times: lat/lng/method/date validation, JSON cache key (F053), no error-detail leak; `PrayerHome` consumes lowercase contract + null-safe hijri (F065/F076 crash fixed)
- ✅ admin users: zod whitelist (F001), pagination/sort clamping, rate limits, P2025→404, structured logger
- ✅ sessions: revocation enforced in jwt callback via DB `revokedAt` (F032); DELETE on collection = revoke-all-others (current session from JWT, F033); `[id]` DELETE uses route param; account page wired
- ✅ auth.ts: error comparison fixed (F034), dummy-scrypt timing equalization (F037), OAuth emailVerified default null (F041), dead PrismaAdapter + dead events removed (F262/F046)
- ✅ `password.ts` async scrypt (event-loop DoS); `user/route.ts` zod + await verifyPassword + revoke-others-on-password-change (F040)
- ✅ reset-password + verify-email: atomic `updateMany({used:false})` claims (F035), zod, welcome-email best-effort
- ✅ bookmarks: unconditional collection ownership incl. anonymous (F017), zod, no-store, 500 on DB errors
- ✅ collections: rate limit + 400/500 statuses (F160/F161/F185); test updated
- ✅ ebook content sanitized with `sanitize-html` on write/update (F003); MIME derived from extension allowlist (M6/F012); stream/download `nosniff` + rate limits + redirect-hop re-validation (F004) + fixed Range parsing (F025)
- ✅ kv.ts: `SET NX EX`/`SET EX` atomic TTL (F050)
- ✅ tafsir/tajweed: no negative caching of upstream errors, id/ayah validation (F051)
- ✅ audio proxy: reciter allowlist + `audio/*` Content-Type enforcement (F054)
- ✅ newsletter: email normalization + case collapse (F020); verify oracle eliminated + rate limit (F019/M1)
- ✅ Gates: `lint` 0/0 · `typecheck` 0 · `vitest` 91/91 · `next build` ✓ (167 pages)

### P2 — Hygiene sweep (zod + rate limits + accurate status + logging + maxDuration + no-store) ✅
All routes: zod on every write, `checkRateLimit` on every write, no 200-masks, `createLogger`, `maxDuration`, `NO_STORE` on per-user GETs, cache headers on public GETs. (~40 files, batched, gates after each batch.)

- ✅ First batches (2026-11-07): register/forgot-password/send-verification zod + dev console fallback; quran search 502; DashboardView analytics shape.
- ✅ Admin batch (2026-11-08): content, media, settings, ebooks (+`[id]`), editions, prayer-methods, reciters, tajweed-rules, islamic-events, app-config — zod schemas, per-IP rate limits on every mutation, `NO_STORE` on GETs, `createLogger` on every error path, typed Prisma P2002/P2025 handling, no 200-masks. Settings GET now strips the `settings_` prefix → round-trips with PUT.
- ✅ Public/misc batch (2026-11-08): `ebooks` POST (zod, P2025→404, honest 5xx), `prayer-log` (zod + NO_STORE + honest 500 + logger-shadow fix), `quran/surah` (path length cap 200 + anchored allowlist; `edition/*` no longer accepts arbitrary segments), `everyayah` failure logging, `download-zip` (ENOENT→404, stream failure→500, empty→503, RFC 7233 suffix-range fix, malformed Range→416).
- ⏳ Not covered by this sweep: contact/feedback/dhikr/progress were already done in P1; admin jobs/analytics done in P1.

### P2 (duplicate heading retained for history — merged above) ✅


### P3 — Data layer hardening ✅ (2026-11-08)
Migrations applied: `20261108054907_schema_hygiene_dead_models_indexes_feedback_fk` and `20261108063859_anon_scoping_feedback_rating`.

- ✅ Dropped dead models `KnowledgeArticle`, `Testimonial`, `Job` (zero code references; job state lives in KV/Redis) + removed `cleanupOldJobs` from session-utils/job-queue. All three tables verified empty (0 rows) before applying.
- ✅ Feedback.userId is now a real FK (`onDelete: SetNull`) + index (F267).
- ✅ `SiteContent.value` String → JSONB with a data-preserving `USING to_jsonb` conversion (F272).
- ✅ **Anonymous scoping (F031/F260/F261):** signed `noor_anon` cookie (HMAC-SHA256, `timingSafeEqual`, `ANON_ID_SECRET` with NEXTAUTH_SECRET-derived fallback) + `anonymousId` columns on Bookmark, BookmarkCollection, ReadingProgress, PrayerLog, DhikrSession, LastRead. All five data routes scope by the resolved owner; progress/prayer-log use atomic upserts on the non-null anonymous compound keys, so the read-then-write race is gone. LastRead is now per-owner (`anon-<id>`), not one shared row. Runtime-verified: visitor A's bookmark is invisible to visitor B.
- ✅ Missing indexes (F277): `User.createdAt`, `SiteContent.section`/`updatedAt`, `MediaFile.createdAt`, `Ebook.createdAt`, `Edition.name`, `UserSession.lastActive`, `Feedback.userId`, `ReadingProgress(userId,readAt)`, composite `(isActive, sortOrder)` for PrayerMethod/Reciter/TajweedRule, plus `anonymousId` indexes.
- ✅ Feedback `rating Int?` column added and wired through the API (previously accepted then dropped).
- ✅ Deleted stray `prisma/simple.prisma`, `prisma-test/schema.prisma` + local `dev.db`/`.bak` artifacts.
- ✅ Corrected `/api/admin/stats` systemInfo (said SQLite / Next.js 16).
- ⏭ **Not doing:** NextAuth `Account`/`Session`/`VerificationToken` models — F262 was resolved in P1 by removing PrismaAdapter; adding unused tables would contradict the dead-model cleanup.

### P4 — Frontend contract fixes ✅ (2026-11-08)
- ✅ **Admin reachable at /admin:** added `src/app/[locale]/admin/page.tsx`; `/admin` → 307 → `/en/admin` → 200 (ru/ar variants too). Removed the unreachable `(app)/admin` page.
- ✅ Shared `src/lib/admin-client.ts` (bearer token + `AdminApiError` with status); `AdminPanel`'s QueryClient logs out on any 401. All admin views use it and have explicit loading/error/retry states.
- ✅ Users PATCH accepts the email the edit dialog sends (was a hard 400 on every save); duplicate email → 409; pagination is callback-based (was linking to a 404); dead Add User button removed.
- ✅ Dashboard: honest stats error state (the old copy blamed the database for 401s), read-only banner driven by `systemInfo.dbAvailable`, analytics loading/error states instead of zeros.
- ✅ Content/Settings: refuse to save from the no-DB/default fallback; Media: partial-upload failures surfaced + `accept` matches the server allowlist; Books: error state before the empty state; Login reports 429/500/network honestly.
- ✅ `useLandingContent` → new public `GET /api/content` (landing sections only, never settings), JSONB-aware parsing; admin content API now accepts JSON values. *(Superseded: the unused CMS content editor and public `/api/content` were removed in ARCH-02 — see the 2026-12 roadmap.)*
- ✅ Tafsir route: explicit edition allowlist (unsupported → 400 instead of silent substitution), normalized ayah cache key, `cache: 'no-store'` upstream (error bodies were cached an hour), body-404 → 404. TafsirPanel Retry refetches; TafsirLibrary download checks `res.ok`.
- ✅ Feedback widget: rating sent + persisted, rating-only submissions allowed (synthesized title/content), failures toasted, honeypot added, RATING tab hidden when `showRating` is false.
- ✅ Service worker: audio downloads survive version bumps (`quran-audio-` prefix kept, exact current-version set), account HTML (PII) never cached, API allowlist narrowed, cache writes awaited, API cache bounded, `PURGE_USER_CACHES` message; `src/lib/cache-purge.ts` runs on both sign-out paths and account deletion.
- ✅ Caddyfile: `/sw.js` revalidates, `/manifest.json` max-age 3600 (were pinned for a year).
- ✅ Dead code removed: `SetupExportView` (+ empty setup dir), `debug-pwd.ts`, `check-current.ts` (embedded a real email/password).

### P5 — Test expansion ✅ (2026-11-08)
8 new files covering auth-user, auth-password, admin-catalog, admin-content-media, admin-ebooks, user-data, public-catalog and messaging: auth gates, validation, rate limits, NO_STORE, DB-error honesty, and the anonymous-scoping contract. Suite: **14 files / 523 tests**, all green.

### P6 — Docs & tooling ✅ (2026-11-08)
- ✅ `public/ARCHITECTURE.md` regenerated from the codebase and claim-verified (36 claims checked, 8 corrected).
- ✅ `scripts/create-zip.py` secret-safe: paths relative to the script, excludes every `.env*` except `.env.example`, verifies the finished archive, excludes debug scripts/db/backups; `public/noor-app.zip` regenerated as a full source archive (427 files, no secrets).
- ✅ `verify-phase-d.js` defaults to :3000 and expects `/api/download-zip` 200; `lint:baseline` / `typecheck:baseline` / `verify:live` wired into package.json; README test count updated.

## 5. Gates (run after every phase)

```bash
npm run lint && npm run typecheck && npm test && npm run build
```

Per AGENTS.md: baselines must not grow; Postgres-only; no `.env` in git; migrations via `npm run db:migrate`, never edit applied migrations.
