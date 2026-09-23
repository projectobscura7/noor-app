# Noor — Islamic Companion App

## Complete Architecture & Logic Documentation

> **Purpose:** This document explains every part of the codebase so any developer (or AI) can understand, modify, and extend the project.

---

## Table of Contents

1. [Tech Stack](#1-tech-stack)
2. [Project Structure](#2-project-structure)
3. [Routing System](#3-routing-system)
4. [State Management](#4-state-management)
5. [Database (Prisma + SQLite)](#5-database-prisma--sqlite)
6. [Internationalization (i18n)](#6-internationalization-i18n)
7. [App Sections — Deep Dive](#7-app-sections--deep-dive)
   - 7.1 [Landing Page (`#website` / default)](#71-landing-page)
   - 7.2 [Noor App (`#app`)](#72-noor-app--main-pwa)
   - 7.3 [Quran Reader (`#app` → Quran section)](#73-quran-reader)
   - 7.4 [Admin Panel (`#admin`)](#74-admin-panel)
8. [API Routes — Complete Map](#8-api-routes--complete-map)
9. [External APIs Used](#9-external-apis-used)
10. [Key Libraries & Custom Hooks](#10-key-libraries--custom-hooks)
11. [Data Flow Patterns](#11-data-flow-patterns)
12. [Deployment (Vercel)](#12-deployment-vercel)
13. [How to Modify Common Things](#13-how-to-modify-common-things)
14. [Known Quirks & Gotchas](#14-known-quirks--gotchas)

---

## 1. Tech Stack

| Layer | Technology | Version |
|-------|-----------|---------|
| Framework | Next.js (App Router) | 16.x |
| Language | TypeScript | 5.x |
| Styling | Tailwind CSS 4 | 4.x |
| UI Components | shadcn/ui (New York style) | — |
| Icons | Lucide React | — |
| Database ORM | Prisma | 6.x |
| Database | SQLite (file-based) | — |
| Client State | Zustand (with persist middleware) | 5.x |
| Server State | TanStack Query | 5.x |
| Animations | Framer Motion | 12.x |
| Theme | next-themes | 0.4.x |
| Maps | React-Leaflet + Leaflet | — |
| Charts | Recharts | 2.x |
| Markdown | react-markdown | 10.x |
| PWA | Service Worker + Web Manifest | — |
| Audio | Native HTML5 Audio API (custom engine) | — |

---

## 2. Project Structure

```
src/
├── app/
│   ├── page.tsx              # SINGLE page — hash-based routing (landing/app/admin/setup)
│   ├── layout.tsx            # Root layout with Providers (Theme, Settings)
│   ├── globals.css           # Tailwind CSS 4 theme variables (1769 lines)
│   └── api/                  # All API routes (server-side)
│       ├── route.ts          # Health check / root API
│       ├── prayer-times/     # Prayer calculation
│       ├── prayer-log/       # Prayer logging
│       ├── progress/         # Reading progress
│       ├── bookmarks/        # Bookmark CRUD
│       ├── collections/      # Bookmark collections
│       ├── dhikr/            # Dhikr counter persistence
│       ├── ebooks/           # Public ebook listing + download tracking
│       ├── download-zip/     # Project zip download
│       ├── setup-script/     # Self-contained setup script generator
│       └── admin/
│           ├── auth/         # Admin login (password: noor2024)
│           ├── stats/        # Dashboard statistics
│           ├── content/      # CMS content editor
│           ├── media/        # Media library
│           ├── settings/     # App settings management
│           └── ebooks/       # Ebook upload/management
│               └── [id]/     # Single ebook update/delete
├── components/
│   ├── ui/                   # 47 shadcn/ui components (DO NOT modify manually)
│   ├── landing/              # Landing page sections
│   │   ├── LandingPage.tsx   # Main landing orchestrator
│   │   ├── HeroSection.tsx   # Hero with CTA
│   │   ├── FeaturesSection.tsx
│   │   ├── HowItWorksSection.tsx
│   │   ├── ScreenshotsSection.tsx
│   │   ├── StatsSection.tsx
│   │   ├── FAQSection.tsx
│   │   ├── CTASection.tsx
│   │   ├── LandingFooter.tsx
│   │   └── GalaxyBackground.tsx  # Animated star canvas
│   ├── noor/                 # Noor app (home/prayer/tasbeeh/qibla)
│   │   ├── NoorShell.tsx     # Main shell with bottom nav
│   │   ├── NoorAppLoader.tsx # Dynamic import wrapper
│   │   ├── PrayerHome.tsx    # Prayer times home screen
│   │   ├── PrayerSection.tsx # Prayer times list
│   │   ├── PrayerCalendar.tsx # Monthly prayer calendar
│   │   ├── TasbeehCounter.tsx # Dhikr counter
│   │   ├── QiblaDirection.tsx # Qibla compass
│   │   ├── QiblaSection.tsx
│   │   ├── MapView.tsx       # Location picker (Leaflet)
│   │   ├── LocationPicker.tsx
│   │   ├── HomeSection.tsx   # Home dashboard
│   │   ├── SettingsSection.tsx # Noor settings
│   │   ├── DhikrSection.tsx
│   │   ├── BooksSection.tsx  # Ebook library with notes/marks
│   │   └── LanguageSwitcher.tsx
│   ├── quran/                # Full Quran reader app
│   │   ├── QuranApp.tsx      # Main Quran shell with sidebar
│   │   ├── ReaderView.tsx    # Surah reader (Arabic + translations)
│   │   ├── SurahList.tsx     # 114 surahs grid
│   │   ├── JuzList.tsx       # 30 juz index
│   │   ├── SearchView.tsx    # Quran text search
│   │   ├── BookmarksView.tsx # Saved verses
│   │   ├── CollectionsView.tsx # Bookmark folders
│   │   ├── StatisticsView.tsx # Reading stats/streaks
│   │   ├── MemorizationView.tsx # Memorization practice
│   │   ├── TranslationsLibrary.tsx # Browse translations
│   │   ├── TafsirPanel.tsx   # Tafsir display
│   │   ├── TafsirLibrary.tsx
│   │   ├── TajweedLegend.tsx
│   │   ├── AudioPlayer.tsx   # Floating audio player bar
│   │   ├── SettingsPanel.tsx # Quran settings
│   │   ├── ShareSheet.tsx    # Share verse
│   │   ├── SurahInfoPanel.tsx # Surah details
│   │   ├── TranslationPicker.tsx
│   │   ├── CommandPalette.tsx # Cmd+K search
│   │   ├── OnboardingScreen.tsx # First-time onboarding
│   │   ├── DownloadCenter.tsx
│   │   └── DevToolsMenu.tsx  # Debug tools (hidden)
│   ├── admin/                # Admin panel
│   │   ├── AdminPanel.tsx    # Main admin orchestrator
│   │   ├── AdminLogin.tsx    # Password login screen
│   │   ├── AdminSidebar.tsx  # Admin sidebar navigation
│   │   ├── DashboardView.tsx # Stats dashboard
│   │   ├── ContentEditorView.tsx # Markdown content editor
│   │   ├── MediaLibraryView.tsx # Image upload/management
│   │   ├── BooksView.tsx     # Ebook upload/management
│   │   └── SettingsView.tsx  # App settings editor
│   ├── setup/
│   │   └── SetupExportView.tsx # Project export page
│   ├── install-prompt.tsx    # PWA install prompt
│   └── pwa-register.tsx      # Service worker registration
├── stores/                   # Zustand stores
│   ├── useNoorStore.ts       # Noor app state (nav, location, tasbeeh)
│   ├── useQuranStore.ts      # Quran state (reading, bookmarks, audio, settings)
│   ├── useAdminStore.ts      # Admin auth state
│   ├── useBookNotesStore.ts  # Private book notes/marks
│   └── useDevToolsStore.ts   # Dev tools toggle
├── lib/                      # Utility libraries
│   ├── db.ts                 # Prisma client singleton + isDbAvailable()
│   ├── quran-types.ts        # All TypeScript interfaces + Tajweed rules
│   ├── prayer-times.ts       # Prayer time calculation (spherical trigonometry)
│   ├── hijri-date.ts         # Gregorian ↔ Hijri conversion (Kuwaiti algorithm)
│   ├── use-prayer-times.ts   # React hook for prayer times
│   ├── use-quran-settings.ts # React hook for Quran settings
│   ├── audio-cache.ts        # IndexedDB audio caching
│   ├── translation-cache.ts  # Translation text caching
│   ├── tajweed-renderer.ts   # Tajweed-colored Arabic rendering
│   ├── verse-of-the-day.ts   # Random verse picker
│   ├── app-settings.tsx      # React Context for app-wide settings
│   ├── ebooks-static.ts      # Fallback ebook data (Vercel static)
│   ├── use-local-dhikr.ts    # localStorage dhikr persistence
│   ├── use-local-prayer-log.ts # localStorage prayer log
│   ├── use-online-status.ts  # Online/offline detection
│   └── utils.ts              # cn() helper for Tailwind class merging
├── data/                     # Static reference data
│   ├── surahs.ts             # All 114 surah metadata
│   ├── surah-info.ts         # Extended surah info
│   ├── translation-editions.ts # Available translation list
│   └── tafsir-editions.ts    # Available tafsir list
├── hooks/
│   ├── use-mobile.ts         # Mobile viewport detection
│   ├── use-toast.ts          # Toast notifications
│   ├── useAudioEngine.ts     # Full audio playback engine (573 lines)
│   └── useTranslationDownloader.ts # Download translations for offline
└── lib/i18n/
    ├── index.ts              # translate() function + useT() hook
    ├── types.ts              # Locale type + LOCALES config
    └── locales/
        ├── en.ts             # English (primary)
        ├── az.ts             # Azerbaijani
        ├── tr.ts             # Turkish
        ├── ka.ts             # Georgian
        └── ru.ts             # Russian

prisma/
└── schema.prisma             # Database schema

public/
├── manifest.json             # PWA manifest
├── sw.js                     # Service worker
├── noor-app.zip              # Project export zip
└── books/                    # Uploaded ebook PDFs
```

---

## 3. Routing System

**There is only ONE page: `src/app/page.tsx`**

The app uses **hash-based routing** (not file-system routing):

| Hash | View | Component | Description |
|------|------|-----------|-------------|
| `""` (default) | Landing | `LandingPage` | Marketing website |
| `#app` | Noor App | `NoorAppLoader` → `NoorShell` | Main PWA app |
| `#admin` | Admin | `AdminPanel` | Admin dashboard |
| `#setup` | Export | `SetupExportView` | Project export page |

All heavy views are **dynamically imported** with `next/dynamic` and `ssr: false` to keep the initial bundle small.

**How it works in `page.tsx`:**
```tsx
useEffect(() => {
  const handleHash = () => {
    const hash = window.location.hash.replace('#', '');
    if (hash === 'app') setView('app');
    else if (hash === 'admin') setView('admin');
    else if (hash === 'setup') setView('setup');
    else setView('website');
  };
  handleHash();
  window.addEventListener('hashchange', handleHash);
}, []);
```

Inside the Noor App and Quran App, **internal navigation** uses Zustand state (not URLs):
- `useNoorStore.currentView` — `'home' | 'quran' | 'tasbeeh' | 'qibla' | 'more'`
- `useQuranStore.currentView` — `'surah-list' | 'reader' | 'search' | 'bookmarks' | ...`

---

## 4. State Management

### 4.1 Zustand Stores (Client-Side, Persisted to localStorage)

| Store | Key | What it holds |
|-------|-----|--------------|
| `useNoorStore` | `noor-app-storage` | Navigation view, GPS lat/lng, tasbeeh count/target/dhikr, prayer calculation method |
| `useQuranStore` | `quran-app-storage` | Current surah, Arabic/translation data, audio state, bookmarks, collections, read verses, reading streak, daily goal, all Quran settings (font sizes, reciter, reading mode, etc.) |
| `useAdminStore` | `noor-admin-auth` | Auth state, sidebar toggle, active section |
| `useBookNotesStore` | `noor-book-notes` | Private per-ebook notes and marks (bookmark/reading/finished) |
| `useDevToolsStore` | (not persisted) | Dev tools panel open/close |

**Migration system:** `useQuranStore` has a `migrate()` function that handles version upgrades:
- v0→v1: `selectedTranslation` (string) → `selectedTranslations` (string[])
- v1→v2: Fixed wrong translation IDs

### 4.2 App Settings Context

`src/lib/app-settings.tsx` exports a `SettingsProvider` (React Context) + `useAppSettings()` hook.

**It is separate from Zustand** and handles:
- Prayer method, Asr method, GPS coordinates
- Appearance (hijri date, time format)
- Quran reading settings (font sizes, modes, translations, reciter)

**The `useQuranStore.settings` also has Quran settings** — these two can overlap. The SettingsProvider is the "global" context used by the Noor shell; the store settings are specific to the Quran reader.

### 4.3 Server State

TanStack Query is available but **minimally used** — most data fetching is done with plain `useEffect` + `fetch()` or custom hooks. The app heavily relies on Zustand's `persist` middleware for offline-first data.

---

## 5. Database (Prisma + SQLite)

### Schema (`prisma/schema.prisma`)

```prisma
datasource db {
  provider = "sqlite"
  url      = env("DATABASE_URL")  // "file:./db/noor.db"
}

model User              { id, email, name, createdAt, updatedAt }
model Post              { id, title, content, published, authorId, ... }
model Bookmark          { id, surahNumber, ayahNumber, collectionId?, note?, collection? }
model BookmarkCollection { id, name, description?, color, bookmarks[] }
model ReadingProgress   { id, surahNumber, ayahNumber, readAt, @@unique([surahNumber, ayahNumber]) }
model LastRead          { id, surahNumber, ayahNumber, @@unique([surahNumber, ayahNumber]) }
model SiteContent       { id, key (unique), value, type, section }
model MediaFile         { id, filename, url, mimeType, size, alt?, folder }
model Ebook             { id, title, author?, description?, category, language, pages?, fileName, fileUrl, fileSize, mimeType, coverUrl?, featured, downloads }
```

### DB Access Pattern

**Critical:** The app is designed to work **with or without a database** (for Vercel serverless).

```typescript
import { db, isDbAvailable } from '@/lib/db';

// In every API route:
if (!(await isDbAvailable())) {
  // Return fallback data or empty result
  return NextResponse.json(/* fallback */);
}
// Use db normally
const data = await db.bookmark.findMany();
```

`db` is a **Proxy** that lazily creates a singleton PrismaClient. `isDbAvailable()` tries to connect once and caches the result.

**Environment:** `.env.local` must contain:
```
DATABASE_URL="file:./db/noor.db"
```

---

## 6. Internationalization (i18n)

### Architecture

- **Custom system** (not next-intl for translations, though the package is installed)
- 5 locales: `en`, `az`, `tr`, `ka`, `ru` (English is default/fallback)
- Each locale is a flat nested object in `src/lib/i18n/locales/{locale}.ts`

### Usage

```tsx
import { useT, useLocale, useLocaleInfo } from '@/lib/i18n';

function MyComponent() {
  const t = useT();                    // t('nav.home') → "Home"
  const locale = useLocale();          // 'en' | 'az' | ...
  const info = useLocaleInfo();        // { code, name, nativeName, flag, dir }
  return <h1>{t('quran.theNobleQuran')}</h1>;
}
```

### How it works

1. `useI18nStore` (Zustand, persisted) stores the selected locale
2. On first visit, `detectLocale()` checks `localStorage` → browser `navigator.language` → falls back to `'en'`
3. `translate(locale, key, params?)` resolves dot-path keys: `t('nav.home')` → looks up `locales[locale].nav.home`
4. Supports interpolation: `t('home.prayed', { count: 5 })` → `"You prayed {{count}} times"`
5. Missing keys fall back to English, then return the key itself (so missing translations are visible)

### Adding a new translation key

Add the same key to ALL 5 locale files:
```ts
// en.ts
export default { ..., newSection: { title: 'New Section' } };

// az.ts
export default { ..., newSection: { title: 'Yeni Bölmə' } };
// ... same for tr, ka, ru
```

### Translation key structure (namespaces)

Each locale file has top-level namespaces: `nav`, `home`, `prayer`, `quran`, `search`, `bookmarks`, `settings`, `dhikr`, `qibla`, `stats`, `memorization`, `tafsir`, `audio`, `onboarding`, `books`, `admin`, etc.

---

## 7. App Sections — Deep Dive

### 7.1 Landing Page

**Component:** `src/components/landing/LandingPage.tsx`

A single-page marketing site with animated galaxy background. Sections:
- Hero with CTA ("Open App")
- Features, How It Works, Screenshots, Stats, FAQ, CTA, Footer

**Important:** The navbar has a "Download ZIP" link (`<a href="/noor-app.zip" download>`) for project export.

### 7.2 Noor App (Main PWA)

**Entry:** `NoorAppLoader` (dynamic import) → `NoorShell`

**NoorShell** (`src/components/noor/NoorShell.tsx`) is the main container:
- **Bottom tab navigation** on mobile: Home, Quran, Dhikr, Qibla, More
- **Sidebar navigation** on desktop (collapsible)
- Integrates: `PrayerHome`, `QuranApp`, `TasbeehCounter`, `QiblaDirection`
- Language switcher in header
- Dark/light theme toggle

**Sub-sections:**

#### PrayerHome (`home-section.tsx`)
- Shows today's prayer times (fetched from `/api/prayer-times`)
- Hijri date display (calculated client-side via `hijri-date.ts`)
- Next prayer countdown
- Quick actions (qibla, tasbeeh, quran)
- Verse of the day

#### PrayerSection / PrayerCalendar
- Full prayer times list
- Monthly calendar view with prayer log
- Asr method selection (Shafi'i / Hanafi)

#### TasbeehCounter
- Dhikr counter with vibration feedback
- Preset dhikr phrases (SubhanAllah, Alhamdulillah, Allahu Akbar, etc.)
- Custom target (33, 99, 100, 1000)
- Reset functionality

#### QiblaDirection
- Calculates Qibla direction using GPS coordinates
- Renders a compass (CSS rotation based on bearing)
- Uses `react-leaflet` + `MapView` for location picking

#### BooksSection (`books-section.tsx`)
- Displays ebooks from API (`/api/ebooks`) or static fallback
- Per-book private notes (stored in `useBookNotesStore`)
- Per-book marks: bookmark, currently reading, finished
- Download tracking (POST to `/api/ebooks`)
- NO admin UI here (admin is separate at `#admin`)

### 7.3 Quran Reader

**Entry:** `QuranApp` (`src/components/quran/QuranApp.tsx`)

This is a **complete Quran study application** with sidebar navigation:

#### ReaderView (`ReaderView.tsx`)
The core reading experience:
- Loads Arabic text from `https://api.alquran.cloud/v1/surah/{number}`
- Loads selected translations from `https://api.alquran.cloud/v1/surah/{number}/{edition}`
- Supports 4 reading modes: `mushaf` (Arabic only), `translation`, `both`, `classic`
- Optional tajweed coloring (from `quran-tajweed` edition)
- Optional word-by-word translation
- Per-verse bookmarking
- Click verse → shows tafsir panel, share sheet
- Auto-scroll during audio playback

#### Audio System (`useAudioEngine.ts` — 573 lines)
Custom audio engine built on HTML5 Audio:
- Streams audio from `https://cdn.islamic.network/quran/audio/128/{reciter}/{ayah}.mp3`
- Caches audio in **IndexedDB** via `audio-cache.ts` for offline use
- Playback controls: play/pause, next/prev, seek, speed, volume
- Repeat modes: none, single ayah, all surah, range
- Configurable delay between ayahs
- Queue management for continuous playback

#### SearchView
- Searches via `https://api.alquran.cloud/v1/search/{query}/all/en`
- Groups results by surah
- Click result → opens ReaderView at that verse

#### MemorizationView
- Hides translations to test memorization
- Shows first letter of each word as hint
- Peek/reveal functionality

#### StatisticsView
- Reading streak (consecutive days)
- Total verses read
- Daily goal progress
- Juz completion percentage

#### TranslationsLibrary / TafsirLibrary
- Browse available translations from `translation-editions.ts`
- Browse tafsir from `tafsir-editions.ts`
- Download for offline (via `useTranslationDownloader`)

### 7.4 Admin Panel

**Entry:** `AdminPanel` → `AdminLogin`

**Authentication:**
- Password + secret: env vars `ADMIN_PASSWORD` / `ADMIN_SECRET` (no fallbacks in production)
- Login: `POST /api/admin/auth` returns an HMAC-signed token valid 24h (`noor.<exp>.<sig>`), rate limited 5/min/IP
- Requests: `Authorization: Bearer noor.<exp>.<sig>`; the client stores the token in `localStorage`

**Sections:**

| Section | Component | What it does |
|---------|-----------|-------------|
| Dashboard | `DashboardView` | Shows stats (total verses read, bookmarks, ebooks, etc.) |
| Content | `ContentEditorView` | Edit site content (CMS) stored in `SiteContent` table |
| Media | `MediaLibraryView` | Upload/manage images (storage driver: `public/uploads/` or Vercel Blob) |
| Books | `BooksView` | Upload ebooks (PDF), manage metadata, toggle featured |
| Settings | `SettingsView` | Edit app settings stored in DB |

**Admin ebook upload flow:**
1. Admin selects PDF file + fills metadata (title, author, category, etc.)
2. POST to `/api/admin/ebooks` with `FormData`
3. Server stores the file through `lib/storage.ts` — local driver: `public/books/{timestamp}-{filename}`; blob driver (Vercel Blob): object storage URL (set `BLOB_READ_WRITE_TOKEN`)
4. Server creates `Ebook` record in Prisma DB (the DB is the only catalog — no filesystem manifest mirror)

---

## 8. API Routes — Complete Map

### Public APIs

| Method | Route | Purpose |
|--------|-------|---------|
| GET | `/api/health` | Health check (DB + L2 cache + rate-limit backend, latency, uptime) |
| GET | `/api/prayer-times` | Calculate prayer times (query: `latitude`, `longitude`, `method`, `asrMethod`) |
| GET/POST | `/api/prayer-log` | Get/log prayer times |
| GET/POST | `/api/progress` | Get/submit reading progress |
| GET/POST/DELETE | `/api/bookmarks` | Bookmark CRUD |
| GET/POST/PUT/DELETE | `/api/collections` | Collection CRUD |
| GET/POST | `/api/dhikr` | Get/submit dhikr count |
| GET | `/api/ebooks` | List ebooks (DB seeded from static catalog → static fallback) |
| POST | `/api/ebooks` | Track ebook download |
| GET | `/api/quran/surah` | List all surahs |
| GET | `/api/quran/surah/[id]` | Get surah by number |
| GET | `/api/quran/search` | Search Quran text |
| GET | `/api/quran/tafsir/[id]` | Get tafsir for surah |
| GET | `/api/quran/tajweed/[id]` | Get tajweed-colored text |
| GET | `/api/quran/wordbyword/[id]` | Get word-by-word translation |
| GET | `/api/quran/audio/[reciter]/[ayah]` | Proxy audio with caching headers |
| GET | `/api/editions` | Translation + tafsir catalog (DB → static fallback) |
| GET | `/api/verse-of-the-day` | Deterministic daily verse (DB → static fallback) |
| GET | `/api/download-zip` | Stream project zip (404 until `public/noor-app.zip` exists) |
| GET | `/api/setup-script` | Permanently disabled (404) — security hotfix |

### Admin APIs (require `Authorization: Bearer noor.<exp>.<sig>` — see `lib/admin-auth.ts`)

| Method | Route | Purpose |
|--------|-------|---------|
| POST | `/api/admin/auth` | Login (returns a signed, expiring token) |
| GET | `/api/admin/stats` | Dashboard statistics |
| GET/POST/PUT | `/api/admin/content` | CMS content (bulk PUT) |
| GET/POST | `/api/admin/media` | Media library |
| DELETE | `/api/admin/media` | Delete media (query: `id`) |
| GET/PUT | `/api/admin/settings` | App settings |
| GET/POST | `/api/admin/ebooks` | List/upload ebooks |
| PUT/DELETE | `/api/admin/ebooks/[id]` | Update/delete single ebook |
| GET/POST/DELETE | `/api/admin/editions` | Edition catalog CRUD |

---

## 9. External APIs Used

| API | Base URL | Purpose |
|-----|----------|---------|
| Al Quran Cloud | `https://api.alquran.cloud/v1/` | Arabic text, translations, tajweed, search |
| Islamic Network CDN | `https://cdn.islamic.network/quran/audio/128/` | Audio recitations |
| Aladhan | `https://api.aladhan.com/v1/` | Prayer times (alternative, not actively used — custom calculation preferred) |

**Note:** Prayer times are calculated **client-side** using `prayer-times.ts` (spherical trigonometry). The server API at `/api/prayer-times` does the same calculation. The app does NOT depend on Aladhan for prayer times.

---

## 10. Key Libraries & Custom Hooks

### Custom Hooks

| Hook | File | Purpose |
|------|------|---------|
| `useT()` | `lib/i18n/index.ts` | Translation function |
| `useLocale()` | `lib/i18n/index.ts` | Current locale code |
| `useLocaleInfo()` | `lib/i18n/index.ts` | Full locale info (name, flag, dir) |
| `useAppSettings()` | `lib/app-settings.tsx` | Global app settings context |
| `usePrayerTimes()` | `lib/use-prayer-times.ts` | Fetch/cache prayer times |
| `useQuranSettings()` | `lib/use-quran-settings.ts` | Quran-specific settings |
| `useAudioEngine()` | `hooks/useAudioEngine.ts` | Full audio playback engine |
| `useTranslationDownloader()` | `hooks/useTranslationDownloader.ts` | Download translation for offline |
| `useMobile()` | `hooks/use-mobile.ts` | `window.innerWidth < 768` |
| `useOnlineStatus()` | `lib/use-online-status.ts` | Online/offline detection |

### Utility Libraries

| Module | Purpose |
|--------|---------|
| `db.ts` | Prisma singleton + `isDbAvailable()` fallback pattern |
| `prayer-times.ts` | Prayer calculation with 7 methods (MWL, ISNA, Egypt, Makkah, Karachi, Tehran, Jafari) |
| `hijri-date.ts` | Gregorian ↔ Hijri conversion (Kuwaiti Algorithm, ±1 day accuracy) |
| `audio-cache.ts` | IndexedDB-based audio file caching |
| `translation-cache.ts` | In-memory translation text caching |
| `tajweed-renderer.ts` | Renders Arabic text with tajweed color coding |
| `verse-of-the-day.ts` | Deterministic daily verse based on date |
| `ebooks-static.ts` | Fallback ebook data when DB is unavailable |

---

## 11. Data Flow Patterns

### Pattern 1: API with DB Fallback

Most API routes follow this pattern:
```
Request → isDbAvailable()?
  ├─ Yes → Query Prisma DB
  └─ No  → Return static fallback / empty array
```

### Pattern 2: Client-Side Fetch + Zustand Cache

Components fetch data in `useEffect`, store in Zustand:
```
Component mounts → fetch('/api/...') → setZustandState(data)
→ Subsequent renders use cached Zustand state
```

### Pattern 3: Direct External API (No Proxy)

The Quran reader fetches directly from `api.alquran.cloud` (not through our API):
```
ReaderView → fetch('https://api.alquran.cloud/v1/surah/1') → setState
```

This means the reader works even without our backend. The `/api/quran/*` routes exist for caching/proxying but the reader primarily calls external APIs directly.

### Pattern 4: Audio Streaming + IndexedDB Cache

```
useAudioEngine → Check IndexedDB cache
  ├─ Cached → Create blob URL from cache → Play
  └─ Not cached → Fetch from cdn.islamic.network → Store in IndexedDB → Play
```

### Pattern 5: Offline-First with localStorage

All user preferences, bookmarks, reading progress, and notes are stored in localStorage via Zustand's `persist` middleware. The app works fully offline for:
- Prayer time calculation (pure math)
- Hijri date (pure math)
- Quran reading (cached in memory/IndexedDB)
- Tasbeeh counter
- Bookmarks and notes
- All settings

---

## 12. Deployment (Vercel)

### `vercel.json` Configuration

- **Security headers** on all routes: X-Frame-Options, CSP, XSS Protection, etc.
- **CSP** allows: `self`, `api.alquran.cloud`, `cdn.islamic.network`, `api.aladhan.com`, `fonts.googleapis.com`
- **Service Worker** headers: no-cache + `Service-Worker-Allowed: /`
- **PWA manifest**: cached 1 hour
- **Icons**: cached 1 year (immutable)

### Vercel-Specific Fallbacks

Since Vercel serverless doesn't have persistent SQLite:
- `isDbAvailable()` returns `false` (it re-probes every 5s while down / 30s while up)
- APIs fall back to static data:
  - Ebooks → `STATIC_EBOOKS` from `ebooks-static.ts` (curated catalog, no filesystem mirror)
  - Editions → `translation-editions.ts` / `tafsir-editions.ts`
  - Verses → static pool in `verse-of-the-day.ts`
  - Content → hardcoded defaults
  - Stats → computed from localStorage data (sent by client)
- Uploads: configure `BLOB_READ_WRITE_TOKEN` so admin media/ebooks persist (the local `public/` driver does not survive serverless deployments)

### PWA

- `public/manifest.json` — Web App Manifest
- `public/sw.js` — Service Worker for offline caching
- `src/components/pwa-register.tsx` — Registers SW on mount
- `src/components/install-prompt.tsx` — Captures `beforeinstallprompt` event

---

## 13. How to Modify Common Things

### Add a new page/section to the Noor App

1. Create component in `src/components/noor/my-section.tsx`
2. Add view type to `NoorViewType` in `useNoorStore.ts`
3. Add nav item in `NoorShell.tsx` → `navKeys` array
4. Add render case in `NoorShell.tsx` → switch statement
5. Add translation keys to all 5 locale files

### Add a new page to the Quran App

1. Create component in `src/components/quran/MyView.tsx`
2. Add view type to `ViewType` in `quran-types.ts`
3. Add nav item in `QuranApp.tsx` → `allNavItems`
4. Add render case in `QuranApp.tsx` → `renderView()`

### Add a new API route

1. Create file at `src/app/api/my-route/route.ts`
2. Use `isDbAvailable()` pattern if using DB
3. Return `NextResponse.json(data)` (or error)
4. Add to CSP in `vercel.json` if calling external APIs

### Add a new translation language

1. Add locale to `Locale` type in `lib/i18n/types.ts`
2. Add to `LOCALES` array
3. Create `lib/i18n/locales/my.ts` with all keys (copy from `en.ts`)
4. Import and add to `TRANSLATIONS` record in `lib/i18n/index.ts`

### Add a new database model

1. Add model to `prisma/schema.prisma`
2. Run `npx prisma db push` (development) or `npx prisma migrate dev`
3. Create API route that uses `db.modelName`
4. Always wrap in `if (!(await isDbAvailable()))` check

### Change prayer calculation method

Default method is stored in `useNoorStore.calculationMethod` (number).
Available methods defined in `prayer-times.ts` → `PRAYER_METHODS` array.
The number maps to the array index (0=MWL, 1=ISNA, etc.).

---

## 14. Known Quirks & Gotchas

1. **Only one route (`/`)**: All views are rendered by `page.tsx` via hash routing. Do NOT create new pages in `src/app/`.

2. **DB proxy pattern**: Always use `isDbAvailable()` before any Prisma query. The app must work without a database.

3. **Admin auth is env-based**: `ADMIN_PASSWORD` + `ADMIN_SECRET` come from the environment (no fallbacks in production). Login returns an HMAC-signed, 24h-expiring token; API routes require `Authorization: Bearer noor.<exp>.<sig>`. Login is rate limited (5/min/IP).

4. **Duplicate settings**: Quran settings exist in both `AppSettings` (context) and `useQuranStore.settings` (Zustand). They can overlap. Be careful when modifying settings to update the right one.

5. **Direct external API calls**: The Quran reader calls `api.alquran.cloud` directly from the browser (not proxied through our API). This means CORS must allow it (it does).

6. **Static fallbacks for Vercel**: When deploying to Vercel (no SQLite), ebooks/editions/verses fall back to their static data files. Admin writes require a persistent database (use Postgres) and a blob token for uploads.

7. **Audio caching in IndexedDB**: Audio files are cached in the browser's IndexedDB, not in localStorage (which has a 5-10MB limit). The `audio-cache.ts` module handles this.

8. **Tailwind CSS 4**: This project uses Tailwind CSS v4 (not v3). Configuration is in `globals.css` with `@theme` directive, not in `tailwind.config.ts` (which exists but is mostly for plugins).

9. **`z-ai-web-dev-sdk`**: This package is installed for AI features (LLM, VLM, TTS, etc.) but is ONLY used in backend API routes, never in client code. Do not import it in client components.

10. **Image assets**: Images in `public/` are excluded from the zip export to keep it small. The landing page uses gradient backgrounds and CSS, not image files.

11. **The `Download ZIP` button**: In the landing page navbar, this links to `/noor-app.zip` (a static file in `public/`). It's generated by running the zip creation command manually or via the setup-script API.

12. **Gateway/Proxy**: If deployed behind a proxy (like chat.z.ai), binary downloads may be blocked. The `#setup` page provides a text-based fallback (copies a bash setup script to clipboard).

---

## Quick Reference: Key Files to Edit for Common Tasks

| Task | File(s) |
|------|---------|
| Change landing page | `components/landing/*` |
| Change home screen | `components/noor/HomeSection.tsx` |
| Change prayer times UI | `components/noor/PrayerSection.tsx`, `prayer-times.ts` |
| Change Quran reader | `components/quran/ReaderView.tsx` |
| Change audio player | `components/quran/AudioPlayer.tsx`, `hooks/useAudioEngine.ts` |
| Change admin panel | `components/admin/*` |
| Change translations | `lib/i18n/locales/*.ts` |
| Change database schema | `prisma/schema.prisma` → `npx prisma db push` |
| Change color theme | `app/globals.css` (CSS variables) |
| Add new API | `app/api/my-route/route.ts` |
| Add new Zustand store | `stores/useMyStore.ts` |
| Change PWA manifest | `public/manifest.json` |
| Change security headers | `vercel.json` |
| Change admin password | `.env` (`ADMIN_PASSWORD` + `ADMIN_SECRET`) — restart the server; old tokens stop working |