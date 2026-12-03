# Dhikr library administration

## What admins can manage

The **Admin → Dhikr** section manages the content shown on `/dhikr`:

- **Audio** — upload MP3/M4A/AAC/OGG/WAV and attach a title, description, language, source and optional text.
- **Video** — upload MP4/WebM/OGV with the same metadata.
- **Read** — create structured reading entries: title, Arabic text, transliteration, translation/explanation, source and optional body.

Entries are drafts until **Published** is enabled. Users only see published entries. Content types are fixed (`audio`, `video`, `text`), while every list, card and section on the public screen is rendered from the API response.

## Storage

Uploaded files are limited to **50 MB per file**. The file type is derived from its extension, never from the browser-supplied MIME type.

Local/own-server deployments should point `DHIKR_MEDIA_DIR` at a persistent directory **outside** the standalone release, for example:

```env
DHIKR_MEDIA_DIR=/var/www/noor-data/dhikr-media
```

The default is `<cwd>/.data/dhikr-media` for local development. Back up this directory together with Postgres; the release deploy process replaces the app directory and does not carry old `public/` uploads forward.

If `STORAGE_DRIVER=blob` and `BLOB_READ_WRITE_TOKEN` are configured, Dhikr media is stored in Vercel Blob instead; local uploads remain the supported path for this project’s self-hosted target. `media-src` in the CSP allows the Vercel Blob host for that mode.

Local media is served through `GET /api/dhikr/media/:id` with HTTP Range support, so audio and video seek correctly in the browser. Uploaded files are network-only (the service worker treats `/api/*` as network-only).

## Seed data

The migration seeds the seven existing adhkar recordings as audio entries with `seedKey` values and their bundled `/audio/dhikr/*.mp3` files. Those bundled files remain in the app and are never deleted by the admin delete action. The Read and Video sections start empty until an admin adds content.

When the database is unavailable, the public API returns the audio-only seed catalogue as a fallback so the existing recordings keep working. Admin-created content is never available without the database.

## Search

Each row stores a normalized `searchText` haystack (title, description, Arabic, transliteration, translation, source, body). Search is therefore case-insensitive for Latin text and matches Arabic without harakat. Admin and public queries use the same helper (`src/lib/dhikr-search.ts`).

## Verification

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run e2e
```
