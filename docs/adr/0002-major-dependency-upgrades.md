# ADR 0002 — Major dependency upgrades: order, gates and deferrals

- **Status:** Accepted — implemented 2026-12-03
- **Date:** 2026-12-03
- **Related:** roadmap §12 non-goals, SEC-14, dependency refresh 2026-12-02

## Context

The 2026-12 dependency refresh moved every package to the newest in-range
release and cut advisories from 12 to 3. Ten packages remain on a semver-major
behind their current major:

| Package | Current | Latest | Scope |
|---|---|---|---|
| `eslint` + `@eslint/js` | 9.39.5 | 10.x | build/test tooling |
| `jsdom` | 26.1.0 | 31.x | test environment only |
| `lucide-react` | 0.525.0 | 1.87.0 | 70 files, icons |
| `framer-motion` | 12.43.0 | 14.14.0 | 54 files, animations |
| `recharts` | 2.15.4 | 3.11.3 | `DashboardView` only |
| `pdfjs-dist` | 4.8.69 | 6.5.438 | dynamic import in `pdf-reader.tsx` |
| `typescript` | 5.9.3 | 7.0.2 | compiler |
| `prisma` | 7.10.1 | 8.0.0-rc.39 | CLI/build tooling |
| `@types/node` | 24.19.4 | 26.6.11 | types |

Compatibility checked against the registry on 2026-12-03:

- `typescript-eslint@8.74` declares `eslint: ^8.57 || ^9 || ^10` and
  `typescript: >=4.8.4 <6.1.0` — **TypeScript 7 is not supported**.
- `lucide-react@1.87` and `framer-motion@14.14` both accept React 19.
- `jsdom@31` requires Node `^22.22.2 || ^24.15 || >=26`; local is 24.16 and CI
  installs the latest 22.x.
- `prisma@8` is still a release candidate (the `latest` tag points at an RC).

`pdfjs-dist` is **not** unused: it is dynamically imported at runtime
(`src/components/noor/pdf-reader.tsx`). It stays a dependency and must be
upgraded with the reader.

## Decision

Upgrade one package at a time, each as its own commit on the upgrades branch,
with this gate after every step:

1. `npm run lint`
2. `npm run typecheck`
3. `node node_modules/vitest/vitest.mjs run`
4. `npm run build` (stop the dev server first — Windows `.next` locking)
5. relevant Playwright spec (reader for PDF, landing for motion, admin for recharts)

Rollback for any step is `git revert <commit>` plus `npm ci`; no data or API
contracts are involved.

Order (lowest risk first):

1. **ESLint 10 + `@eslint/js` 10** — tooling only; `typescript-eslint` already
   supports v10.
2. **jsdom 31** — test environment only.
3. **lucide-react 1.x** — icon API; typecheck/build enumerate every rename.
4. **framer-motion 14** — animation API; visual smoke on the landing.
5. **recharts 3** — one admin chart component.
6. **pdfjs-dist 6** — reader worker/document API; PDF smoke.

## Deferrals

- **TypeScript 7** — `typescript-eslint` 8.74 supports `<6.1.0`; upgrading the
  compiler would silently break typed linting. Revisit when the lint toolchain
  declares support.
- **Prisma 8** — only release candidates exist; `prisma`'s `latest` tag pointing
  at an RC is why `npm outdated` reports it. Revisit at a stable 8.0.
- **@types/node 26** — the app runs on Node 22/24. Keep the types on the runtime
  major; revisit with the next Node baseline bump.

## Consequences

- The lockfile changes six times, one revertible commit each.
- CI exercises every upgrade through the normal PR pipeline; the PDF and landing
  smoke tests cover the two upgrades that a typecheck cannot fully validate.
- Any upgrade that cannot pass the gate is reverted and recorded here instead of
  being force-fitted.

## Result (2026-12-03)

All six upgrades landed as individual commits on `chore/major-upgrades`:

| Package | Version | Notes |
|---|---|---|
| `eslint` + `@eslint/js` | 10.16.0 / 10.0.1 | removed unused `eslint-plugin-react` (peer stops at 9) and `eslint-plugin-react-hooks`, plus their dead rule entries |
| `jsdom` | 31.0.1 | test environment only |
| `lucide-react` | 1.87.0 | brand icons moved to `src/components/icons/brand-icons.tsx` |
| `framer-motion` | 14.14.0 | API unchanged for the app's usage |
| `recharts` | 3.11.3 | admin dashboard typechecks unchanged |
| `pdfjs-dist` | 6.5.438 | `public/pdf.worker.min.mjs` and the cMap URL synced to the same version |

Verification after the batch: **939 unit tests**, lint/typecheck 0, production
build `dVyxzZsMGZNZA12iNNbWi`, bundle **4135 KiB** (budget 4688), and **25/25
public Playwright specs** (smoke, axe, RTL). The authenticated specs need the
disposable Postgres and run in CI. The Sentry package tree was repaired once
during the batch after an interrupted extract left
`@sentry/server-runtime-injection` empty; `npm install` restored it.

Still deferred: TypeScript 7 (lint toolchain), Prisma 8 (RC only) and
`@types/node` 26 (runtime major).
