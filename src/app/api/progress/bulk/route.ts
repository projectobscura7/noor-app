import { parseJsonBody } from '@/lib/read-json';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db, isDbAvailable } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { getSessionUserId } from '@/lib/auth';
import { resolveDataOwner } from '@/lib/anon-id';
import { createLogger } from '@/lib/logger';
import { NO_STORE } from '@/lib/cache-headers';

const log = createLogger('progress-bulk');

// Bulk catch-up can insert hundreds of rows in one statement; 30s is ample.
export const maxDuration = 30;

/** One request can upload at most this many verses (the client sends 500). */
const MAX_VERSES = 500;

const verseSchema = z.object({
  surahNumber: z.coerce.number().int().min(1).max(114),
  ayahNumber: z.coerce.number().int().min(1),
});

const bulkSchema = z
  .object({
    verses: z.array(verseSchema).min(1).max(MAX_VERSES),
  })
  .strict();

/**
 * POST /api/progress/bulk — idempotent read-history catch-up.
 *
 * Body: `{ verses: [{ surahNumber, ayahNumber }, ...] }` (max 500).
 * `skipDuplicates` makes a retried chunk harmless. This endpoint deliberately
 * does not move LastRead; the single-verse progress route owns the resume
 * position so a bulk catch-up cannot rewind it.
 */
export async function POST(request: NextRequest) {
  // Bulk writes are heavier than single progress posts; keep the per-IP rate
  // limit lower than the single-verse route.
  if (!(await checkRateLimit(`progress-bulk:${getClientIp(request)}`, { limit: 30 }))) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }
  if (!(await isDbAvailable())) {
    return NextResponse.json({ error: 'Database not available' }, { status: 503 });
  }
  const userId = await getSessionUserId();

  try {
    const parsed = await parseJsonBody(request, bulkSchema);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request', details: parsed.error.issues.map((i) => i.message) },
        { status: 400 }
      );
    }

    const owner = await resolveDataOwner(userId);

    // A request may repeat a verse; keep one row per (surah, ayah) so the
    // INSERT cannot conflict with itself.
    const seen = new Set<string>();
    const data: Array<{
      userId: string | null;
      anonymousId: string | null;
      surahNumber: number;
      ayahNumber: number;
    }> = [];
    for (const verse of parsed.data.verses) {
      const key = `${verse.surahNumber}:${verse.ayahNumber}`;
      if (seen.has(key)) continue;
      seen.add(key);
      data.push({
        userId: owner.userId,
        anonymousId: owner.anonymousId,
        surahNumber: verse.surahNumber,
        ayahNumber: verse.ayahNumber,
      });
    }

    if (data.length > 0) {
      await db.readingProgress.createMany({ data, skipDuplicates: true });
    }

    return NextResponse.json(
      { success: true, received: data.length },
      { headers: NO_STORE }
    );
  } catch (error) {
    log.error('bulk write failed', { error });
    return NextResponse.json({ error: 'Failed to save read history' }, { status: 500 });
  }
}
