# Noor — Architecture

> Definitive architecture reference for the Noor repository. Supersedes `public/ARCHITECTURE.md`, which describes the retired SQLite/hash-routing build. Paths are repo-relative. Verified against the codebase on 2026-11-08.

## Contents

1. [What Noor is](#1-what-noor-is)
2. [Tech stack](#2-tech-stack)
3. [Repository structure](#3-repository-structure)
4. [Routing and i18n](#4-routing-and-i18n)
5. [Data layer](#5-data-layer)
6. [Auth and security](#6-auth-and-security)
7. [API map](#7-api-map)
8. [Frontend architecture](#8-frontend-architecture)
9. [PWA and offline](#9-pwa-and-offline)
10. [Deployment](#10-deployment)
11. [Known quirks and gotchas](#11-known-quirks-and-gotchas)
12. [How to modify common things](#12-how-to-modify-common-things)

---

## 1. What Noor is

Noor is a Next.js 16 App Router Islamic super-app: a marketing landing page at `/`, a localized public website (English, Russian, Arabic), an installable PWA with prayer times, a Quran reader, an admin-managed Dhikr library (audio/video/read with Language/Type/Category filter panels, favorites, offline downloads), qibla, a DB-only admin-managed ebook library (server-side search, category/language facets, sort and pagination), a Hijri calendar and a local zakat calculator, plus a password-gated admin panel and a 69-route API. PostgreSQL behind Prisma is the system of record; NextAuth JWT sessions are revocable per device through a database `UserSession` row; Quran text and audio are proxied through server routes with CDN failover; Upstash Redis fronts a two-layer cache; the app deploys either to Vercel or to a Hostinger VPS as a standalone Node server behind Caddy.

## 2. Tech stack

| Layer | Technology | Notes |
|---|---|---|
| Framework | **Next.js 16.5.0** (App Router, Turbopack) | `next ^16.4.5`; `output: "standalone"`; type errors fail the build |
| UI runtime | React 19.3.1 | `react`/`react-dom` `^19.3.1` |
| Language and runtime | TypeScript; Node >= 20.9.0 (npm is the canonical package manager) | `typescript.ignoreBuildErrors: false`; engines in `package.json` |
| Styling | Tailwind CSS v4 | Tokens in `src/app/globals.css` via `@theme inline` and `@custom-variant dark` |
| i18n | next-intl 4.16.3 (`^4.14.8`) for the website; custom zustand dictionaries in-app | Six in-app locales; three routable website locales (section 4.3) |
| Database | PostgreSQL + Prisma (`prisma-client-js`) | Lazy singleton and availability guard in `src/lib/db.ts` |
| Auth | NextAuth v4 (stateless JWT + DB `UserSession` revocation); admin uses an HttpOnly HMAC cookie (Bearer for API clients) | `src/lib/auth.ts`, `src/lib/admin-auth.ts` |
| State | Zustand (persist) for client; TanStack Query for admin and Quran islands | Six stores (section 8.5) |
| Cache and limits | Upstash Redis REST L2 + in-process L1; Redis fixed-window or in-process sliding-window limits | `src/lib/kv.ts`, `src/lib/rate-limit.ts` |
| Email | Resend | `RESEND_API_KEY`, `EMAIL_FROM` |
| PWA | Custom service worker `noor-v1.8.0` + locale-aware manifest route | `public/sw.js`, `src/lib/manifest.ts`, `src/app/manifest.json/route.ts` |
| UI and motion | Radix primitives, lucide-react, Framer Motion | `src/components/ui/` |
| Observability | Sentry | `withSentryConfig` in `next.config.ts` |
| Deployment | Vercel or Hostinger VPS (standalone + Caddy + systemd) | Section 10 |

## 3. Repository structure

```text
noor-app/
├── src/
│   ├── app/
│   │   ├── layout.tsx            # Only <html>/<body>; fonts, providers, metadata, PWA wiring
│   │   ├── page.tsx              # Non-localized landing, locale="en", force-dynamic
│   │   ├── (app)/                # Auth-gated shell: account/
│   │   ├── (auth)/               # login, register, forgot/reset password, verify email (always dark)
│   │   ├── (main)/               # Empty route group
│   │   ├── [locale]/             # Localized public site and in-app views (SSG per locale)
│   │   └── api/                  # 56 route.ts handlers (section 7)
│   ├── components/               # landing/, noor/, quran/, admin/, ui/, pwa-register.tsx
│   ├── hooks/                    # Plain fetch/useEffect hooks (no TanStack Query hooks)
│   ├── stores/                   # useAdminStore, useNoorStore, useQuranStore, useBookNotesStore, ...
│   ├── lib/                      # auth, session-utils, password, admin-auth, db, kv, rate-limit, cache-headers, i18n/
│   ├── i18n/                     # next-intl routing.ts, request.ts, config.ts
│   ├── messages/                 # en, ru, ar, az, tr, ka next-intl catalogs
│   ├── proxy.ts                  # Next 16 proxy (was middleware): init + request id + next-intl
│   └── instrumentation.ts
├── prisma/                       # schema.prisma (PostgreSQL, 27 live models) + migrations/
├── public/                       # sw.js, offline.html, icons, noor-app.zip
├── messages/                     # Legacy next-intl copy (ar, bn, en, fr, id, ms, tr, ur)
├── scripts/                      # lint/typecheck baselines, deploy-hostinger.sh, create-zip.py
├── deploy/noor.service           # systemd unit for the VPS
├── Caddyfile                     # VPS reverse proxy, TLS, cache and security headers
├── docs/                         # BACKEND-AUDIT*.md, DEPLOY-HOSTINGER.md
├── .github/workflows/            # ci.yml, merge-gate.yml, deploy-hostinger.yml
├── next.config.ts                # next-intl plugin, Sentry, SWC shim, security headers + CSP
├── vercel.json                   # Cache headers for Vercel (CSP comes from next.config.ts)
└── package.json
```

**Gates.** `npm run lint && npm run typecheck && npm test && npm run build` must pass. Lint and typecheck are baseline-gated by `scripts/*-baseline.json`; counts may not grow. Tests are Vitest in `src/**/__tests__/*.test.ts` (node env, no real DB or network). `postinstall` runs `prisma generate`, so a fresh install needs a valid `prisma/schema.prisma`.

## 4. Routing and i18n

### 4.1 Website routing (next-intl)

- `src/i18n/routing.ts` is the live routing table: locales **en, ru, ar** only (default `en`), `localePrefix: 'always'`, and 21 pathname keys (20 localized + `/`, which stays `'/'` in every locale). Examples: `/quran` → `/القرآن` / `/куран`, `/prayer-times` → `/أوقات-الصلاة` / `/время-намаза`, `/account` → `/الحساب` / `/аккаунт`, and `/admin` → `/الإدارة` / `/админ`.
- Because the prefix is always present, an unprefixed URL is redirected to a locale-prefixed one. Do not assume `/` serves `src/app/page.tsx` under normal traffic.
- `src/proxy.ts` is the Next 16 proxy (renamed from middleware; Node.js runtime by default) with matcher `['/((?!_next|_vercel|.*\\..*).*)', '/api/:path*']`. It lazily runs `ensureInitialized()` once per process (a rejected init promise is cleared; init failures never block traffic), routes `/api/*` through `src/lib/request-proxy.ts` for `x-request-id` correlation and structured request logging, and delegates everything else to `createMiddleware(routing)`. **Important:** Next 16 re-runs the proxy on the internal target of a rewrite; the proxy marks requests with `x-noor-internal-rewrite` so the second pass serves the localized route instead of redirecting back (otherwise localized URLs loop with 307).

### 4.2 Rendering model

- Localized subpages declare `generateStaticParams()` over `routing.locales` and have no dynamic opt-out: they are statically generated per locale at build time.
- The landing routes are the exception: `src/app/page.tsx` and `src/app/[locale]/page.tsx` both export `dynamic = 'force-dynamic'`, which overrides prebuilding.
- `src/app/[locale]/layout.tsx` does not render `<html>/<body>`. It awaits `params`, calls `notFound()` on an unknown locale, loads messages with `getMessages({ locale })`, and wraps children in `NextIntlClientProvider`.

### 4.3 The known i18n split

Three locale sources exist and they do not agree:

| Source | Locales | Used by |
|---|---|---|
| `src/i18n/routing.ts` | en, ru, ar | Middleware and next-intl plugin (the only routable set) |
| `src/i18n/request.ts` | en, ru, ar | Re-exports the canonical website routing and navigation helpers |
| `src/lib/i18n` + `src/messages` | en, az, tr, ka, ru (app); en, ru, ar (website) | In-app shell (`useT`) plus next-intl JSON catalogs |

- The website is intentionally English/Russian/Arabic; `az`, `tr`, and `ka` message files remain in `src/messages` but are not routable by the website middleware.
- `src/i18n/request.ts` re-exports `src/i18n/routing.ts`, so client navigation helpers cannot drift from the middleware's locale list.
- The root layout renders `<html lang={locale} dir={dir}>` server-side: `src/proxy.ts` records the URL locale in `x-noor-locale`, so crawlers and no-JS clients get correct Arabic/Russian metadata. `src/components/html-dir-sync.tsx` still syncs the in-app zustand locale on non-localized routes (admin).
- Marketing pages use `useTranslations` (next-intl); `components/noor` and `components/quran` use `useT` from `src/lib/i18n`. Alignment of the two systems is pending.

### 4.4 Live reachability caveat

`localePrefix: 'always'` redirects unprefixed paths into `/[locale]/...`, so the non-localized duplicates at the app root (`/blog`, `/faq`, `/guides`, `/tutorials`, `/contact`, `/knowledge-hub`, the `(app)` and `(auth)` groups) are likely unreachable in normal traffic — inferred, not verified end to end. Verified against the dev server:

- `GET /admin` → 307 to `/en/admin`, and `/en/admin` (plus `/ru/админ`, `/ar/الإدارة`) → **200**. The admin page lives at `src/app/[locale]/admin/page.tsx` with a standalone dark wrapper; it is deliberately outside the `(app)` group so the next-auth gate does not block the admin password login.
- `GET /account` → 307 to `/en/account`, which returns 200. `src/app/[locale]/account/page.tsx` imports `AppLayout` but never renders it, so this route has **no app-shell header**.

## 5. Data layer

### 5.1 Engine and access pattern

- PostgreSQL only, via `DATABASE_URL`; Prisma generator `prisma-client-js`. SQLite and committed `*.db` files are prohibited (a past leak of password hashes).
- `src/lib/db.ts` exports a lazy Prisma singleton cached on `globalThis` outside production, plus a legacy `db` Proxy that binds methods.
- `isDbAvailable()` probes with `SELECT 1`, caches healthy for 30s and unhealthy for 5s, and collapses concurrent probes into one promise. Routes use it (or catch Prisma errors) to fall back to static data instead of failing.

### 5.2 Models by purpose (27 live models)

| Purpose | Models |
|---|---|
| Identity and access | `User`, `UserSession`, `EmailVerificationToken`, `PasswordResetToken` |
| Quran and reading | `Bookmark`, `BookmarkCollection`, `ReadingProgress`, `LastRead`, `Edition`, `Reciter`, `TajweedRule`, `VerseOfTheDay` |
| Worship and Dhikr | `PrayerLog`, `PrayerMethod`, `DhikrSession`, `DhikrContent`, `DhikrCollection`, `DhikrFavorite`, `DhikrProgress`, `IslamicEvent` |
| Content and catalog | `SiteContent`, `MediaFile`, `Ebook`, `BlogPost`, `AppConfig` |
| Audience and feedback | `NewsletterSubscriber`, `Feedback` |

Enums: `PostStatus` (DRAFT/PUBLISHED/ARCHIVED), `FeedbackType` (BUG/FEATURE/RATING/GENERAL/CONTACT), `FeedbackStatus` (OPEN/IN_PROGRESS/RESOLVED/CLOSED), `DhikrContentType` (audio/video/text).

- `User` holds an optional scrypt `passwordHash`, OAuth `provider`/`providerAccountId`, preferences JSON, 2FA fields, `rememberMe`, and `lastLoginAt`; it is the relation root for all user-owned data.
- `UserSession` is the revocation record: unique random token, IP/user agent/device/location, `lastActive`, `expiresAt`, `revokedAt`; indexed on userId, token, expiresAt, and lastActive.
- `SiteContent.value` is **JSON**, not a string, so arrays from `default-content.json` round-trip; indexed by section and `updatedAt`. `Feedback.userId` is a real FK with `onDelete: SetNull`, always derived from the session. `Bookmark.userId` is nullable (deleting the user cascades the bookmark); the `onDelete: SetNull` relation is `Bookmark.collection` on `collectionId`, so deleting a collection only nulls `collectionId`.
- Anonymous ownership is device-scoped through the signed `noor_anon` cookie (`resolveDataOwner`), never a shared `userId = NULL` bucket. User-scoped rows use nullable `userId` plus `anonymousId`; compound uniques with the non-null owner id prevent duplicates while the nullable signed-in key follows the established `ReadingProgress` pattern. `DhikrFavorite` and `DhikrProgress` add the same owner keys and cascade from both `User` and `DhikrContent`.
- `DhikrContent` belongs to zero or more admin-curated `DhikrCollection` rows via an implicit many-to-many relation; `featured`/`featuredOrder` drive the public featured rail without a hardcoded catalogue.
- `Ebook` is the **only** Library source: the static catalogue, its one-time seeder and every DB/static fallback were removed. Categories and languages are derived from the stored rows (`category` is free text and editable in admin), so no category table exists; `source` is historical metadata and not exposed publicly.
- The public Dhikr screen uses three single-select dropdown panels: **Language** and **Category** (admin collections; the UI calls them categories) refetch `/api/dhikr/library`, while **Type** (audio/video/read), **Favorites** and **Featured** filter the already-fetched groups client-side. Results render as grouped type sections instead of tabs; rails and the result count respect the active filters. Migration `20261206200000_seed_dhikr_categories` seeds the default category set; the library response includes empty categories with count 0 so the filter stays discoverable, and admins can rename, reorder or delete them.
- `KnowledgeArticle`, `Testimonial`, and `Job` were removed; background-job state lives in KV/Redis (`src/lib/job-queue.ts`), not Postgres.

### 5.3 Migration workflow

1. Edit `prisma/schema.prisma`; add explicit relations, `onDelete` behavior, and indexes for filtered/sorted columns.
2. Run `npm run db:migrate` to create a timestamped folder under `prisma/migrations/`, then commit it.
3. Never edit an applied migration; add a new one. Never commit `*.db` files or local database URLs.
4. Verify data-preserving changes (such as the `SiteContent.value` string-to-JSONB migration) by reading a row back at runtime — type-checks do not prove values survived.

## 6. Auth and security

### 6.1 User sessions

- NextAuth v4 with **stateless JWT** and a 30-day cookie `maxAge` ceiling. `PrismaAdapter` is not used: the schema has no NextAuth Account/Session models, and account linking is manual.
- Credentials login creates a DB `UserSession` and embeds its id in the JWT as `sessionId`. The DB row expires after 7 days by default and 30 days with "remember me"; the JWT ceiling is 30 days, so the row is authoritative and non-remember sessions are terminated at 7 days by the `jwt` callback.
- Every `jwt` callback looks up the `UserSession` row, throttled to once per 60s per session. A missing, revoked, or expired row returns `null` and destroys the cookie; DB errors **fail open**. The `session` callback exposes `user.id` and `currentSessionId`, which API routes use to scope data.
- Helpers in `src/lib/session-utils.ts`: `revokeUserSession` (ownership-checked), `revokeAllUserSessions` (optional exception; used after password reset), `validateSessionToken` (updates `lastActive`), and `cleanupExpiredSessions`.
- Passwords: Node async scrypt, N=16384, keylen 64, 16-byte salt, stored as `scrypt$<saltHex>$<hashHex>`, compared with `timingSafeEqual`; a precomputed dummy hash equalizes login timing for unknown accounts.
- Providers: credentials (requires `emailVerified`, 10 attempts/IP/60s), Google, and GitHub. The `signIn` callback performs manual linking: an existing account with a different provider is blocked; otherwise provider fields are updated and a `UserSession` created. GitHub logins resolve `/user/emails` with the OAuth token and accept only verified addresses (the public profile email is never trusted); Google requires `email_verified`. Unverified provider emails are rejected before any DB lookup, and addresses are lowercased before the unique lookup.

### 6.2 Admin auth

- Admin is separate from NextAuth. `src/lib/admin-auth.ts` reads `ADMIN_PASSWORD`/`ADMIN_SECRET` from env only; empty strings and template placeholders (`change-me…`, `noor2024`, …) are treated as unset, so admin login is disabled until real values are configured. There are no hardcoded development fallbacks. Production startup additionally aborts via `src/lib/env.ts` / `src/instrumentation.ts` if these (or `NEXTAUTH_SECRET`, `NEXTAUTH_URL`, `RESEND_API_KEY`, `EMAIL_FROM`) are missing or placeholder.
- Browser admin sessions use an HttpOnly, SameSite=Strict cookie (`noor_admin_session`, 8h TTL); the signed token is never exposed to JavaScript. Tokens are HMAC-SHA256 in the format `noor.<expMs>.<hexSig>`, versioned by `ADMIN_TOKEN_VERSION` (rotate to revoke all sessions) and verified with `timingSafeEqual`. API clients may still send `Authorization: Bearer <token>`; login is limited to 5 attempts/min/IP.
- Every `/api/admin/*` route except `GET`/`POST /api/admin/auth` calls `checkAdminAuth()` and returns 401 otherwise. `GET /api/admin/auth` is a no-store session probe returning `{ authenticated: boolean }`; the panel checks it on mount so a persisted client flag cannot outlive the cookie (8h TTL or `ADMIN_TOKEN_VERSION` rotation), and any 401 from an admin query/mutation also clears the flag and returns to the login screen.

### 6.3 Rate limiting and caching primitives

- `checkRateLimit()` prefers Redis fixed windows (`SET NX EX` + `INCR`) and falls back to an in-process sliding-window Map when Redis is unconfigured or returns null. `rateLimitBackend()` reports `redis` or `memory` on health. `getClientIp()` ignores `X-Forwarded-For` unless `TRUSTED_PROXY_COUNT` is set to the number of proxies in front (1 for Caddy/Vercel), then takes the right-most untrusted hop; spoofed client-supplied entries are ignored.
- `src/lib/kv.ts` uses Upstash REST over plain `fetch` (1500ms timeout; failures return null and never throw). A per-process L1 Map (max 500 entries, TTL, LRU-ish eviction) fronts Redis L2. `cachedJson` is cache-aside with an in-flight map that collapses concurrent producers; `kvDelete` clears both layers; `incrWithWindow` backs distributed limits.
- `src/lib/cache-headers.ts` centralizes `cdnCacheHeaders(ttl)` (`public, s-maxage=<ttl>, stale-while-revalidate=<ttl*2>`) and `NO_STORE` (`no-store`). Per-user and admin responses use `NO_STORE`.

### 6.4 HTTP headers and CSP

| Layer | Headers |
|---|---|
| `next.config.ts` (all deployments) | `X-Frame-Options: SAMEORIGIN`; `X-Content-Type-Options: nosniff`; `Referrer-Policy: strict-origin-when-cross-origin`; `Permissions-Policy` (camera/mic/payment/usb denied, geolocation self); HSTS `max-age=63072000; includeSubDomains; preload`; **Content-Security-Policy** |
| `vercel.json` (Vercel only) | Adds `X-XSS-Protection` and cache rules; **no CSP** (the app header is authoritative) |
| `Caddyfile` (VPS) | Repeats X-Frame-Options, nosniff, X-XSS-Protection, Referrer-Policy, Permissions-Policy, and TLS-only HSTS; the app's CSP passes through |

- CSP is built by `src/lib/csp.ts`: production drops `'unsafe-eval'` (keeps `'unsafe-inline'` for Next's inline bootstrap and `'wasm-unsafe-eval'` for pdf.js), and adds `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'self'`, `form-action 'self'`, and `upgrade-insecure-requests`. Development adds `'unsafe-eval'` and websocket connect sources.
- Cache discrepancy: `vercel.json` serves `/sw.js` as `no-cache, no-store, must-revalidate` with `Service-Worker-Allowed: /`; Caddy caches it as `public, max-age=31536000, immutable`. The client uses `updateViaCache: 'none'`, so SW updates still bypass the HTTP cache, but Caddy overrides upstream.

### 6.5 Security invariants

- Validate writes with zod. Documented manual-validation exceptions: `admin/auth` (`typeof password`), `download-zip` (manual Range parsing), `quran/surah` (regex path allowlist), `quran/audio/[reciter]/[ayah]` (numeric checks), `ebooks/[id]/stream` and `/download` (manual id check), `newsletter/verify` (manual token/email), `reset-password/validate`, `send-verification`, and `admin/editions`. `health` and `setup-script` take no validated input.
- Derive user identity from the session, never a request body (`Feedback` is the canonical example). Admin writes of public catalogs must `kvDelete` the matching cache key.
- Ebook stream enforces path containment and re-checks the SSRF allowlist on every redirect hop (`redirect: 'manual'` + loop); `/api/ebooks/[id]/download` performs a single allowlist check and returns a 302 to the client (the server never follows redirect hops on that path). Only `stream` supports Range/206/416. Auth forms are enumeration-safe, and public forms (`feedback`, `contact`) use honeypots.
- Every route exports `maxDuration` (30 default, 60 upload/stream, 10 ops) except one (section 7.6).

## 7. API map

There are 56 `route.ts` handlers. There is no `src/app/api` middleware; each handler enforces its own auth and validation. Session guards live in `src/lib/auth.ts`; admin checks in `src/lib/admin-auth.ts`.

### 7.1 Auth (11)

| Route | Methods | Auth and limits | Validation and caching |
|---|---|---|---|
| `/api/auth/[...nextauth]` | GET, POST | NextAuth | Delegates the full provider flow; `maxDuration` 30 |
| `/api/auth/register` | POST | Public; 5/min/IP; 503 if DB down | zod: email <=254, password 8-128, name <=100 |
| `/api/auth/forgot-password` | POST | Public; 3/hour/IP | zod email; always returns generic success |
| `/api/auth/reset-password` | POST | Public; 10/min/IP | zod token+password; atomic one-time claim; revokes all sessions |
| `/api/auth/reset-password/validate` | POST | Public; 10/min/IP | Manual token check; the only route without `maxDuration` |
| `/api/auth/send-verification` | POST | Public; 3/min/IP | Manual email-regex or token branch (no zod) |
| `/api/auth/verify-email` | POST | Public; 10/min/IP | zod token; atomic one-time claim |
| `/api/auth/sessions`, `/api/auth/sessions/[id]` | GET, DELETE; DELETE | Session required (401); ownership (403) | 30/min GET, 5/hour DELETE-all, 20/min single delete; id <=64; GET `NO_STORE` |
| `/api/auth/user` | GET, PATCH, DELETE | Session required (401) | zod; preferences <=32KB; 20/min PATCH, 2/hour DELETE; GET `NO_STORE` |
| `/api/auth/user/export` | GET | Session required (401) | JSON attachment of the account's own data (profile without secrets, bookmarks/collections, reading progress, last read, prayer logs, dhikr sessions/favorites/progress, reading plan, feedback); 3/hour/user; `no-store` |
| `/api/auth/2fa`, `/api/auth/2fa/setup`, `/api/auth/2fa/enable`, `/api/auth/2fa/disable`, `/api/auth/2fa/recovery-codes` | GET; POST | Session required (401); password accounts only; per-user limits (setup 10/h, enable 10/5 min, disable 10/5 min, recovery 5/15 min) | TOTP RFC 6238 (SHA-1, 6 digits, 30 s, ±1 step) + 8 single-use recovery codes; secret + hashed recovery codes stored AES-256-GCM encrypted in `User.twoFactorSecret` (key derived from `NEXTAUTH_SECRET`); setup requires current password; enable/disable/recovery revoke other sessions; all responses `no-store` |

### 7.2 User data (8) — optional auth

These use `getSessionUserId()` and `resolveDataOwner()`: signed-in rows use `userId`, anonymous rows use the signed `noor_anon` device id. No shared `userId = NULL` bucket and no auth-gate 401.

| Route | Methods | Validation | Limits and caching |
|---|---|---|---|
| `/api/bookmarks` | GET, POST, DELETE | zod surah 1-114, note <=2000; collection ownership; delete-by-id 404 | 30/min writes; GET `NO_STORE` |
| `/api/collections` | GET, POST, DELETE | zod name <=100, description <=1000, `#RRGGBB` color; ownership 404 | 20/min writes; GET `NO_STORE` |
| `/api/progress` | GET, POST | zod surah/ayah | 60/min POST; GET `NO_STORE` |
| `/api/reading-plan` | GET, PUT | signed-in only; zod planDays 1-365, ISO start/update/optional end, completed days within planDays | 60/min PUT; GET/PUT `NO_STORE`; one row per user |
| `/api/push/subscribe` | GET, POST, DELETE | GET config + VAPID public key (no auth); POST/DELETE require a valid endpoint + keys + IANA timezone; optional `planReminderEnabled`/`planReminderHour` (defaults false/20); anonymous owner is the signed device id; a signed-in visit may claim the browser's anonymous row, never another account's | 20/min writes; `NO_STORE` |
| `/api/push/dispatch` | GET, POST | `x-push-dispatch-secret` must match `PUSH_DISPATCH_SECRET` (constant-time); 503 when VAPID keys are absent | 60s budget; one pass over up to 500 subscriptions; GET is for Vercel cron |
| `/api/features` | GET | resolved feature flags (database overrides, otherwise shipped defaults; 30s server cache) | `NO_STORE`; public |
| `/api/prayer-log` | GET, POST | Strict zod `YYYY-MM-DD` + booleans; regex from/to | 30/min POST; both methods `NO_STORE` |
| `/api/dhikr` | GET, POST | Manual type allowlist; count 1-10000; date regex | 60/min POST; types GET CDN 24h, sessions GET `NO_STORE` |
| `/api/dhikr/favorites` | GET, POST, DELETE | zod content id; published-content check; idempotent owner-scoped upsert/delete | 60/min writes; all responses `NO_STORE` |
| `/api/dhikr/progress` | GET, POST, DELETE | zod content id + bounded seconds; published-content check; clamped owner upsert | 60/min writes; all responses `NO_STORE` |
| `/api/feedback` | POST | zod enums, title <=200, content <=10000, rating 1-5, honeypot | 10/min/IP; `userId` from session |

### 7.3 Quran (8) — public proxy and cache

| Route | Methods | Validation | Caching |
|---|---|---|---|
| `/api/quran/surah` | GET | `path` <=200 chars against 7 anchored allowlists (`edition/<id>` is one bounded segment) | 30-min KV + `s-maxage=1800`; upstream revalidate 3600 |
| `/api/quran/surah/[id]` | GET | edition/translations sanitized; **no numeric check on `id`** | 30-min KV + `s-maxage=1800` |
| `/api/quran/wordbyword/[id]` | GET | surah 1-114; `lang` normalized to `en/ur/tr/id/bn/fa` (legacy edition ids map across; anything else → `en`) | quran.com v4 `verses/by_chapter` paginated at 50/page; 24h KV + `s-maxage=86400`; 499 on client abort, 502 on upstream/empty payload |
| `/api/quran/tafsir/[id]` | GET | surah 1-114, ayah 1-286, edition allowlist | 30-min KV + `s-maxage=1800`; 404 uncached; upstream error 502 |
| `/api/quran/tajweed/[id]` | GET | surah 1-114 | 24h + `s-maxage=86400`; 404 uncached |
| `/api/quran/audio/[reciter]/[ayah]` | GET, OPTIONS | ayah 1-6236, reciter allowlist, quality 64 or 128 | Range streaming with CDN → verses.quran.com → everyayah failover; `public, max-age=604800, immutable`; CORS `*`; `maxDuration` 60 |
| `/api/quran/audio/everyayah/[folder]/[file]` | GET, OPTIONS | folder `^[a-zA-Z0-9_-]+$`, file `^\d{6}$`, surah/ayah bounds | CDN → Quran-Project mirror → archive.org per-surah mirror → everyayah failover; streams Range; 7-day immutable |
| `/api/quran/audio/bundle/[reciter]/[surah]` | GET | known reciter, surah 1-114, optional `only` (≤4096 chars), quality allowlist | Streams `NBR1` per-ayah frames for a whole surah (one browser request); server-side 40-way upstream fetch; resolves the archive storage node once per surah; `no-store` |
| `/api/quran/audio/surah/[reciter]/[surah]` | GET | surah 1-114; reciter must have a valid `surahUrl` template (https, exactly one `{surah}`, allowlisted host, no credentials/custom port/fragment) | Streams full-surah audio with Range passthrough through a manual redirect chain (≤3 hops, host re-checked per hop); only `audio/*` served; 30/min/IP; `public, max-age=3600, swr=86400`; 502 on upstream failure |
| `/api/quran/search` | GET | q trimmed and <=200, lang ar or en, size 1-50; upstream global search filtered to `en.sahih` (or an English translation fallback) / `quran-simple` (Arabic Quran text only, never tafsir), deduped and sorted by verse; upstream 404 = empty result; when the primary errors or times out, quran.com v4 search is mapped into the same shape (English translation text for en, Arabic text for ar) | 5-min KV + `s-maxage=300`; both upstreams down = 502 |

### 7.4 Admin (20) — HMAC bearer required

| Route | Methods | Validation | Limits and caching |
|---|---|---|---|
| `/api/admin/auth` | GET, POST | Manual typeof check (POST) | GET: no-store `{ authenticated }` session probe; POST: 5/min/IP, sets an 8h HttpOnly session cookie; the only unauthenticated admin path |
| `/api/admin/users` | GET, PATCH, DELETE | zod `.strict` whitelist excluding passwordHash/provider/2FA secret | 60/min PATCH, 30/min DELETE |
| `/api/admin/export` | GET | `type=users` only; bounded to 10,000 rows | admin cookie; 10/min; `text/csv` attachment with UTF-8 BOM; `no-store` |
| `/api/admin/feedback` | GET | `status` / `type` allowlists, `search` ≤100; page/limit clamped (limit ≤100) | admin cookie; `NO_STORE`; returns items (with user), pagination and per-status counts |
| `/api/admin/feedback/[id]` | PATCH, DELETE | zod `.strict` `{status?, priority?}` (at least one); id ≤64 | admin cookie; 60/min PATCH, 30/min DELETE; 404 when missing; `NO_STORE` |
| `/api/admin/features` | GET, PATCH | flag key + boolean; PATCH upserts and clears the server cache | 30/min PATCH; admin cookie; `NO_STORE` |
| `/api/admin/jobs` | GET, POST, DELETE | zod enum + `superRefine` bounds (warm-cache <=20 URLs, send-email <=254) | 30/min per action |
| `/api/admin/analytics/summary`, `/api/admin/stats` | GET | none beyond auth | Analytics aggregates labeled `source: 'limited'`; stats fall back to static data on DB outage |
| `/api/admin/media` | GET, POST, DELETE | Folder/extension/MIME allowlists; 20MB cap | 20/min upload, 30/min delete; GET `NO_STORE`; `maxDuration` 60 |
| `/api/admin/settings`, `/api/admin/app-config` | GET, PUT; GET, POST, DELETE | zod map <=200 keys/values <=10KB; `.strict` upsert | 60/min writes, 30/min deletes; GET `NO_STORE` |
| `/api/admin/prayer-methods`, `/api/admin/reciters`, `/api/admin/tajweed-rules`, `/api/admin/islamic-events` | GET, POST, DELETE | zod `.strict` per model | 60/min POST, 30/min DELETE; GET `NO_STORE`; mutations `kvDelete` the matching public key |
| `/api/admin/editions` | GET, POST, DELETE | Manual regex (id/kind/language, meta <=16KB) | 60/min mutations; GET `NO_STORE` |
| `/api/admin/ebooks` | GET, POST | GET `search`/`category`/`language`/`limit`/`offset` → `{ebooks,categories,languages,total,hasMore,stats}`; POST multipart, extension allowlist, 200MB, `sanitizeRichHtml`, optional `coverUrl` | 20/min; GET `NO_STORE`; `maxDuration` 60 |
| `/api/admin/ebooks/[id]` | PUT, DELETE | zod update whitelist (including `coverUrl`) + `sanitizeRichHtml` | 60/min PUT, 30/min DELETE; `maxDuration` 60 |
| `/api/admin/dhikr` | GET, POST | Multipart; type/title/language/limits; 50MB media; collection FK validation | 20/min POST; GET filters + pagination; `NO_STORE`; `maxDuration` 60 |
| `/api/admin/dhikr/[id]` | PUT, PATCH, DELETE | PUT multipart (optional media replace, collection `set`); PATCH strict `featured`/`featuredOrder` only | 20/min PUT, 30/min PATCH/DELETE; `NO_STORE`; `maxDuration` 60 |
| `/api/admin/dhikr/collections` | GET, POST | zod name <=80, description <=1000, normalized unique name, sortOrder | 20/min POST; GET includes item counts; `NO_STORE` |
| `/api/admin/dhikr/collections/[id]` | PUT, DELETE | Same zod schema; 404 unknown; duplicate name 409; delete removes memberships only | 20/min writes; `NO_STORE` |
| `/api/admin/content` | GET, POST, PUT | zod single-item and bulk (<=200 items) | 60/min POST, 30/min PUT; GET `NO_STORE` |

### 7.5 Public content (15)

| Route | Methods | Validation | Caching |
|---|---|---|---|
| `/api/editions` | GET | kind whitelist | DB branch `s-maxage=600, swr=3600`; static fallback uncached |
| `/api/verse-of-the-day` | GET | optional date regex | DB branch `s-maxage=3600, swr=86400`; static fallback uncached |
| `/api/prayer-methods`, `/api/tajweed-rules`, `/api/reciters`, `/api/islamic-events` | GET | none | Rows cached 3600 via `cachedJson` + `public, max-age=3600, swr=86400`; static fallback; reciter `surahUrl` templates are only exposed when they pass the SSRF allowlist |
| `/api/prayer-times` | GET | lat [-90,90], lon [-180,180], date, method | 1h KV + `s-maxage=3600`; upstream error 502 |
| `/api/ebooks` | GET, POST | GET `search` <=100, `category` <=100, `language`, `sort` (newest/title/downloads), `limit` <=60, `offset`; DB-only (503 when unavailable); returns `{ebooks,categories,languages,featured,total,limit,offset,hasMore}`. POST zod id <=64 | Catalog GET `s-maxage=60`; download counter 30/min/IP |
| `/api/ebooks/[id]/stream` | GET, OPTIONS | id <=64; path containment; SSRF allowlist per hop | 60/min/IP; RFC 7233 Range/206/416; CORS `*`; `public, max-age=3600`; `runtime=nodejs`, `force-dynamic` |
| `/api/ebooks/[id]/download` | GET, OPTIONS | id <=64; SSRF allowlist; path containment | 30/min/IP; `Cache-Control: private, no-cache` |
| `/api/dhikr/library` | GET | q <=100, language ar/en/az, collection id, featured flag; published-only grouped response | 120/min; `NO_STORE`; 503 if DB unavailable (no static fallback) |
| `/api/dhikr/media/[id]` | GET, HEAD, OPTIONS | content id; local `mediaKey` only; published or admin preview | 600/min; RFC 7233 Range/206/416; `NO_STORE`; `nosniff`; `runtime=nodejs`, `force-dynamic` |
| `/api/newsletter/subscribe`, `/api/newsletter/verify` | POST; GET | zod email/source; token/email length caps | 5/min subscribe, 10/min verify; hashed one-time token; one generic invalid-link redirect |
| `/api/contact` | POST | zod name/email/subject/message 10-5000 + honeypot | 3/min/IP; DB best-effort + email send |

### 7.6 Ops (3)

| Route | Methods | Behavior |
|---|---|---|
| `/api/health` | GET | DB latency, Redis/KV health, rate-limit backend, upload-storage driver readiness, uptime, commit; optional `deep=1\|true` adds cached (60 s) upstream probes (`quran-api`, `quran-com`, `prayer-api`, `audio-cdn`, `audio-verses`) and a `ready` flag; `ok` tracks the database only, deep mode returns 503 when the DB or any upstream is down; `no-store`; `force-dynamic`; `maxDuration` 10 |
| `/api/setup-script` | GET | Permanently disabled: hardcoded 404 (source-disclosure endpoint removed); `maxDuration` 10 |
| `/api/download-zip` | GET | Streams `public/noor-app.zip`; RFC 7233 Range incl. suffix `bytes=-N`, 416; distinguishes 404/500/503; `no-cache`; `maxDuration` 60 |

`maxDuration`: 55 of 56 routes export it — 60 for upload and stream endpoints, 10 for health/setup-script, 30 for the rest. Only `/api/auth/reset-password/validate` omits it.

## 8. Frontend architecture

### 8.1 Route groups

- `src/app/layout.tsx` is the only document shell. It reads `x-noor-locale` (set by `src/proxy.ts`) to emit `<html lang={locale} dir={dir} suppressHydrationWarning>` and `<body>`, loads Geist, Geist Mono, Amiri and Amiri Quran (the Amiri fonts are not preloaded outside the Quran reader), sets `metadataBase` from `getAppUrl()` (`NEXT_PUBLIC_SITE_URL`, then `NEXTAUTH_URL`), links the localized manifest route, emits a JSON-LD `SoftwareApplication` block, and mounts `ThemeProvider`, `SessionProviderWrapper`, `AnalyticsProvider`, `PwaRegister`, `HtmlDirSync`, `Toaster` and Vercel Analytics. `InstallPrompt` is mounted in `[locale]/layout` inside `NextIntlClientProvider` so its copy follows the active locale.
- `/sitemap.xml` and `/robots.txt` are route handlers (`src/app/sitemap.xml/route.ts`, `src/app/robots.txt/route.ts`) backed by `src/lib/sitemap.ts`: the sitemap lists the 16 public routes in en/ru/ar with hreflang alternates plus published blog posts (hourly revalidation, skipped when the build has no database), and robots disallows `/api/`, admin and account paths and points at the sitemap. The admin locale layout emits `noindex, nofollow`.
- `(app)` is a client auth gate: `useSession` plus redirect to `/login?callbackUrl=/account`, a spinner while loading, and `null` when unauthenticated. Its header links `/account` and `/account?tab=profile|preferences|security`, with a `UserMenu`; children render in a `max-w-6xl` `<main>` with a framer-motion fade/slide.
- `(auth)` is an always-dark surface (`bg-[#030208] text-white`) with `GalaxyBackgroundClient` and a centered `max-w-md` main. `(main)` exists but contains no files.
- In-app views under `[locale]` (`prayer-times`, `quran`, `dhikr`, `qibla`, `ebooks`, `calendar`, `zakat`) render `NoorAppWrapper initialView=...`, which maps routes to `NoorViewType` (`prayer-times` to `home`, `quran` to `quran`, `dhikr` to `dhikr`, `qibla` to `qibla`, `calendar` to `calendar`, `zakat` to `zakat`), mounts the TanStack `QueryClientProvider` and `SettingsProvider` (`src/lib/app-settings.tsx`), and renders `NoorShell`. `NoorShell` renders `PrayerHome` / `QuranApp` / `DhikrView` / `QiblaDirection` / `CalendarView` / `ZakatView`, and lazy-loads `SettingsSection` for the `more` (Settings) view, reachable from the home tile, both sidebars, mobile bottom nav, and a `noorNavigateSettings` window event. `APP_ROUTES` puts both Library and Dhikr in the nav; Settings retains a Dhikr shortcut. `ZakatView` is a local-only zakat calculator (gold 85 g or silver 595 g nisab basis, zakatable assets, liabilities, 2.5% result, five app locales) with persisted inputs; it opens from the Settings card and the `/zakat` deep link, and sends nothing to the server. `DhikrView` renders the public Audio/Video/Read library from `/api/dhikr/library`, with collection/language chips, featured/continue/favorites rails, one queue-based audio player (repeat/speed/autoplay/sleep/Media Session), favorite hearts, offline media downloads and video/read dialogs; `use-dhikr-library`, `use-dhikr-player` and `use-dhikr-user-sync` own fetching, playback and signed-in reconciliation. `BooksSection` renders the DB-only ebook library from `/api/ebooks`: server-side search across title/author/description, foldable Category/Language panels with counts (the shared `FilterMenu` also used by Dhikr), Newest/Title/Most-downloaded sorting, load-more pagination and a featured rail; `use-ebook-library` owns the infinite query and the admin Books screen manages the same rows. `SettingsProvider` (`noor-app-settings`) is the single source of truth for location, calculation method and appearance; the home and Qibla read it via `useAppSettings`, and location auto-detects once, persists, and always has a manual `LocationPicker` fallback plus an env-configured default city (`NEXT_PUBLIC_DEFAULT_*`). The home also hosts the local-first reading plan (`src/data/reading-plans.ts`): 30/60/90-day plans stored in the persisted Quran store, each day a contiguous ayah slice; "Continue" sets the pending scroll target and opens the reader at the portion start, and "Mark done" advances the plan. Signed-in users sync it through `/api/reading-plan` (`use-reading-plan-sync`): completed days are unioned for the same plan, a newer start supersedes the old plan, and ending is synced via `endedAt` so it cannot resurrect on another device. The calendar (`src/components/noor/calendar-view.tsx`) shows a Gregorian + Hijri month grid — Fridays green, Sundays red, today marked, Islamic events dotted — plus a selected-day card (Jumu'ah note, event details, prayer times). It opens from the home `MiniCalendar` preview, the Calendar nav item, the `/calendar` route, and a Settings shortcut; its Hijri day is calibrated to the `/api/prayer-times` date. Non-localized marketing duplicates also exist at the app root (`page.tsx`, `blog`, `blog/[slug]`, `contact`, `faq`, `guides`, `knowledge-hub`, `tutorials`, `newsletter/verify`); the root page renders `LandingPageClient` with a hardcoded `locale="en"`.

### 8.2 Theme

- Tailwind v4 tokens live in `src/app/globals.css`: `@custom-variant dark (&:is(.dark *))` and `@theme inline` mapping `background`, `foreground`, `card`, `primary`, `accent`, `border`, `sidebar`, and `chart-1..5` to CSS variables.
- Light `:root` values are oklch: emerald primary `oklch(0.52 0.17 155)`, gold accent `oklch(0.78 0.14 85)`, background `oklch(0.985 0.005 150)`, radius `0.75rem`. `.dark` overrides every token: background `oklch(0.12 0.02 160)`, foreground `oklch(0.92 0.015 155)`, card `oklch(0.16 0.025 160)`, border `oklch(0.28 0.03 160)`.
- `ThemeProvider` uses `attribute="class"`, `defaultTheme="system"`, `enableSystem`, and `disableTransitionOnChange`; the `(app)` layout hides the galaxy background in light mode (`resolvedTheme !== 'light'`). Admin is force-dark via a scoped `<div className="dark">`, not a toggle. Landing and auth are permanently dark hardcoded canvases and do not consume theme tokens.

### 8.3 Landing

`LandingPage` renders, in order: JSON-LD, `GalaxyBackground`, `ScrollProgressBar`, `LandingNav`, then `HeroSection`, `FeaturesSection`, `HowItWorksSection`, `ScreenshotsSection`, `StatsSection`, `TestimonialsSection`, `FAQSection`, `CTASection`, then `FeedbackWidget`, `LandingFooter`, and a scroll-to-top button after `scrollY > 400`.

- `LandingNav` links `#features`, `#how-it-works`, `#faq`, and `/[locale]/contact`, plus either an auth CTA or a logged-in dropdown; it blurs and adds a bottom border once scrolled. `GalaxyBackground` layers a fixed NASA galaxy `<picture>` (webp/jpeg), 120s drift and 45s breathe animations, and a seeded canvas star field with mouse parallax, drifting stars and shooting stars.
- `LandingPageClient` bounces installed-PWA launches from the marketing page to `/[locale]/prayer-times`; its Open App action goes to `/[locale]/account`. Copy comes from next-intl namespaces `home`, `common`, and `nav`; the Install button drives the PWA install flow with iOS add-to-home-screen instructions.

### 8.4 Account and admin

- Account (`src/app/(app)/account`) is server-rendered with `force-dynamic` + `getServerSession`; the client seeds from `initialSession` and uses query-param tabs (`?tab=`) rendered as a plain `<nav>`, not Radix Tabs. **Profile** shows identity badges, stat cards, an editable name (email disabled) and Connected Accounts; save PATCHes `/api/auth/user` then calls `session.update({name})`. **Preferences** has light/dark/system buttons, a language select hardcoded to en/ru/ar, and notification toggles. **Security** has change-password (only when `hasPassword`), a `SessionManagerCard` that lists/revokes sessions, a `TwoFactorCard` for TOTP enrollment/recovery codes/disable, a JSON data-export card (`GET /api/auth/user/export`), and a delete-account danger zone (which also purges cached API responses and wipes local personal data via `clearLocalUserData`). `hasPassword` treats `provider = null` (credentials accounts) and `undefined` as password accounts; OAuth accounts show the provider-managed security card instead. Account strings use the next-intl `account` catalog.
- Admin (`src/app/[locale]/admin`) registers eight sections: `dashboard`, `media`, `books`, `dhikr`, `users`, `jobs`, `settings`, `preview`. `preview` has `component: null` and shows a placeholder with an Open Site button; the sidebar mirrors the registry with an active emerald highlight. All seven real views are code-split with `next/dynamic { ssr: false }`; `AdminPanel` creates one `QueryClient` per mount and animates section changes with `AnimatePresence`. `AdminSidebar` renders the desktop `<aside>` only; its mobile `Sheet` uses the same content inline, so there is no nested fixed overlay or duplicate navigation surface.
- Admin auth state persists only as a boolean in `useAdminStore` (localStorage `noor-admin-auth`, version 1); login POSTs `/api/admin/auth`, which sets the HttpOnly `noor_admin_session` cookie, and logout POSTs `/api/admin/auth/logout`. No admin token is stored in JavaScript. On mount the panel probes `GET /api/admin/auth` to reconcile that flag with the cookie (8h TTL or `ADMIN_TOKEN_VERSION` rotation), and any 401 from an admin view also clears the state and returns to the login screen.

### 8.5 State

| Store | Persist key | Holds |
|---|---|---|
| `useAdminStore` | `noor-admin-auth` | auth, sidebar, active section |
| `useNoorStore` | `noor-app-storage` | current/previous view, `settingsScrollTarget`, userId (legacy location/method fields are no longer read by the live screens) |
| `SettingsProvider` (React context) | `noor-app-settings` | latitude/longitude/timezone/locationName/locationDetected, calculation method, Asr method, Hijri and 24h flags — the live prayer/location source |
| `useQuranStore` | `quran-app-storage` | reader, audio, bookmarks, collections, progress, settings, goals, tafsir, translations; v0 to 1 and v1 to 2 migrations |
| `useBookNotesStore` | `noor-book-notes` | ebook notes and marks |
| `useDevToolsStore` | not persisted | UI toggle |
| `useI18nStore` (in `src/lib/i18n`) | `noor-i18n-locale` | app-shell locale |

TanStack Query is scoped to two islands: the admin panel (per-mount `QueryClient`) and the Noor app shell (`QueryClientProvider` in `NoorAppWrapper` with `staleTime` 60 s and `gcTime` 5 min). `src/hooks/` holds the live app hooks (`use-prayer-times`, `use-local-prayer-log`, `use-verse-of-the-day`, `use-online-status`, `use-quran-sync`, `use-reading-plan-sync`, `use-dhikr-library`, `use-dhikr-player`, `use-dhikr-user-sync`) plus catalog fetch wrappers with static fallbacks (`useReciters`, `useTajweedRules`, `useIslamicEvents`). `src/hooks/use-prayer-times.ts` is the live prayer-times hook: it reads `SettingsProvider`, keys its cache by day + coordinates + method, and falls back API → cache → local calculation.

## 9. PWA and offline

- `public/sw.js` is version `noor-v1.8.0` and owns seven caches: `app-shell`, `quran-text`, `quran-audio`, `api`, `static`, plus the unversioned `dhikr-library-v1` and `dhikr-media-v1`. The streamed-audio cache is capped at 500 entries. User-downloaded recitations live in separate `quran-audio-<reciter>` caches; user-downloaded Dhikr media lives in `dhikr-media-v1`; version bumps preserve both. The precache allowlist is exactly six URLs: `/`, `/manifest.json`, `/icons/icon-192.png`, `/icons/icon-512.png`, `/icons/apple-touch-icon.png`, `/offline.html`. Install tolerates individual failures (`Promise.allSettled`) and calls `skipWaiting()`; activate preserves `quran-audio-*`, `dhikr-library-v1` and `dhikr-media-v1` across version bumps, prunes audio, deletes other stale caches, and calls `clients.claim()`. The manifest request itself is network-first (`cache: no-cache`) with the precached copy as the offline fallback, so a manifest change is never pinned by the old app-shell cache.
- Fetch handling is GET-only: same-origin plus exactly four Quran origins (`api.alquran.cloud`, `cdn.islamic.network`, `api.quran.com`, `everyayah.com`). `/_next/webpack-hmr` and requests carrying `RSC: 1` are bypassed.
- Strategies: navigation is network-first and honest about failure (it rethrows a real network error when `navigator.onLine` is true; offline falls back to a cached page, then `/offline.html`, then an inline 503). The public Dhikr page is the one deliberate `no-store` navigation exception so downloaded content stays usable offline. The PWA manifest is network-first with a forced revalidation and a precached offline fallback. Quran audio is cache-first keyed by URL with the Range header stripped; Quran text and same-origin `/api/` are network-first; static assets are cache-first with background revalidation; remaining GETs are stale-while-revalidate.
- **Dhikr offline:** `/api/dhikr/library` is snapshotted in `dhikr-library-v1` (network-first, cache fallback) despite its public `NO_STORE` header. `/api/dhikr/media/:id` is cache-first when the user downloaded that file into `dhikr-media-v1`; otherwise it is network-only. Downloads are initiated from the card control and can be removed from the same control.
- **Quran offline caches:** `src/lib/translation-cache.ts` stores per-surah translation text in IndexedDB under `<surah>:<edition>` keys with a 912-record cap (114 × 8 editions), a 64 MiB total-byte budget, a 90-day TTL and whole-edition eviction (partial editions first; the in-flight edition protected; an evicted edition loses its "fully downloaded" marker). `src/lib/audio-cache.ts` stores per-ayah MP3s in the `quran-audio-<reciter>` Cache API buckets with no entry-count cap. Full-surah reciters (`surahUrl`, one MP3 per surah) store that MP3 under the same bucket keyed by the same-origin streaming URL: the response is teed into `cache.put` while a second branch counts bytes for `Content-Length`-based progress, and playback prefers the cached blob URL. Both downloaders accept an `AbortSignal`, verify the actual cached keys/surahs before reporting success, and throw `AbortError`/`DownloadIncompleteError` for cancelled and partial downloads; the Download Center, reader player and Settings surface those states instead of a success toast.

- **PII boundary**: the generic API cache allowlist is twelve regexes: `^/api/prayer-times$`, `^/api/quran/…` (multiple bounded paths), `^/api/editions$`, `^/api/verse-of-the-day$`, `^/api/reciters$`, `^/api/islamic-events$`, `^/api/tajweed-rules$`, `^/api/prayer-methods$`, and `^/api/ebooks$` (catalog only). `/api/dhikr/library` has its own public snapshot cache. Everything else (auth, admin, favorites, progress, bookmarks, collections, prayer-log, newsletter, contact, feedback, health) is network-only and returns `503 {"error":"offline"}` on failure. Responses are cached only when `ok`, not 204, and `Cache-Control` lacks `no-store` or `private` (except the explicit public Dhikr snapshot/page exceptions).
- Registration (`src/components/pwa-register.tsx`): `/sw.js` with scope `/` and `updateViaCache: 'none'`, `reg.update()` every 30 minutes, hourly `sync-prayer-times` when supported, and one reload on `controllerchange`. Manifest: `start_url` `/en/prayer-times?utm_source=pwa`, `display: standalone`, no `display_override` (the native Windows title bar stays draggable and does not overlap page controls), no `orientation` (the installed app follows the OS rotation setting), theme `#059669`, background `#0c0a09`, 192/512 any plus maskable icons, and three shortcuts (prayer-times, quran, dhikr). The manifest route is served `Cache-Control: no-cache`.
- **Web Push reminders (server):** `src/lib/push-scheduler.ts` turns a subscription's local prayer times into due reminders (10-minute window at second precision, quiet hours that wrap midnight, and a `sentToday` set keyed by the local date so overlapping runs cannot double-notify). A window that crosses local midnight is evaluated against the previous day's prayer times and claimed under that day's key, so a late Isha is neither lost nor confused with tonight's. `push-dispatch.ts` sends through the VAPID-configured `web-push` client, prunes subscriptions the push service reports as 404/410, and records handled prayers; it runs from the job queue every 5 minutes on a long-lived self-hosted server, and the secret-protected `/api/push/dispatch` endpoint covers external cron and serverless targets. Sends carry a 10-second request timeout and a dispatch pass stops starting new sends after 45 seconds. Each reminder is claimed atomically in `PushSendClaim` (unique per subscription, local date and reminder kind) before it is sent, so overlapping passes cannot double-notify; a failed send releases its claim for retry, and a pass scans least-recently-dispatched subscriptions first (`lastDispatchedAt`, nulls first) so rows beyond the 500-per-pass page still rotate in. Subscription endpoints are restricted to the browser push services (`isAllowedPushEndpoint`: HTTPS, default port, no credentials) both when stored and again at dispatch time, so a malicious endpoint cannot turn the worker into an SSRF client. Subscriptions live in `PushSubscription` per browser endpoint with location, calculation method, IANA timezone, enabled prayers, quiet hours, notification locale and an optional daily reading-plan reminder hour (sent only for signed-in accounts with an active, incomplete plan). The service worker's `push`/`notificationclick` handlers show the reminder and open the prayer-times route. The Settings "Notifications" card (`use-push-reminders`) enables/disables the browser subscription, selects which of the five prayers notify, edits quiet hours, reports unsupported/blocked/unconfigured states, and re-sends the preferences when location, calculation method or language changes.
- **Feature flags:** `src/lib/feature-flags.ts` defines the shipped flags (`reading_plans`, `push_reminders`) with their defaults; `feature-flags-server.ts` overlays `FeatureFlag` rows and caches the result for 30 seconds (falling back to the defaults if the flag store fails). `GET /api/features` feeds `useFeatureFlags` in the app shell — the home plan card and the Settings notifications card hide when off — and the server enforces the same kill switches on push subscription/dispatch and reading-plan sync. Admins toggle flags from the Settings screen via `GET/PATCH /api/admin/features`; a write clears the server cache immediately.
- **Safe areas:** the root viewport sets `viewport-fit=cover`; `safe-area-shell` insets the Noor/Quran shells without double-padding their bottom navs, `safe-area-page` insets document-scrolling pages, and fixed overlays use `env(safe-area-inset-*)` offsets. Dialog heights use `dvh`, and the Quran Download Center scrolls as one panel with a sticky tab bar so phone landscape keeps a usable pane. In short landscape viewports (max-height 520px) both bottom navs hide their labels visually while keeping `aria-label` names and 44px targets, and the Qibla view places its compass beside the status/bearings/location column. Compact app controls carry the `touch-target` utility, which enforces 44px minimum hit areas below the 1024px app breakpoint.
- **Install prompt:** `InstallPrompt` is mounted in `[locale]/layout` inside `NextIntlClientProvider` and reads the `pwa.*` catalog for the active en/ru/ar URL locale; the banner, dismiss label, manual iOS/desktop instructions, and confirmation button are all localized.

## 10. Deployment

### 10.1 Vercel

- `vercel.json` supplies `X-XSS-Protection` and cache rules: `/sw.js` no-store with `Service-Worker-Allowed: /`, `/manifest.json` `no-cache`, `/icons/*` one year immutable. The CSP itself is sent by the app.
- CI deploys PRs as preview (`--prod=false`) and pushes to `main` as production (`--prod=true`) through `amondnet/vercel-action` with `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID`.

### 10.2 Hostinger VPS

- Documented target: Ubuntu 22.04/24.04, Node 22 LTS, Caddy 2 with automatic HTTPS, PostgreSQL 16 (docker-compose bound to `127.0.0.1`, or native), optional Redis; app at `/var/www/noor` running as the `noor` user.
- `deploy/noor.service` runs `/usr/bin/node /var/www/noor/standalone/server.js` with `HOSTNAME=127.0.0.1`, `PORT=3000`, `Restart=always`/5s, plus `NoNewPrivileges`, `PrivateTmp`, `ProtectSystem=strict`, `ProtectHome`, and `ReadWritePaths=/var/www/noor`.
- `scripts/deploy-hostinger.sh`: fetch `main` (or `--sha <commit>`), `npm ci`, `prisma generate`, `prisma migrate deploy` (optional `--seed`), `npm run build`, stage the new bundle in `.standalone.new` while the old release keeps serving, archive the previous `standalone` under `$APP_DIR/releases`, swap, chown and restart, then poll `http://127.0.0.1:3000/api/health` every 2s for up to 30s. On failure it restores the previous release and keeps the failed build as `failed-*`; `scripts/rollback-hostinger.sh --list|<release>` rolls back manually. `RELEASES_DIR`/`KEEP_RELEASES` (default 5) control retention. Caddy reverse-proxies everything else to `127.0.0.1:3000` with `X-Forwarded-*`, caches `/_next/static/*` and `/icons/*` for one year, gives `/manifest.json` `no-cache` revalidation, forces `/sw.js` revalidation, and passes API `Cache-Control` headers through unchanged (the routes own their TTLs).
- **Runtime uploads:** the standalone server chdirs into its bundle, so admin media is written under the release (`standalone/public/{uploads,media,images,covers,books}`) and Dhikr media under `standalone/.data/dhikr-media`. Deploys migrate those into `$APP_DIR/persistent/{public,data}`, seed build-shipped files without clobbering uploads, and symlink each release to the durable copies. Next indexes `public/` only at server start, so files written afterwards are served by the dynamic `app/{uploads,media,images,covers,books}/[...path]` routes (Range + immutable cache + containment); deletes remove the persistent file. Backups must include `persistent/public` and `persistent/data`; `STORAGE_DRIVER=blob` moves admin media to Vercel Blob.

### 10.3 CI

`.github/workflows/ci.yml` runs on push and PR to `main`, `develop`, and `master`: **lint-and-typecheck** (npm with `package-lock.json`, `prisma generate`, eslint, tsc); **test** (`postgres:16-alpine` service database `noor_test`, `prisma migrate deploy`, Vitest); **build** (needs both; `prisma generate`, `next build`, one-day `.next` + `public` artifact); **deploy-preview** for PRs; **deploy-production** for pushes to `main`, in the `production` environment. npm is the single package manager for CI and the VPS; `bun.lock` is no longer tracked.

- `.github/workflows/deploy-hostinger.yml` triggers on `workflow_run` completion of **CI/CD Pipeline** for `main` and deploys `workflow_run.head_sha` only when that CI run was push-triggered and successful. Merges performed by `merge-gate.yml` use `GITHUB_TOKEN` and therefore emit no push event; the gate explicitly dispatches the deploy with the resulting merge-commit SHA (`workflow_dispatch` is exempt from GitHub's no-cascade rule). Manual dispatch deploys current `main` or a validated `sha` input contained in `main`. The job fails loudly when `VPS_HOST`/`VPS_APP_DIR` are missing instead of silently skipping the deploy (secrets are exposed through job-level `env` because GitHub does not allow `secrets` in `if:`). The job keeps a previous-release archive (rollback script) and uses a `concurrency` group so deploys never overlap.
- **Branch note:** the repository default is `main` (local `master` was renamed); Vercel production and the VPS workflow both follow `main`. A push to `main` builds/tests and, when secrets are configured, deploys.

### 10.4 Environment

Required (uncommented) in `.env.example`: `DATABASE_URL` (PostgreSQL), `ADMIN_PASSWORD`, `ADMIN_SECRET`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL`, `NEXT_PUBLIC_SITE_URL`, `RESEND_API_KEY`, and `EMAIL_FROM`. Production startup aborts if these are missing, too short, or placeholders. `TRUSTED_PROXY_COUNT=1` is required behind Caddy (otherwise IP rate limits share one bucket); `APP_URL` is commented but required in production for scheduled cache-warming absolute URLs; `ADMIN_TOKEN_VERSION` can be rotated to revoke all admin sessions. Optional groups: Quran/prayer upstream overrides, Upstash REST URL and token, storage (`BLOB_READ_WRITE_TOKEN` or S3), analytics (`NEXT_PUBLIC_GA_ID`, PostHog), Sentry, and public default location/prayer-method values. Caddy's `SITE_ADDRESS` exists only in docs and `Caddyfile`.

## 11. Known quirks and gotchas

1. **SWC shim.** `next.config.ts` monkey-patches `NodeModule._load` so `@swc/core` resolves to Next's bundled SWC and `@parcel/watcher` to a no-op stub. next-intl's plugin resolves to its dev CJS build, which top-level-requires those native bindings and otherwise fails with "Failed to load native binding". The plugin must be loaded with a lazy `require` after the shim; a static import would hoist above it.
2. **Windows Prisma engine lock and shared `.next/`.** A running dev server holds the Prisma query-engine DLL, so `prisma generate` and builds can fail until the server is stopped. `next dev` and `next build` also share `.next/`; stop the dev server before regenerating or building.
3. **POSIX env syntax in `start`.** `NODE_ENV=production node .next/standalone/server.js` does not set the variable in Windows PowerShell. Use the systemd unit on the VPS or set the env explicitly on Windows.
4. **Two routing definitions.** `src/i18n/routing.ts` (en/ru/ar with pathnames) versus `src/i18n/request.ts` (six locales, no pathnames). Client navigation helpers can accept locales the middleware never routes.
5. **Root `lang`/`dir` come from the proxy header.** `src/proxy.ts` sets `x-noor-locale` from the URL; the root layout reads it server-side. Any new rewrite path must preserve request headers (the internal-rewrite marker does), and non-localized routes fall back to English.
6. **Headerless account page.** `/en/account` renders without the app-shell header because `AppLayout` is imported but unused (section 4.4). Admin is reachable at `/{locale}/admin` (fixed).
7. **Admin sessions are cookies.** Login sets `noor_admin_session` (HttpOnly, SameSite=Strict, 8h). JavaScript must not expect a token; API clients and tests may use the Bearer form. Rotate `ADMIN_TOKEN_VERSION` to revoke all sessions.
8. **Service-worker caching is deliberately narrow.** `/sw.js` revalidates (Caddy + Vercel agree) and user-data APIs are network-only; any new public catalog route must be added to `CACHEABLE_API_PATHS` in `public/sw.js`, and per-user routes must never be.
9. **Anonymous ownership is device-scoped.** Bookmark/collection/progress/prayer-log/dhikr rows written before the `anonymousId` migration have `anonymousId = NULL` and are no longer visible to any visitor (they were previously shared by everyone). The signed `noor_anon` cookie is the identity; `ANON_ID_SECRET` is optional (derived from `NEXTAUTH_SECRET` when unset).
10. **JWT versus rememberMe (fixed).** The JWT ceiling is 30 days; the DB `UserSession` row is authoritative (7 days by default, 30 with `rememberMe`) and the `jwt` callback destroys the session when the row expires or is revoked.
11. **Route-level inconsistencies.** `/api/auth/reset-password/validate` has no `maxDuration`; cache-header style varies across public catalogs.
12. **Prayer dates use two formats.** The client and cache key use `YYYY-MM-DD`; Aladhan's path expects `DD-MM-YYYY`, so `/api/prayer-times` converts before the upstream call (passing ISO through returns 2021 timings). The client also sends the date explicitly and keys its cache by location-local day (v3).
13. **Hardcoded JSON-LD rating.** The root layout emits `aggregateRating` 4.8 with 1250 ratings regardless of real data. Update or remove it before claiming it is real.
14. **Resend testing mode (detected).** The configured `EMAIL_FROM` is Resend's `@resend.dev` testing sender, so mail only delivers to the Resend account owner's address. Startup env validation warns, the admin dashboard shows a banner, and `sendEmail` reports `testing_mode` on the provider rejection. Verify a domain at resend.com/domains and update `EMAIL_FROM`; use the verified owner inbox while testing verification, reset, contact, and newsletter flows.
15. **Service-worker allowlist drift and legacy copy.** Any new public catalog route must be added to `public/sw.js`; any new per-user route must not be. Live catalogs are `src/messages/*.json` (website: en/ru/ar) and `src/lib/i18n/locales/*.ts` (app shell: en/az/tr/ka/ru). The legacy root `messages/` copy and `next-intl.config.ts` were removed.
16. **Next 16 runs the proxy on internal rewrites.** next-intl rewrites `/ru/блог` → `/ru/blog`; Next 16 invokes the proxy again for that target, and next-intl would redirect back to the localized URL (infinite 307). `src/proxy.ts` marks requests with `x-noor-internal-rewrite` and no-ops on the second pass. Any new rewrite-returning proxy logic must respect the same marker.
17. **Standalone deployment staging.** `next build` does not copy `.next/static` into `.next/standalone`; `scripts/deploy-hostinger.sh` copies `public/` and `.next/static` before restarting. Running `node .next/standalone/server.js` locally without that copy serves 404s for JS/CSS.

## 12. How to modify common things

### Add a locale

1. Decide whether it is a **website** locale or an **app-shell** locale; they are different systems.
2. Website: add the code to `locales` in `src/i18n/routing.ts`, add that locale's entry to all 21 `pathnames` keys (`/` stays the string `'/'`), and add `src/messages/<locale>.json`. Static pages are generated from `generateStaticParams()`.
3. Navigation helpers: if client components must navigate in the new locale, update the second routing definition in `src/i18n/request.ts`. App shell: extend `Locale` in `src/lib/i18n/types.ts`, add a dictionary under `src/lib/i18n/locales/`, and ensure every key exists (English is the fallback).
4. Decide whether to add the locale to the legacy `messages/<locale>.json` copy, then run `npm run lint && npm run typecheck && npm test && npm run build`.

### Add an API route

1. Create `src/app/api/<name>/route.ts` and authenticate explicitly with a session helper (`getServerSession`/`getSessionUserId`) or `checkAdminAuth()`; there is no API middleware.
2. Validate body and query with zod, then rate-limit with `checkRateLimit(...)`/`getClientIp(...)`.
3. Choose caching deliberately: `NO_STORE` for anything user-scoped or admin; `cdnCacheHeaders(ttl)` for public reads. If you add a public catalog, `kvDelete` its key on admin writes and add it to the service-worker allowlist.
4. Export `maxDuration` (30 default, 60 upload/stream, 10 ops), log through the shared logger, and add a Vitest test under `src/**/__tests__/` when logic is non-trivial.

### Add a Prisma model

1. Edit `prisma/schema.prisma` with explicit relations, `onDelete` behavior, and indexes for columns you filter or sort by.
2. Run `npm run db:migrate` and commit the generated timestamped migration. Never edit an applied migration or commit `*.db` files.
3. Use the `db` singleton and guard with `isDbAvailable()` (or handle Prisma errors) so the app degrades to static data instead of 500ing.
4. Verify data-preserving changes by reading rows back at runtime.

### Add a landing section

1. Create the component in `src/components/landing/` (server component unless it needs browser APIs).
2. Import it into `src/components/landing/LandingPage.tsx` in the render order from section 8.3; add a nav anchor in `LandingNav` if it belongs in the top nav.
3. Style for the permanent dark canvas (`bg-[#030208] text-white`, emerald/gold accents) rather than theme tokens.
4. Add copy under the `home`, `common`, or `nav` namespaces in every shipped locale (`src/messages/*.json`, and `src/lib/i18n/locales/*.ts` if the app shell reads it), then run the full gate suite.