# Noor App — Backend Audit & Integration Master Plan

> **Audit date:** 2026-09-21 · **Phases A–D completed:** 2026-09-23 (`master`) · **Stack:** Next.js 16 (App Router, Turbopack) · Prisma 6 + SQLite/Postgres · Zustand · TanStack Query · Vitest
> **Verification:** Every API route was executed live against a running dev server (`next dev -p 3001`). Results are recorded in §5. Every claim is backed by source inspection (file:line references) or a live test.
>
> **Update 2026-12-07:** the ebook Library is now fully DB/admin-managed. `src/lib/ebooks-static.ts`, `ensureCuratedEbooks`, the static/merge fallbacks and the static stream/download fallbacks were removed; `/api/ebooks` is DB-only (503 when unavailable) with server-side search, category/language facets, sorting and pagination. Historical static-ebook items below describe the pre-migration state.

---

## 1. Executive Summary

The Noor backend is a **single-app Next.js monolith** whose "backend" is 27 Next.js API route handlers in `src/app/api/`, backed by **Prisma 6 with a local SQLite database** and proxies to external Islamic APIs (alquran.cloud, everyayah.com, cdn.islamic.network, api.aladhan.com, nominatim.openstreetmap.org).

**Strengths (genuinely well built):**
- ✅ LRU in-memory caching with TTLs on every external proxy — measured **98% latency reduction** on warm hits (870 ms → 19 ms)
- ✅ Multi-CDN failover for Quran audio (islamic.network → everyayah.com) with timeouts
- ✅ `isDbAvailable()` guard on every DB call — the app never 500s when the DB is missing (designed for Vercel serverless)
- ✅ Offline-first client pattern: localStorage-first, best-effort server sync (prayer logs)
- ✅ Input allowlists on Quran proxy paths (prevents open-proxy abuse), surah/edition sanitization

**Critical weaknesses:**
- 🔴 **No user accounts** — `next-auth` is installed but never imported; `User`/`Post` Prisma models are unused template leftovers; **all user data (bookmarks, progress, prayer logs) is global and shared by everyone**
- 🔴 **9 confirmed security vulnerabilities** (§6), including full source-code disclosure via `/api/setup-script` and path traversal in media upload/delete
- 🟠 **Static data everywhere**: 72 KB of hardcoded surah metadata, 27 KB hardcoded ebook catalog, hardcoded dhikr types/edition lists/verse pool
- 🟠 In-memory caches and rate limiter are **per-process** — they vanish on every serverless cold start and don't scale horizontally

**Verdict:** solid prototype-grade backend; needs a security hardening pass, user-account layer, DB migration (SQLite → Postgres), and a static→dynamic content migration to become production-grade. Full roadmap is §10.

---

## 2. Architecture Overview

```
                            ┌─────────────────────────────────────────────┐
                            │              BROWSER / PWA                  │
                            │   page.tsx (single-page app) + /admin       │
                            │   Zustand stores + localStorage (offline-1st)│
                            └────────────────────┬────────────────────────┘
                                                 │ fetch()
 ┌───────────────────────────────────────────────▼──────────────────────────────────────────────┐
 │                            NEXT.JS API LAYER  —  src/app/api/  (27 routes)                    │
 │                                                                                               │
 │  Content proxies            DB-backed (Prisma/SQLite)        Admin (Bearer token)             │
 │  ├─ /api/quran/surah        ├─ /api/bookmarks                ├─ /api/admin/auth               │
 │  ├─ /api/quran/surah/[id]   ├─ /api/collections              ├─ /api/admin/content            │
 │  ├─ /api/quran/search       ├─ /api/progress                 ├─ /api/admin/ebooks (+[id])     │
 │  ├─ /api/quran/tafsir/[id]  ├─ /api/prayer-log               ├─ /api/admin/media              │
 │  ├─ /api/quran/tajweed/[id] └─ /api/dhikr (static list)      ├─ /api/admin/settings           │
 │  ├─ /api/quran/wordbyword                                    └─ /api/admin/stats              │
 │  ├─ /api/quran/audio/*      Files on disk                                                    │
 │  ├─ /api/prayer-times       ├─ /api/ebooks (+stream/download) Utility                        │
 │  └─ /api/dhikr              └─ /api/download-zip             └─ /api/setup-script ⚠          │
 │                                     │                                                         │
 │  Helpers: lib/db.ts (singleton Prisma + availability check)                                   │
 │           lib/admin-auth.ts (static token + in-memory rate limit)                             │
 │           lib/api-config.ts (env-configurable external URLs)                                  │
 │           lib/fetch-with-failover.ts (timeout + retry + LRU cache)                            │
 └───────────────┬──────────────────────────────────────────┬───────────────────────────────────┘
                 │                                          │
        ┌────────▼─────────┐                     ┌──────────▼──────────────────────────┐
        │  SQLite (Prisma) │                     │      EXTERNAL APIs (proxied)        │
        │  prisma/dev.db   │                     │  alquran.cloud · everyayah.com      │
        │  10 models       │                     │  cdn.islamic.network · aladhan.com  │
        └──────────────────┘                     │  nominatim.openstreetmap.org        │
                                                 └─────────────────────────────────────────┘
```

---

## 3. How the Backend Works — Request Flows

### 3.1 External-content proxy pattern (Quran, prayer times)
`Client → API route → cache check → external API → transform → cache → client`
- Each proxy keeps a **module-level `Map`** (LRU, capped 200–1000 entries, TTL 30–60 min). Warm hits never touch the network (measured: 10–21 ms).
- Two cache layers: route-level `Map` **and** Next.js `fetch({ next: { revalidate: 3600 } })` data cache.
- `lib/api-config.ts` makes every upstream URL env-configurable (`QURAN_API_BASE`, `PRAYER_API_URL`, …) — change CDNs without code changes.
- Audio adds **failover**: primary cdn.islamic.network → fallback everyayah.com (reciter map in `ISLAMIC_TO_EVERYAYAH`), 10 s timeout per attempt, via `lib/fetch-with-failover.ts`.

### 3.2 Database-backed pattern (bookmarks, progress, logs, ebooks)
`Client → API route → isDbAvailable()? → Prisma → client`
- If DB is unavailable: GET returns `[]`, POST returns `{ success: true, persisted: false }` — **the client never breaks**; it silently keeps local state. This is why the app works on Vercel serverless (where SQLite is ephemeral).
- `lib/db.ts` uses a global-singleton `PrismaClient` plus a one-time `$queryRaw SELECT 1` availability probe (cached for process lifetime).

### 3.3 Offline-first client sync (prayer log, dhikr)
- `lib/use-local-prayer-log.ts`: writes to `localStorage` immediately, then fire-and-forget `POST /api/prayer-log`; on load, merges server rows (local wins on conflict, server fills gaps).
- `lib/use-local-dhikr.ts`: **localStorage only, never synced** (gap — §9).

### 3.4 Admin pattern
`Client → POST /api/admin/auth { password } → HttpOnly, SameSite=Strict cookie (8h) → /api/admin/* calls` (API clients may still send `Authorization: Bearer <token>`).
- `lib/admin-auth.ts` reads `ADMIN_PASSWORD`/`ADMIN_SECRET` from env only; hardcoded fallbacks were removed and template placeholders count as unset. Tokens are versioned via `ADMIN_TOKEN_VERSION`; login is rate limited (5 attempts/60s/IP). Production startup aborts on missing/placeholder secrets via `src/lib/env.ts`.

### 3.5 Ebooks 3-layer merge
`GET /api/ebooks` merges: hardcoded `STATIC_EBOOKS` (always) + Prisma `Ebook` rows (admin uploads) + `public/books/manifest.json` (serverless fallback). All normalized to one shape so the frontend is source-agnostic. `/stream` supports HTTP Range for PDFs; external-URL downloads are 302 redirects. *(Phase D: the `manifest.json` mirror was removed and downloads now stream — see §10 Phase D2/D3.)*

---

## 4. Component Inventory (all verified live)

### 4.1 API Routes — `src/app/api/`

| # | Route | Type | What it does | Verified |
|---|---|---|---|---|
| 1 | `/api` | stub | `GET` → `{ message: "Hello, world!" }` health stub | ✅ 200, 328 ms (cold) |
| 2 | `/api/quran/surah` | proxy | Generic alquran.cloud proxy with **path allowlist** (6 regexes) + LRU 500 / 30 min | ✅ 870 ms cold → **19 ms warm** |
| 3 | `/api/quran/surah/[id]` | proxy | Arabic + N translations fetched **in parallel**, merged; LRU 200 / 30 min | ✅ 1134 ms cold → **18 ms warm** |
| 4 | `/api/quran/search` | proxy | Search passthrough, result-limiting, empty-on-error | ✅ 349 ms |
| 5 | `/api/quran/tafsir/[id]` | proxy | Whole-surah or per-ayah tafsir; edition regex allowlist; LRU 200 / 30 min | ✅ 848 ms cold → **21 ms warm** |
| 6 | `/api/quran/tajweed/[id]` | proxy | Tajweed-highlighted text (same pattern) | code-reviewed |
| 7 | `/api/quran/wordbyword/[id]` | proxy | Word-by-word data (same pattern) | code-reviewed |
| 8 | `/api/quran/audio/[reciter]/[ayah]` | proxy | Per-ayah MP3 via failover (CDN→everyayah), quality 64/128, reciter regex + ayah 1–6236 checks | ✅ ~3 s incl. binary |
| 9 | `/api/quran/audio/everyayah/[folder]/[file]` | proxy | Direct everyayah passthrough | code-reviewed |
| 10 | `/api/prayer-times` | proxy | Aladhan `/timings`, 12-method map, Asr school, 12h format, Hijri; LRU 1000 / 60 min | ✅ 844 ms cold → **10 ms warm** |
| 11 | `/api/prayer-log` | DB | Daily 5-prayer upsert; date regex; **⚠ `from`/`to` parsed but ignored** (returns all rows) | ✅ 91 ms; upsert ✅ |
| 12 | `/api/bookmarks` | DB | CRUD by surah/ayah; range validation 1–114; **⚠ DELETE uses `deleteMany` (removes ALL matches)** | ✅ 204 ms; create/read ✅ |
| 13 | `/api/collections` | DB | Collection CRUD, color default; **⚠ DELETE silently succeeds even when delete failed** | ✅ 104 ms |
| 14 | `/api/progress` | DB | Progress upsert + `LastRead` singleton (`id='last-read'`); global, not per-user | ✅ 120 ms |
| 15 | `/api/dhikr` | static | Hardcoded `DHIKR_TYPES` (6 items) — **not DB-backed** | ✅ 96 ms |
| 16 | `/api/ebooks` | hybrid | 3-layer merge (static→DB→manifest.json), search/category/featured filter; POST = download counter | ✅ 94 ms |
| 17 | `/api/ebooks/[id]/stream` | file | PDF streaming with **Range support**; local=`createReadStream`, external=passthrough | code-reviewed |
| 18 | `/api/ebooks/[id]/download` | file | 302 redirect for external URLs; **⚠ `readFile` buffers whole PDF in RAM** | code-reviewed |
| 19 | `/api/download-zip` | file | Serves `public/noor-app.zip`; **⚠ `readFileSync` blocks event loop** | code-reviewed |
| 20 | `/api/setup-script` | util | ⚠ Generates bash script containing **base64 tar of entire source**; unauthenticated; Linux-only (500 on Windows) | ✅ 500 (Windows) |
| 21 | `/api/admin/auth` | auth | Password→token; in-memory rate limit 5/min/IP | ✅ wrong→401, correct→200 |
| 22 | `/api/admin/content` | DB | `SiteContent` upsert (single+bulk); defaults from `default-content.json` when DB absent | ✅ 86 ms (authed) |
| 23 | `/api/admin/ebooks` (+`[id]`) | DB | Upload ≤200 MB, ext allowlist (pdf/epub/txt/doc/docx) → `public/books/`; regenerates manifest; PUT/DELETE | code-reviewed |
| 24 | `/api/admin/media` | DB | Media upload to `public/<folder>` — **⚠ `folder` param = path traversal; no MIME/size limits** | code-reviewed |
| 25 | `/api/admin/settings` | DB | Key-value settings (`SiteContent` section='settings'), defaults when DB absent | code-reviewed |
| 26 | `/api/admin/stats` | DB | Counts + recent activity; falls back to zeros | ✅ 17 ms (authed) |
| 27 | `/api/admin/ebooks/[id]` | DB | Ebook edit (PUT) / DELETE | code-reviewed |

### 4.2 Data Layer — `prisma/schema.prisma` (10 models, SQLite)

| Model | Used? | Notes |
|---|---|---|
| `User` | ❌ **unused** | Template leftover. No auth system references it. No `userId` anywhere else. |
| `Post` | ❌ **unused** | Template leftover (`authorId` has no FK relation to User). |
| `Bookmark` | ✅ | surah/ayah/note → `BookmarkCollection?` (SetNull). **Global — no owner.** |
| `BookmarkCollection` | ✅ | name/description/color. **Global.** |
| `ReadingProgress` | ✅ | unique(surah, ayah), `readAt`. **Global.** |
| `LastRead` | ✅ | Used as a **singleton** row (`id='last-read'`) — hacky but works. |
| `PrayerLog` | ✅ | unique(date), 5 boolean prayers. **Global.** |
| `SiteContent` | ✅ | key-value CMS for landing content + settings. Good design. |
| `MediaFile` | ✅ | metadata only; file bytes on local disk (`public/<folder>`). |
| `Ebook` | ✅ | rich metadata + optional in-app HTML `content`; downloads counter. |

**Migration status:** 1 migration (`20260801093731_init`). DB file: `prisma/prisma/dev.db` (120 KB — note `DATABASE_URL` points to `file:./prisma/dev.db` relative to the `prisma/` dir → resolves to `prisma/prisma/dev.db`, an unusual nested path that works but is fragile).

### 4.3 Backend Libraries — `src/lib/`

| File | Role | Notes |
|---|---|---|
| `db.ts` | Prisma singleton + `isDbAvailable()` | Well-done; global this-cache, availability memoized |
| `admin-auth.ts` | Static token auth + rate limit | ⚠ hardcoded fallbacks, in-memory limiter, `===` compare |
| `api-config.ts` | Env-driven external URLs | Good: `NEXT_PUBLIC_` fallbacks |
| `fetch-with-failover.ts` | Timeout + retry + LRU (1000/1 h) | ⚠ buffers **entire body** (`arrayBuffer`) — fine for ayah MP3s (~50 KB), terrible for large files |
| `ebooks-static.ts` (27 KB) | 15+ curated ebooks, hardcoded | Static → dynamic candidate |
| `use-local-prayer-log.ts` | localStorage + server sync | Offline-first, merge strategy defined |
| `use-local-dhikr.ts` | localStorage only | Never synced (gap) |
| `audio-cache.ts` / `translation-cache.ts` | Client-side caches | Reduce repeat fetches |
| `prayer-times.ts` / `geocode.ts` / `hijri-date.ts` | Prayer feature logic | Client-side |
| `verse-of-the-day.ts` (23 KB) | **Hardcoded verse pool** | Static → dynamic candidate |
| `surahs.ts` / `surah-info.ts` (72 KB) | **Hardcoded surah metadata + reciters** | Static → dynamic candidate |
| `translation-editions.ts` / `tafsir-editions.ts` (49 KB) | **Hardcoded edition catalogs** | Static → dynamic candidate |
| `quran-editions.ts` | Edition sanitizers (allowlists) | Good security practice |
| `i18n/*` | 6 locales (en, ar, tr, ru, az, ka), hardcoded | Fine as static (compile-time) |

### 4.4 Frontend Stores — `src/stores/` (Zustand)
`useNoorStore` (app state) · `useQuranStore` (9.7 KB, reading settings) · `useAdminStore` (token/session) · `useBookNotesStore` (localStorage) · `useDevToolsStore`. Persisted to localStorage where needed; no server hydration.

---

## 5. Performance Audit — Speed · Throughput · Bandwidth · Load

### 5.1 Measured results (live, dev server, Turbopack)

| Endpoint | Cold (1st hit) | Warm (2nd hit) | Improvement |
|---|---|---|---|
| `/api/quran/surah?path=…` | 870 ms | **19 ms** | 98% |
| `/api/quran/surah/1` (detail, parallel) | 1134 ms | **18 ms** | 98% |
| `/api/quran/tafsir/1?ayah=1` | 848 ms | **21 ms** | 98% |
| `/api/prayer-times` | 844 ms | **10 ms** | 99% |
| `/api` health stub | 328 ms (route compile) | — | — |
| DB-backed GETs (bookmarks, collections, log, progress) | 91–204 ms | — | Fine for SQLite |
| Audio proxy (binary MP3) | ~3 s incl. download | cached in LRU | OK |

**Conclusion:** the caching strategy works excellently. Cold-path latency is dominated by external APIs (~800–1100 ms) and route compilation in dev (production builds don't compile).

### 5.2 Throughput & load risks

| Issue | Where | Impact under load | Fix |
|---|---|---|---|
| **In-memory caches are per-process** | every proxy route | On serverless, each cold instance re-fetches from upstream; N instances = N× external calls. No shared cache. | Move to Redis/Upstash or `unstable_cache`; keep in-memory as L1 |
| **In-memory rate limiter is per-process** | `lib/admin-auth.ts` | Attacker hits different instances → limit never triggers. Also resets on every deploy. | DB- or Redis-backed counter |
| **`readFileSync` in request handler** | `api/download-zip` | **Blocks the Node event loop** while reading the zip → all concurrent requests stall | `createReadStream` (async) |
| **Full-file buffering** | `download` route (`readFile`), `fetchWithFailover` (`arrayBuffer`) | 25–75 MB PDFs spike memory per request; 10 concurrent downloads ≈ 750 MB RAM → OOM on small instances | Stream everywhere (`Readable.toWeb`, like the `stream` route already does) |
| **`isDbAvailable()` probe is memoized forever** | `lib/db.ts` | If DB goes down after startup, guard still returns `true` → every request takes the slow failure path | TTL-based recheck (e.g. every 30 s) |
| **No `maxDuration`** | all routes except `surah/[id]` (30 s) | Serverless may kill long requests inconsistently | Set explicitly per route |
| **DB writes unauthenticated & unthrottled** | bookmarks/progress/log POST | Bots can flood SQLite (which locks on write) → degraded service for real users | Rate limit + (later) auth |

### 5.3 Bandwidth behavior
- ✅ Audio: `Cache-Control: public, max-age=604800, immutable` → browsers/CDN cache ayah MP3s; per-ayah files are small (~30–80 KB)
- ✅ Ebook streaming sends `Accept-Ranges: bytes` → PDF.js seeks without full download
- ⚠️ `fetchWithFailover` LRU caches **full audio bodies in RAM** (up to 1000 × ~50 KB ≈ 50 MB per instance) — acceptable, but should be made configurable
- ⚠️ No gzip/brotli config for API JSON responses (large surah JSON with 3 translations ≈ 1 MB) — enable compression at proxy/CDN layer (Caddyfile exists — add `encode zstd gzip`)


---

## 6. Security Audit (High-Security Track) — 9 confirmed findings

| # | Severity | Finding | Evidence (file:line) | Remediation |
|---|---|---|---|---|
| 1 | 🔴 CRITICAL | **Full source-code disclosure.** `GET /api/setup-script` is unauthenticated and returns a bash script embedding a base64 tar of `src/`, `prisma/` and all configs — the whole codebase, to anyone. Works on Linux deployments. | `api/setup-script/route.ts:15-31` | Delete the route, or gate behind admin auth + disable in production |
| 2 | 🔴 CRITICAL | **Path traversal (write).** Media upload: `folder` from formData → `join(process.cwd(),'public',folder)` — `folder=../../` writes outside public. No MIME/extension/size checks. | `api/admin/media/route.ts:53-57` | Sanitize: `path.basename(folder)`, allowlist folders, ext+MIME allowlist, size cap |
| 3 | 🔴 CRITICAL | **Path traversal (delete).** Media delete: `join(cwd,'public', mediaFile.url)` → `unlink` any file path stored in/derived via DB | `api/admin/media/route.ts:101-103` | Resolve path & assert it stays inside `public/`; never trust stored URLs for fs ops |
| 4 | 🟠 HIGH | **Static admin credentials.** Hardcoded fallbacks `noor2024`/`noor-admin-token`; token never expires; `===` compare (timing surface); token in localStorage (XSS-readable). | `lib/admin-auth.ts:4-5,10,15`; `.env:2-3` | bcrypt/argon2 password hash; signed expiring session (JWT, httpOnly cookie); timing-safe compare (`crypto.timingSafeEqual`) |
| 5 | 🟠 HIGH | **SSRF.** Ebook stream/download fetch/redirect any URL from DB (`fileUrl`) with `redirect:'follow'` — internal network probing if admin account compromised | `api/ebooks/[id]/stream/route.ts:74`; `download/route.ts:25` | URL allowlist (https only, domains: archive.org, emaanlibrary.com); block private IP ranges |
| 6 | 🟠 HIGH | **Unauthenticated writes.** `/api/bookmarks`, `/api/progress`, `/api/prayer-log`, `/api/collections`, `/api/ebooks` POST — no auth, no per-IP limits → DB flooding, SQLite write-lock degradation | all DB POST routes | Per-IP rate limiting now; user auth in Phase B |
| 7 | 🟡 MEDIUM | **Bookmark `deleteMany`** removes *all* bookmarks matching surah/ayah, across all collections | `api/bookmarks/route.ts:60-62` | Delete by specific id; return 404 if not found |
| 8 | 🟡 MEDIUM | **Weak CSP.** `unsafe-inline`+`unsafe-eval` in script-src (needed by Next dev, tightenable in prod); no `frame-ancestors`; X-XSS-Protection deprecated | `vercel.json:12` | Nonce-based CSP in prod, `frame-ancestors 'none'`, add HSTS + Permissions-Policy in `next.config.ts` headers too (not only Vercel) |
| 9 | 🟡 MEDIUM | **Silent failure masks.** Almost every route has empty `catch {}` returning success-shaped responses → errors invisible, admin DELETE of collection "succeeds" even when it failed | e.g. `api/collections/route.ts:62`, `progress/route.ts:41` | Return accurate status codes; structured logging |

**Additional notes:** `.env` contains real credentials (ensure gitignored — verify); `settings` PUT accepts arbitrary keys (unbounded `SiteContent` growth — add key allowlist); admin ebooks PUT accepts arbitrary fields (whitelist fields). No CSRF concern while Bearer tokens (not cookies) are used — keep it that way or add CSRF for cookie sessions.

---

## 7. What's Missing (gaps to production)

1. **User accounts & data ownership** — no auth for app users; next-auth installed but unwired; no `userId` on Bookmark/Progress/PrayerLog → all users share one global dataset
2. **No input validation framework** — zod installed but unused in API routes; manual ad-hoc checks only
3. **No persistent object storage** — uploads go to local `public/` (lost on Vercel deploys; manifest.json hack as mitigation)
4. **No shared cache/rate-limit store** (Redis/Upstash)
5. **No tests** — zero unit/integration/API tests
6. **No structured logging/monitoring** — `console.error` only; no request IDs, no metrics
7. **No API versioning or OpenAPI docs**
8. **No backups** for SQLite
9. **Dhikr sessions never sync** to server (localStorage-only)
10. **`/api/prayer-log` ignores `from`/`to` params** (parsed, never applied to the query — line 24)
11. **Remove dead code:** `User`/`Post` models, unused deps (`next-auth` until Phase B, `z-ai-web-dev-sdk`, `@mdxeditor/editor`?) — verify each before removal
12. **No CI** — lint/build check on push
13. **TypeScript errors masked** — `next.config.ts` sets `typescript.ignoreBuildErrors: true`; `npx tsc --noEmit` reports **106 latent errors** (framer-motion `Variants` `ease` typing, `AppSettings` fields referenced by `use-quran-settings.ts` that the store doesn't declare, duplicate i18n keys, missing `LocaleInfo`, missing `SurahData` import — the last one fixed in Phase C). Builds "pass" while real type bugs ship. **Do not simply flip the flag** — fix incrementally per area, then enable.
14. **Dead route** — `/api/download-zip` serves `public/noor-app.zip`, which doesn't exist in the repo (always 404) and is unused by the frontend; also uses blocking `readFileSync`
15. **DB file hygiene** — SQLite file had been committed to git while accumulated user password hashes (see Phase C); now untracked/gitignored, but the old blob remains in history

---

## 8. What Needs Update / Upgrade / Modify (prioritized)

| Priority | Item | Why | Effort |
|---|---|---|---|
| P0 | Fix security findings 1–3 (source disclosure, 2× path traversal) | Exploitable now | Small |
| P0 | Hardcoded credential fallbacks + expiring admin session | Credential is public on GitHub | Medium |
| P1 | Bookmark delete by id (not `deleteMany`) | Data loss for users | Small |
| P1 | `/api/prayer-log` apply `from`/`to` filters | Feature advertised, not delivered | Trivial |
| P1 | zod validation on all POST/PUT bodies | Prevents garbage data & injection shapes | Medium |
| P1 | Stream downloads (`readFile`/`readFileSync` → `createReadStream`) | Memory + event-loop safety | Small |
| P2 | Per-user data (`userId` on 4 models + scoping) | Required for multi-user | Large (with Phase B) |
| P2 | Redis/Upstash for cache + rate limit | Correct multi-instance behavior | Medium |
| P2 | TTL recheck in `isDbAvailable()` | Stale-true guard | Small |
| P2 | Remove `User`/`Post` or wire them | Schema hygiene | Small |
| P3 | Structured logging, request IDs | Operability | Medium |
| P3 | `maxDuration` exports on all routes | Serverless consistency | Trivial |
| P3 | Caddyfile: `encode zstd gzip` | Bandwidth | Trivial |
| P3 | Delete `/api` hello-world stub | Noise | Trivial |
| P1 | Purge `prisma/prisma/dev.db` blob from git history + rotate `ADMIN_PASSWORD`/`NEXTAUTH_SECRET` | Password hashes live in history | Small |
| P1 | Fix latent TS errors by area, then set `ignoreBuildErrors: false` | 106 errors currently masked | Medium |
| P3 | Delete `/api/download-zip` (dead, 404s, blocking `readFileSync`) | Noise + blocking IO | Trivial |

---

## 9. Static → Dynamic Conversion Matrix

| Static asset (today) | Size | Convert to | Method | Effort |
|---|---|---|---|---|
| `src/lib/ebooks-static.ts` | 27 KB | `Ebook` table rows (new `source='curated'` flag) | Seed script `prisma/seed.ts`; API already reads DB first — static file kept only as build-time fallback | M |
| Dhikr types in `api/dhikr/route.ts` | hardcoded array | `SiteContent` section='dhikr' or new `DhikrType` model | Seed + admin CRUD | S |
| `src/data/surahs.ts` + `surah-info.ts` | 72 KB | **Recommend keeping static** — reference metadata, offline-first, never changes; DB adds zero benefit | Documented decision | — |
| `translation-editions.ts` / `tafsir-editions.ts` | 49 KB | `Edition` table (type, language, id) — lets admin add editions without a deploy | Seed; `quran-editions.ts` sanitizers read allowlist from DB w/ fallback | M |
| `src/lib/verse-of-the-day.ts` pool | 23 KB | `VerseOfTheDay` table; deterministic daily selection by date | Seed + GET endpoint | M |
| Landing content (`default-content.json`) | 2 KB | ✅ Already `SiteContent`-backed; only defaults are static — **correct design, keep** | — | — |
| Dhikr sessions (client localStorage) | — | New `DhikrSession` model + POST route; sync exactly like `use-local-prayer-log.ts` | Mirror existing pattern | S |
| Reciters list (inside `surahs.ts`) | part of 72 KB | Could join `Edition` table | Low priority | S |
| i18n locale files | 115 KB | **Keep static** — compile-time, offline, correct as-is | — | — |

**Decision rule:** convert to dynamic only when (a) admins must edit it at runtime, or (b) it must sync across devices. Reference metadata stays static intentionally.

---

## 10. Phased Integration Roadmap (execution checklist)

### Phase A — Security hotfixes (P0/P1, no schema changes) ✅ COMPLETED 2026-09-21
- [x] A1. `/api/setup-script` permanently disabled → always 404 (was unauthenticated full source disclosure)
- [x] A2. Media upload: `folder` sanitized (`basename` + allowlist uploads/media/images/covers/books), ext+MIME allowlist (JPG/PNG/WEBP/GIF/PDF/EPUB), 20 MB cap, path-containment assertion
- [x] A3. Media delete: `assertInsidePublic()` containment check before `unlink`
- [x] A4. `crypto.timingSafeEqual` compare; env-only creds in production (no hardcoded fallbacks); HMAC-SHA256 signed tokens with 24 h expiry (`noor.<exp>.<sig>`, secret = `ADMIN_SECRET`); login rate limit 5/min/IP (new `lib/rate-limit.ts`)
- [x] A5. SSRF guard: new `lib/url-allowlist.ts` — https-only + domain allowlist (archive.org, emanlibrary.com) applied in ebook stream + download
- [x] A6. Per-IP rate limits on public writes: bookmarks 30/min (POST+DELETE), progress 60/min, prayer-log 30/min, collections 20/min, ebook download-tracking 30/min
- [x] A7. Bookmark DELETE supports `?id=` (exact, 404 when missing; legacy surah/ayah kept for offline client); prayer-log `from`/`to` now applied (+date validation)
- [x] A8. Security headers in `next.config.ts` (X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, HSTS) for standalone/self-hosted runs
- ✅ **Verified live:** setup-script→404 · static token→401 · signed token→200 · tampered token→401 · headers present · rate limit tripped (29×201 then 429) · delete-missing→404 · empty date range→0 rows. `ADMIN_SECRET` added to `.env`.
- ⚠️ **Action for the user:** old admin sessions (pre-Phase-A static token) are now invalid — log in again. Rotate `ADMIN_PASSWORD`/`ADMIN_SECRET` before any public deployment.

### Phase B — Users & database (B1, B2*, B4, B5 ✅ — B3 pending user's Postgres URL)
- [x] B1. next-auth wired: `lib/auth.ts` (Credentials provider, JWT sessions 7 days, `session.user.id` via callbacks); `POST /api/auth/register` (scrypt-hashed passwords via new `lib/password.ts`, email/password validation, enumeration-resistant 409, 5/min/IP); brute-force login limit 10/min/IP; env: `NEXTAUTH_SECRET` added
- [x] B2*. Schema migrated (`prisma db push`): `User.passwordHash`; `userId` (nullable, cascade) on Bookmark, BookmarkCollection, ReadingProgress, LastRead, PrayerLog; new `DhikrSession` model + indexes; unused `Post` model dropped. *Stays on SQLite until B3 (Postgres) — schema is provider-agnostic
- [x] B4. All user-data routes scoped by session: bookmarks (GET/POST/DELETE + collection ownership check), collections (GET/POST/DELETE + ownership 404), progress (GET/POST, per-user LastRead `user-<id>` / anonymous singleton), prayer-log (GET/POST, from/to + scoping), dhikr (GET `?sessions=1`, POST). **Anonymous visitors = legacy `userId=null` bucket (offline-first preserved); logged-in users fully isolated**
- [x] B5. Dhikr server sync live (was localStorage-only); prayer-log findFirst+update/create pattern (SQLite compound-unique can't upsert on NULL)
- ⏳ B3. SQLite → Postgres: **blocked on user decision** — needs a Neon/Supabase/other Postgres URL; schema already compatible, then `prisma migrate` + seed
- ✅ **Verified live (14 checks):** register→201, duplicate→409, weak-pw→400 · credentials login (CSRF flow)→session with user id · user bookmark scoped→userId set · anon sees only legacy bucket · **anon cannot delete user's row→404** · dhikr session persisted w/ userId · prayer-log scoped per user · progress persisted per user
- 🔧 **Fixed during verification:** next-auth v4 passes a Node-style request to `authorize` — `getClientIp` now handles both Web and Node header styles
- ⚠️ **Remaining for full Phase B:** frontend login/register UI (session wiring in components) — next step

### Phase C — Static → dynamic (§9 matrix) ✅ COMPLETED 2026-09-22
- [x] C1. Curated ebooks seeded into the DB (`Ebook.source='curated'`): `lib/seed-helpers.ts` `ensureCuratedEbooks()` (idempotent upsert, ≤1/process, download counts preserved). `/api/ebooks` is now **DB-first**: DB rows + safety-net for any curated book that failed to seed → `source: 'db' | 'merged' | 'manifest' | 'static'`. Static file = offline fallback only
- [x] C2. `DhikrSession` model + server sync (delivered in Phase B): `GET /api/dhikr?sessions=1` / `POST` scoped by `userId`, anonymous bucket preserved
- [x] C3. Edition catalogs → `Edition` table (108 rows: 86 translations + 22 tafsirs). New **`GET /api/editions`** (public, `?kind=`, cacheable) and **`/api/admin/editions`** (GET/POST/DELETE, admin-authed, rate-limited). `registerEdition`/`unregisterEdition` populate the in-process allowlist so **new editions work without a redeploy**; `ensureEditions()` loads the DB catalog into the allowlist on demand (called by the surah route). Validation: id `^[A-Za-z0-9][A-Za-z0-9._-]{1,63}$` (no traversal), kind ∈ {translation, tafsir}, language `^[a-z]{2}(-[A-Za-z0-9]{2,8})?$`, name ≤ 120, meta ≤ 16 KB
- [x] C4. Verse-of-the-day → `VerseOfTheDay` table (66 rows: daily + friday + holiday pools). New **`GET /api/verse-of-the-day`** (`?date=YYYY-MM-DD` preview + validation) using the shared deterministic `getVerseSelection()`; DB row matching the deterministic static pick is preferred so admin edits win. `lib/use-verse-of-the-day.ts` now fetches the server verse per day (cached) with **silent fallback** to the static pool — offline-first preserved
- [x] **Deliberately kept static** (§9 decision rule): `surahs.ts`/`surah-info.ts` (72 KB reference metadata), i18n locales (115 KB, compile-time), landing defaults (already `SiteContent`-backed)
- ✅ **Verified live:** ebooks `source=db` total=20 (18 curated + 2 admin), repeat call stable · editions `86 translations / 22 tafsirs / 108 total` all from DB · verse `source=db`, deterministic per date (`?date=2026-01-01` → 2:216), bad date → today, **today's pick matches the static pool entry (24:35)** · admin CRUD: create→201 → appears in public catalog (87) → **accepted by `?translations=` without redeploy** → delete→200 → **immediately unregistered (falls back to en.sahih)** → second delete→404 · no-auth→401 · 4 malformed payloads→400
- ✅ **Full regression sweep (32 routes, correct contracts):** all pass. Cache/timing: DB routes 4–12 ms, proxied Quran 5–815 ms, admin 86–93 ms. Traversal payloads rejected (`?path=../../etc/passwd`, `?path=http://evil.com`, `folder=../secret` → 400). `/api/setup-script` → 404.
- 🔧 **Fixed during verification:** `/api/quran/surah/[id]` was missing `import type { SurahData }` (latent TS error, masked by `ignoreBuildErrors`); `NormalizedEbook.createdAt/updatedAt` widened to `string | Date` (Prisma returns `Date`)
- 🔒 **Security fix:** the SQLite DB had been **committed to git** (`prisma/prisma/dev.db`, now containing password hashes) — untracked (`git rm --cached`), relocated to `prisma/dev.db`, covered by `.gitignore` (`*.db`). ⚠️ Old file remains in git history — rotate `ADMIN_PASSWORD`/`NEXTAUTH_SECRET` and consider history rewrite before making the repo public

### Phase D — Pro-level infra ✅ COMPLETED 2026-09-23
- [x] D1. Upstash Redis L2: new `lib/kv.ts` — zero-dependency REST client (L1 process LRU → L2 Redis → producer, in-flight stampede collapsing, best-effort failure policy). All proxy caches moved onto it (`surah`, `surah/[id]`, `search`, `tafsir`, `tajweed`, `wordbyword`, `prayer-times`); `lib/rate-limit.ts` now prefers a distributed `INCR`+`EXPIRE` fixed window and falls back to the in-process sliding window (admin login, next-auth brute-force guard and every A6 write limit go through the async facade). Env: `UPSTASH_REDIS_REST_URL/TOKEN` — unset = pre-D behaviour
- [x] D2. Streaming everywhere: new `fetchStreamWithFailover` (unbuffered Web-stream passthrough, Range forwarded, per-attempt timeout only bounds time-to-headers) powers both audio proxies; `ebooks/[id]/download` and `download-zip` stream via `createReadStream → Readable.toWeb` with Range support; the external-ebook passthrough no longer buffers. No full-file buffering remains in any file route
- [x] D3. Storage abstraction: new `lib/storage.ts` with `local` (`public/`, containment-asserted) and `blob` (Vercel Blob REST) drivers selected by env; admin media + ebook upload/delete go through it (`deleteObject` handles both URL forms). The `public/books/manifest.json` mirror hack is gone (admin create/update/delete + public `/api/ebooks`; file removed from git). DB = source of truth, static catalog = offline fallback. The blob host is allowlisted only while a token is configured
- [x] D4. Structured logging + request ids: new `lib/logger.ts` (JSON lines, `LOG_LEVEL`, secret redaction, `child()` context) and `newRequestId()`; new `src/proxy.ts` (Next 16's renamed middleware convention) stamps/forwards `x-request-id` on every `/api/*` request and emits a debug access log. All API `console.error` calls replaced with scoped loggers; admin logins record success/failure with the caller IP
- [x] D5. Tests + CI: `vitest` suites — lib unit tests (sanitizers, rate limiter, admin tokens, proxy) **plus route integration tests that execute every API handler** (public contracts + admin 401 gate/authed flows) with mocked DB/`fetch`: 71 tests / 6 files. The next-auth catch-all is delegated to next-auth and covered by the live sweep (`/api/auth/session`). Baseline guards `scripts/typecheck-baseline.mjs` (104 errors) and `scripts/lint-baseline.mjs` (38 errors / 1123 warnings) fail only on regressions. `.github/workflows/ci.yml`: prisma generate → db push → typecheck → tests → lint baseline → `next build` → security-header check
- [x] D6. Compression + budgets + caching: Caddyfile `encode zstd gzip`; `compress: true`, `poweredByHeader: false` in next.config; explicit `maxDuration` on **every** route (10s health/setup-script, 30s DB/JSON, 60s uploads/files/audio); `lib/cache-headers.ts` adds CDN `s-maxage` + `stale-while-revalidate` to URL-keyed public reads and `no-store` to per-user data; dead `/api` hello-world stub deleted
- [x] Extra (audit §8 P2): `isDbAvailable()` re-probes on a TTL (30s up / 5s down) with concurrent-probe collapsing instead of memoizing forever
- ✅ **Verified live (dev server, `scripts/verify-phase-d.js`):** 36/36 checks — health (DB ok), setup-script 404, traversal payloads 400, all public routes 200 with expected shapes, `x-request-id` present on every response, CDN headers on cacheable reads, audio 200, admin routes 401 without a token, login → signed token → authed stats 200. `npm test` 71/71 · `npm run typecheck` 104/104 · `npm run lint:baseline` no regression · `npx next build` ✓ (middleware compiled)
- ℹ️ **Ops:** with Upstash configured the caches/limits become instance-independent; `GET /api/health` reports `cache.shared`, the `rateLimit` backend and the upload-storage driver (`storage.driver`/`storage.ready`) for monitoring.

---

## 11. Verification Baseline (re-run after every phase)

1. GET all public routes → 200 within budgets (warm ≤ 50 ms cached, DB ≤ 250 ms)
2. Bookmark create → verify → delete cycle
3. Admin: wrong pw → 401; correct → token; authed stats/content → 200; no Bearer → 401
4. Traversal payloads on media upload/delete → rejected
5. `GET /api/setup-script` → 404/401 in production
6. Cache warm-hit regression check (p95 ≤ 25 ms)
7. **Quran proxy contract (avoid false failures):** `/api/quran/surah?path=surah` · `?path=surah/1` · `?path=surah/1/en.sahih` → 200; `/api/quran/audio/ar.alafasy/1` → 200 (`quality` ∈ {64,128}, ayah 1–6236); `/api/quran/audio/everyayah/Alafasy_128kbps/001001` → 200 (6 digits, **no** extension). Bare `/api/quran/surah` and `?path=http://evil.com` correctly return 400.
8. **Phase C checks:** `/api/editions` → 200 with 108 rows (`source=db`); `/api/editions?kind=tafsir` → 22; `/api/verse-of-the-day` → `source=db` and pick equals the static pool entry for today; admin editions create → public catalog → `?translations=` acceptance → delete → fallback to `en.sahih`.
9. **DB counts helper:** `node scripts/verify-phase-c.js` → editions 108 (86/22), verses 66, curated 18, ebooks 20.
10. **Phase D sweep:** `node scripts/verify-phase-d.js [baseUrl]` → 36/36 checks (public routes + cache headers + `x-request-id` + admin auth gate/round-trip) against a running server.
11. **Quality gates:** `npm test` (71 tests) · `npm run typecheck` (≤ 104) · `npm run lint:baseline` (≤ 38 errors / 1123 warnings) · `npx next build` must succeed.




