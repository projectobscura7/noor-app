# Large asset strategy

Noor intentionally ships a few large public assets with the app. This document records why they stay in the repository, how they are cached, and the guardrails that stop them growing silently.

## Inventory and budgets

`npm run check:assets` (`scripts/check-asset-size.mjs`) enforces these budgets in CI:

| Path | Budget |
|---|---|
| `public/books/` | 48 MiB |
| `public/noor-app.zip` | 40 MiB |
| `public/audio/` | 10 MiB |
| `public/galaxy/` | 5 MiB |
| `public/screenshots/` | 5 MiB |
| `public/icons/` | 2 MiB |
| `public/pdf.worker.min.mjs` | 2 MiB |

Exceeding a budget fails CI. Raise a budget only with a deliberate reason and update this document.

## Why these stay static

- **`public/noor-app.zip`** powers the landing “Download ZIP” button and `/api/download-zip`. It is built from the git index by `scripts/create-zip.py`; CI verifies it is fresh. It must remain a tracked artifact until the download flow is replaced.
- **`public/books/`** holds bundled library PDFs available to admin-managed `Ebook` rows. They are **not** auto-seeded into the catalogue; the Library is DB-only, so a file is only served when a row references it. Their timestamped filenames let them be cached indefinitely.
- **`public/audio/`** holds the seven bundled adhkar MP3s available to admin-created Dhikr entries and the E2E fixture; they are no longer auto-seeded into the library.
- **`public/galaxy/`, `public/screenshots/`, `public/icons/`** are static visual assets.

Admin-uploaded Dhikr media does **not** live here; it is stored through `DHIKR_MEDIA_DIR` (or Blob) and served by `/api/dhikr/media/:id`.

## Cache policy

Next headers and `vercel.json` apply matching policies on self-hosted and Vercel deployments:

- books and icons: `public, max-age=31536000, immutable`;
- audio, galaxy and screenshots: `public, max-age=604800, stale-while-revalidate=86400`;
- PDF worker: 30 days;
- `offline.html`: 5 minutes;
- `sw.js`: `no-cache, no-store, must-revalidate` plus `Service-Worker-Allowed: /`;
- the ZIP keeps default revalidation so a new deploy is picked up.

## Future move

If repository/deploy weight becomes a problem, move books and the ZIP to object storage behind the existing download routes. Keep the same public URLs so links and the service worker continue to work. The asset budgets and cache headers are the current guardrails until that migration is planned.
