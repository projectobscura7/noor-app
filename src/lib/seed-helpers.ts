/**
 * Lazy DB seeders (Phase C1/C3/C4, docs/BACKEND-AUDIT.md §10).
 *
 * Static data files remain in the repo as the seed source AND the offline
 * fallback. Each seeder is idempotent, guarded by an in-process flag so it
 * runs at most once per server instance, and fails silently — the app keeps
 * working from static data if the DB is unavailable.
 *
 * Seeders are INSERT-ONLY (`createMany ... skipDuplicates`): rows that already
 * exist are never rewritten, so admin edits survive restarts and public
 * requests. New static entries are added; removed static entries are left for
 * an admin to delete deliberately.
 */
import { getDb, isDbAvailable } from '@/lib/db';
import { STATIC_EBOOKS } from '@/lib/ebooks-static';
import { TRANSLATION_EDITIONS } from '@/data/translation-editions';
import { TAFSIR_EDITIONS } from '@/data/tafsir-editions';
import { VERSE_POOLS, type DailyVerse } from '@/lib/verse-of-the-day';
import { PRAYER_METHODS } from '@/lib/prayer-times';
import { reciters as RECITERS } from '@/data/surahs';
import { TAJWEED_RULES } from '@/lib/quran-types';
import { ISLAMIC_EVENTS, type IslamicEvent, getEventColor } from '@/lib/hijri-date';
import { registerEdition } from '@/lib/quran-editions';

const seeded = {
  ebooks: false,
  editions: false,
  verses: false,
  prayerMethods: false,
  reciters: false,
  tajweedRules: false,
  islamicEvents: false,
};

/**
 * Persistent seed markers. The in-process flags reset on every restart; without
 * a DB marker a lazy seeder would resurrect every curated row an admin deleted.
 * Bump the version only for a deliberate re-seed (which may restore old rows).
 */
const SEED_KEYS = {
  ebooks: 'seed:curated-ebooks:v1',
  editions: 'seed:editions:v1',
  verses: 'seed:verse-pool:v1',
  prayerMethods: 'seed:prayer-methods:v1',
  reciters: 'seed:reciters:v1',
  tajweedRules: 'seed:tajweed-rules:v1',
  islamicEvents: 'seed:islamic-events:v1',
} as const;

async function hasSeedMarker(db: ReturnType<typeof getDb>, key: string): Promise<boolean> {
  const row = await db.appConfig.findUnique({ where: { key }, select: { key: true } });
  return Boolean(row);
}

async function markSeedComplete(db: ReturnType<typeof getDb>, key: string): Promise<void> {
  await db.appConfig.upsert({
    where: { key },
    create: { key, value: true, type: 'seed-marker', section: 'system' },
    update: { value: true },
  });
}

/** True once the curated ebook catalog is seeded — gates the static merge. */
export function curatedEbooksSeeded(): boolean {
  return seeded.ebooks;
}

/** C1: curated ebooks → Ebook rows (source='curated', id-preserving). */
export async function ensureCuratedEbooks(): Promise<void> {
  if (seeded.ebooks || !(await isDbAvailable())) return;
  try {
    const db = getDb();
    if (await hasSeedMarker(db, SEED_KEYS.ebooks)) {
      seeded.ebooks = true;
      return;
    }
    await db.ebook.createMany({
      data: STATIC_EBOOKS.map((book) => ({
        id: book.id,
        title: book.title,
        author: book.author,
        description: book.description,
        content: book.content || null,
        category: book.category,
        language: book.language,
        pages: book.pages,
        fileName: book.fileName,
        fileUrl: book.fileUrl,
        fileSize: book.fileSize,
        mimeType: 'application/pdf',
        coverUrl: book.coverUrl || null,
        featured: book.isFeatured,
        source: 'curated',
        downloads: book.downloads ?? 0,
      })),
      skipDuplicates: true,
    });
    await markSeedComplete(db, SEED_KEYS.ebooks);
    seeded.ebooks = true;
  } catch (error) {
    console.error('[seed] curated ebooks failed (static fallback active):', String(error).slice(0, 200));
  }
}

/** C3: translation + tafsir catalogs → Edition rows; registers ids in the proxy allowlist. */
export async function ensureEditions(): Promise<void> {
  if (seeded.editions || !(await isDbAvailable())) return;
  const db = getDb();

  // 1. Seed the static catalogs (insert-only) — DB becomes an editable copy.
  //    A persistent marker stops a restart from resurrecting deleted editions.
  try {
    if (await hasSeedMarker(db, SEED_KEYS.editions)) {
      // Already seeded — skip straight to registration below.
    } else {
      await db.edition.createMany({
        data: [
          ...TRANSLATION_EDITIONS.map((edition) => ({
            id: edition.id,
            kind: 'translation',
            name: edition.name,
            language: edition.language,
            meta: edition as unknown as object,
          })),
          ...TAFSIR_EDITIONS.map((edition) => ({
            id: edition.id,
            kind: 'tafsir',
            name: edition.name,
            language: edition.language,
            meta: edition as unknown as object,
          })),
        ],
        skipDuplicates: true,
      });
      await markSeedComplete(db, SEED_KEYS.editions);
    }
  } catch (error) {
    console.error('[seed] edition catalog failed (static fallback active):', String(error).slice(0, 200));
  }

  // 2. Register every edition present in the DB (static + admin-added) so the
  //    proxy sanitizers accept them on this instance without a deploy
  try {
    const rows = await db.edition.findMany({
      select: { id: true, kind: true, name: true, language: true },
    });
    for (const row of rows) {
      registerEdition({ id: row.id, kind: row.kind, name: row.name, language: row.language });
    }
    seeded.editions = true;
  } catch (error) {
    console.error('[seed] edition registration failed:', String(error).slice(0, 200));
  }
}

/** C4: verse pool → VerseOfTheDay rows. */
export async function ensureVersePool(): Promise<void> {
  if (seeded.verses || !(await isDbAvailable())) return;
  try {
    const db = getDb();
    if (await hasSeedMarker(db, SEED_KEYS.verses)) {
      seeded.verses = true;
      return;
    }
    const rows: Array<{ verse: DailyVerse; key: string }> = [];
    for (const [holidayKey, verses] of Object.entries(VERSE_POOLS.holiday)) {
      for (const verse of verses) rows.push({ verse, key: holidayKey });
    }
    for (const verse of VERSE_POOLS.friday) rows.push({ verse, key: 'friday' });
    for (const verse of VERSE_POOLS.daily) rows.push({ verse, key: 'daily' });

    // Deterministic pseudo-id per (key, surah, ayah) so re-seeding never
    // duplicates; existing (possibly admin-edited) rows are left untouched.
    await db.verseOfTheDay.createMany({
      data: rows.map(({ verse, key }) => ({
        id: `votd-${key}-${verse.surah}-${verse.ayah}`,
        key,
        surah: verse.surah,
        ayah: verse.ayah,
        text: verse.text,
        arabic: verse.arabic,
        name: verse.name,
        occasion: verse.occasion ?? null,
        occasionEmoji: verse.occasionEmoji ?? null,
      })),
      skipDuplicates: true,
    });
    await markSeedComplete(db, SEED_KEYS.verses);
    seeded.verses = true;
  } catch (error) {
    console.error('[seed] verse pool failed (static fallback active):', String(error).slice(0, 200));
  }
}

/** Dynamic: prayer methods → PrayerMethod rows. */
export async function ensurePrayerMethods(): Promise<void> {
  if (seeded.prayerMethods || !(await isDbAvailable())) return;
  try {
    const db = getDb();
    if (await hasSeedMarker(db, SEED_KEYS.prayerMethods)) {
      seeded.prayerMethods = true;
      return;
    }
    await db.prayerMethod.createMany({
      data: PRAYER_METHODS.map((method, index) => ({
        id: method.id,
        name: method.name,
        displayName: method.shortName,
        params: method as unknown as object,
        isActive: true,
        sortOrder: index,
      })),
      skipDuplicates: true,
    });
    await markSeedComplete(db, SEED_KEYS.prayerMethods);
    seeded.prayerMethods = true;
  } catch (error) {
    console.error('[seed] prayer methods failed (static fallback active):', String(error).slice(0, 200));
  }
}

/** Dynamic: reciters → Reciter rows. */
export async function ensureReciters(): Promise<void> {
  if (seeded.reciters || !(await isDbAvailable())) return;
  try {
    const db = getDb();
    if (await hasSeedMarker(db, SEED_KEYS.reciters)) {
      seeded.reciters = true;
      return;
    }
    await db.reciter.createMany({
      data: RECITERS.map((reciter, index) => ({
        id: reciter.id,
        name: reciter.name,
        nameArabic: reciter.nameArabic,
        style: reciter.style,
        quality: reciter.quality ? [reciter.quality] : [64, 128],
        folder: reciter.folder || null,
        surahUrl: reciter.surahUrl || null,
        isActive: true,
        sortOrder: index,
      })),
      skipDuplicates: true,
    });
    await markSeedComplete(db, SEED_KEYS.reciters);
    seeded.reciters = true;
  } catch (error) {
    console.error('[seed] reciters failed (static fallback active):', String(error).slice(0, 200));
  }
}

/** Dynamic: tajweed rules → TajweedRule rows. */
export async function ensureTajweedRules(): Promise<void> {
  if (seeded.tajweedRules || !(await isDbAvailable())) return;
  try {
    const db = getDb();
    if (await hasSeedMarker(db, SEED_KEYS.tajweedRules)) {
      seeded.tajweedRules = true;
      return;
    }
    const rules = Object.values(TAJWEED_RULES);
    await db.tajweedRule.createMany({
      data: rules.map((rule, index) => ({
        id: rule.id,
        label: rule.label,
        labelAr: rule.labelAr,
        color: rule.color,
        description: rule.description,
        isActive: true,
        sortOrder: index,
      })),
      skipDuplicates: true,
    });
    await markSeedComplete(db, SEED_KEYS.tajweedRules);
    seeded.tajweedRules = true;
  } catch (error) {
    console.error('[seed] tajweed rules failed (static fallback active):', String(error).slice(0, 200));
  }
}

/** Dynamic: islamic events → IslamicEvent rows. */
export async function ensureIslamicEvents(): Promise<void> {
  if (seeded.islamicEvents || !(await isDbAvailable())) return;
  try {
    const db = getDb();
    if (await hasSeedMarker(db, SEED_KEYS.islamicEvents)) {
      seeded.islamicEvents = true;
      return;
    }
    const eventRows: Array<{
      id: string;
      hijriMonth: number;
      hijriDay: number;
      name: string;
      nameAr: null;
      type: string;
      color: string;
      description: string;
      isActive: boolean;
    }> = [];
    for (const [key, eventDef] of Object.entries(ISLAMIC_EVENTS) as [string, Omit<IslamicEvent, 'color'>][]) {
      const [monthStr, dayStr] = key.split('-');
      const month = parseInt(monthStr, 10);
      const day = parseInt(dayStr, 10);
      if (isNaN(month) || isNaN(day)) continue;

      eventRows.push({
        id: `event-${key}`,
        hijriMonth: month,
        hijriDay: day,
        name: eventDef.name,
        nameAr: null,
        type: eventDef.type,
        color: getEventColor(eventDef.type),
        description: eventDef.description,
        isActive: true,
      });
    }
    await db.islamicEvent.createMany({ data: eventRows, skipDuplicates: true });
    // Remove the obsolete row created by the old Dhul Hijjah definitions
    // (Arafah was seeded on 8 Dhul Hijjah; it is 9). Only delete it while it
    // still matches the old seed so admin edits are never destroyed.
    await db.islamicEvent.deleteMany({
      where: { id: 'event-12-8', name: 'Day of Arafah' },
    });
    await markSeedComplete(db, SEED_KEYS.islamicEvents);
    seeded.islamicEvents = true;
  } catch (error) {
    console.error('[seed] islamic events failed (static fallback active):', String(error).slice(0, 200));
  }
}

export { registerEdition } from '@/lib/quran-editions';
