/**
 * Lazy DB seeders (Phase C1/C3/C4, docs/BACKEND-AUDIT.md §10).
 *
 * Static data files remain in the repo as the seed source AND the offline
 * fallback. Each seeder is idempotent (upserts), guarded by an in-process
 * flag so it runs at most once per server instance, and fails silently —
 * the app keeps working from static data if the DB is unavailable.
 */
import { getDb, isDbAvailable } from '@/lib/db';
import { STATIC_EBOOKS } from '@/lib/ebooks-static';
import { TRANSLATION_EDITIONS } from '@/data/translation-editions';
import { TAFSIR_EDITIONS } from '@/data/tafsir-editions';
import { VERSE_POOLS, type DailyVerse } from '@/lib/verse-of-the-day';
import { registerEdition } from '@/lib/quran-editions';

const seeded = {
  ebooks: false,
  editions: false,
  verses: false,
};

/** C1: curated ebooks → Ebook rows (source='curated', id-preserving). */
export async function ensureCuratedEbooks(): Promise<void> {
  if (seeded.ebooks || !(await isDbAvailable())) return;
  try {
    const db = getDb();
    for (const book of STATIC_EBOOKS) {
      await db.ebook.upsert({
        where: { id: book.id },
        update: {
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
        },
        create: {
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
        },
      });
    }
    seeded.ebooks = true;
  } catch (error) {
    console.error('[seed] curated ebooks failed (static fallback active):', String(error).slice(0, 200));
  }
}

/** C3: translation + tafsir catalogs → Edition rows; registers ids in the proxy allowlist. */
export async function ensureEditions(): Promise<void> {
  if (seeded.editions || !(await isDbAvailable())) return;
  const db = getDb();

  // 1. Seed the static catalogs (idempotent upserts) — DB becomes editable copy
  try {
    for (const edition of TRANSLATION_EDITIONS) {
      await db.edition.upsert({
        where: { id: edition.id },
        update: { kind: 'translation', name: edition.name, language: edition.language, meta: edition as unknown as object },
        create: { id: edition.id, kind: 'translation', name: edition.name, language: edition.language, meta: edition as unknown as object },
      });
    }
    for (const edition of TAFSIR_EDITIONS) {
      await db.edition.upsert({
        where: { id: edition.id },
        update: { kind: 'tafsir', name: edition.name, language: edition.language, meta: edition as unknown as object },
        create: { id: edition.id, kind: 'tafsir', name: edition.name, language: edition.language, meta: edition as unknown as object },
      });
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
    const rows: Array<{ verse: DailyVerse; key: string }> = [];
    for (const [holidayKey, verses] of Object.entries(VERSE_POOLS.holiday)) {
      for (const verse of verses) rows.push({ verse, key: holidayKey });
    }
    for (const verse of VERSE_POOLS.friday) rows.push({ verse, key: 'friday' });
    for (const verse of VERSE_POOLS.daily) rows.push({ verse, key: 'daily' });

    // Deterministic pseudo-id per (key, surah, ayah) so re-seeding never duplicates
    for (const { verse, key } of rows) {
      const id = `votd-${key}-${verse.surah}-${verse.ayah}`;
      await db.verseOfTheDay.upsert({
        where: { id },
        update: { text: verse.text, arabic: verse.arabic, name: verse.name, occasion: verse.occasion ?? null, occasionEmoji: verse.occasionEmoji ?? null },
        create: {
          id,
          key,
          surah: verse.surah,
          ayah: verse.ayah,
          text: verse.text,
          arabic: verse.arabic,
          name: verse.name,
          occasion: verse.occasion ?? null,
          occasionEmoji: verse.occasionEmoji ?? null,
        },
      });
    }
    seeded.verses = true;
  } catch (error) {
    console.error('[seed] verse pool failed (static fallback active):', String(error).slice(0, 200));
  }
}

export { registerEdition } from '@/lib/quran-editions';
