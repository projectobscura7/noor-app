# Dhikr library administration

## What admins can manage

The **Admin → Dhikr** section manages the content shown on `/dhikr`:

- **Audio** — upload MP3/M4A/AAC/OGG/WAV and attach a title, description, language, source and optional text.
- **Video** — upload MP4/WebM/OGV with the same metadata.
- **Read** — create structured reading entries: title, Arabic text, transliteration, translation/explanation, source and optional body.

Entries are drafts until **Published** is enabled. Users only see published entries. Content types are fixed (`audio`, `video`, `text`), while every list, card and section on the public screen is rendered from the API response.

## Collections and featured content

The **Collections** tab manages admin-curated groups. An entry can belong to any number of collections, so the same audio can appear under both “Morning” and “Short Adhkar”. Collection names are normalized case-insensitively for uniqueness; names are content data and are not auto-translated.

Migration `20261206200000_seed_dhikr_categories` installs the default category set as ordinary collections: General, Quran Studies, Hadith, Aqeedah, Fiqh, Tafsir, Seerah, Islamic History, Dua & Dhikr, Marriage & Family, Children, Spirituality and Arabic Language. They are fully editable — rename, reorder or delete them in the Collections tab. Public categories are returned even when empty (count 0) so the Category filter remains discoverable; selecting an empty category shows the existing empty-collection state.

The content editor can assign collections, mark an entry **Featured**, and set a featured order (lower first). The public screen exposes collections through the Category filter panel (with counts) and shows a featured rail when content exists. Deleting a collection removes only its memberships; content and uploaded media are untouched.

Admin filters support type, language, status, featured state and collection. The star button in the content list toggles the featured flag without opening the editor. It uses a separate JSON `PATCH /api/admin/dhikr/:id` limited to `featured` / `featuredOrder`; full edits and media replacement stay on the multipart `PUT`.

## Public filters

`/dhikr` has one horizontal filter row with three single-select dropdown panels and two quick toggles:

- **Language** — All languages, Arabic, English or Azerbaijani; refetches the library server-side.
- **Type** — All types, Audio, Video or Read; filters the returned groups instantly and shows per-type counts.
- **Category** — All categories or an admin collection; refetches with the existing `collection` query parameter.
- **Favorites / Featured** — instant toggles, shown when the current library has matching rows or the toggle is active.
- **Clear filters** — resets language, type, category, favorites and featured; the search box has its own clear control.

Category counts come from the server's collection summaries; type counts reflect the current language/category/search result. Results render as grouped Audio/Video/Read sections (the old tabs are gone), and the rails plus the result count respect the active filters.

## Favorites and listening progress

Favorites and resume positions are local-first:

- Anonymous visitors are stored only in the browser (`noor-dhikr-user` localStorage) and never call the user-data APIs.
- Signed-in users sync through `GET/POST/DELETE /api/dhikr/favorites` and `/api/dhikr/progress`. Rows are owner-scoped by the signed-in `userId` or the signed `noor_anon` cookie, never by a client-supplied id.
- Deleting a content row cascades its favorites and progress. Deleting a collection never touches user data.
- Progress is last-write-wins by `updatedAt`, saved at most every five seconds while playing plus on pause/seek/ended/unmount. The resume position is ignored near the start/end of a track.
- `/api/claim` moves any anonymous Dhikr favorites/progress onto the account on sign-in, merging duplicates and keeping the newer progress.

The service worker keeps these endpoints network-only. The public library response never contains favorites, progress or any other per-user field, so it remains safe to cache independently.

## Audio player

The public player supports queue playback, repeat off/one/all, autoplay next, playback speed, seek/scrub, a sleep timer (including “end of track”), start over and Media Session lock-screen controls. Playback preferences persist per device; transient playback state and the sleep timer do not survive a reload.

## Storage

Uploaded files are limited to **50 MB per file**. The file type is derived from its extension, never from the browser-supplied MIME type.

Local/own-server deployments should point `DHIKR_MEDIA_DIR` at a persistent directory **outside** the standalone release, for example:

```env
DHIKR_MEDIA_DIR=/var/www/noor-data/dhikr-media
```

The default is `<cwd>/.data/dhikr-media` for local development. Back up this directory together with Postgres; the release deploy process replaces the app directory and does not carry old `public/` uploads forward.

If `STORAGE_DRIVER=blob` and `BLOB_READ_WRITE_TOKEN` are configured, Dhikr media is stored in Vercel Blob instead; local uploads remain the supported path for this project’s self-hosted target. `media-src` in the CSP allows the Vercel Blob host for that mode.

Local media is served through `GET /api/dhikr/media/:id` with HTTP Range support, so audio and video seek correctly in the browser. Managed media URLs include a `?v=<updatedAt>` version, so replacing a file invalidates browser/service-worker caches for the old file.

## Offline downloads

The service worker snapshots the last successful public `/api/dhikr/library` response (`dhikr-library-v1`) so the Dhikr screen remains browsable after a visit without a network. The snapshot is public content only; favorites and progress stay in their owner-scoped local/API paths.

Admin-uploaded audio/video cards expose a download button. Files are stored by the page in the `dhikr-media-v1` Cache API bucket and served cache-first by the service worker, so downloaded items play offline. The same button removes a download. Bundled seed MP3s need no download — they ship with the app and the service worker caches them normally.

Downloads are user-initiated, request `navigator.storage.persist()` when available, and surface quota/network failures as a toast. Browser storage may still evict data under pressure. The cache survives service-worker version bumps and is not purged on sign-out, matching the Quran audio-download policy.

## Content ownership

Dhikr is entirely admin-managed. The original seven seed rows were removed by migration `20261206180000_remove_dhikr_seed_content`; the bundled `/audio/dhikr/*.mp3` files remain as reusable assets for admin-created entries and the E2E fixture. The Audio, Video, and Read sections start empty until an admin adds content.

When the database is unavailable, `/api/dhikr/library` returns `503` and the public screen shows its normal error/empty state. There is no bundled fallback catalogue, so the page never displays content that is not in the database.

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
