import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { db, isDbAvailable } from '@/lib/db';
import { STATIC_EBOOKS } from '@/lib/ebooks-static';
import { curatedEbooksSeeded, ensureCuratedEbooks } from '@/lib/seed-helpers';
import { cdnCacheHeaders } from '@/lib/cache-headers';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { createLogger } from '@/lib/logger';

const log = createLogger('ebooks');

// D6: DB merge + seeding is fast; 30s is ample
export const maxDuration = 30;

const downloadSchema = z.object({ id: z.string().trim().min(1).max(64) }).strict();

// Shape matching the static Ebook interface for consistent frontend consumption
interface NormalizedEbook {
  id: string;
  title: string;
  author: string;
  description: string;
  content: string;
  coverUrl: string;
  fileUrl: string;
  fileName: string;
  fileSize: number;
  category: string;
  pages: number;
  language: string;
  isFeatured: boolean;
  downloads: number;
}

// Shape of a Prisma Ebook record as stored in the DB
interface DbEbook {
  id: string;
  title: string;
  author?: string | null;
  description?: string | null;
  content?: string | null;
  category?: string | null;
  language?: string | null;
  pages?: number | null;
  fileName: string;
  fileUrl: string;
  fileSize: number;
  mimeType?: string | null;
  coverUrl?: string | null;
  featured?: boolean | null;
  downloads?: number | null;
  /** Prisma returns Date; older payloads used ISO strings */
  createdAt?: string | Date | null;
  updatedAt?: string | Date | null;
}

function normalizeDbEbook(e: DbEbook): NormalizedEbook {
  return {
    id: e.id,
    title: e.title,
    author: e.author || '',
    description: e.description || '',
    content: e.content || '',
    coverUrl: e.coverUrl || '',
    fileUrl: e.fileUrl,
    fileName: e.fileName,
    fileSize: e.fileSize,
    category: e.category || 'General',
    pages: e.pages || 0,
    language: e.language || 'English',
    isFeatured: e.featured ?? false,
    downloads: e.downloads ?? 0,
  };
}

function computeCategories(ebooks: NormalizedEbook[]) {
  const cats = new Map<string, number>();
  for (const book of ebooks) {
    cats.set(book.category, (cats.get(book.category) || 0) + 1);
  }
  return Array.from(cats.entries()).map(([name, count]) => ({ name, count }));
}

function filterEbooks(
  ebooks: NormalizedEbook[],
  search: string,
  category: string,
  featured: boolean
): NormalizedEbook[] {
  let filtered = ebooks;

  if (search) {
    const q = search.toLowerCase();
    filtered = filtered.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        e.author.toLowerCase().includes(q) ||
        e.description.toLowerCase().includes(q)
    );
  }

  if (category && category !== 'All') {
    filtered = filtered.filter((e) => e.category === category);
  }

  if (featured) {
    filtered = filtered.filter((e) => e.isFeatured);
  }

  return filtered;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const search = searchParams.get('search') || '';
  const category = searchParams.get('category') || '';
  const featured = searchParams.get('featured') === 'true';

  // Phase C1: seed the curated catalog into the DB once (idempotent, ≤1/process)
  // so the DB is the source of truth; the static file stays as offline fallback.
  await ensureCuratedEbooks();

  const staticEbooks = STATIC_EBOOKS as unknown as NormalizedEbook[];
  let ebooks: NormalizedEbook[] = staticEbooks;
  let source: 'db' | 'static' | 'merged' = 'static';

  // Source 1 (preferred): database — curated seeds + admin uploads
  if (await isDbAvailable()) {
    try {
      const dbEbooks = await db.ebook.findMany({ orderBy: { createdAt: 'desc' } });
      if (dbEbooks.length > 0) {
        const normalized = dbEbooks.map(normalizeDbEbook);
        const dbIds = new Set(normalized.map((e) => e.id));
        // Safety net only while the catalog has not been seeded: after a
        // successful seed the DB is authoritative, so an admin-deleted curated
        // book must not reappear from the static file.
        const missingStatic = curatedEbooksSeeded()
          ? []
          : staticEbooks.filter((e) => !dbIds.has(e.id));
        ebooks = [...normalized, ...missingStatic];
        source = missingStatic.length > 0 ? 'merged' : 'db';
      }
    } catch {}
  }

  // D3: the manifest.json mirror was removed — the DB is the source of truth for
  // admin uploads (curated catalog is seeded), and the static file covers the
  // no-database case. Nothing else reads or writes `public/books/manifest.json`.

  // Apply filtering
  const filtered = filterEbooks(ebooks, search, category, featured);
  const categories = computeCategories(ebooks);

  // D6: URL-keyed public read — cache at the CDN for 5 minutes
  return NextResponse.json(
    { ebooks: filtered, categories, source },
    { headers: cdnCacheHeaders(5 * 60) }
  );
}

export async function POST(request: NextRequest) {
  // Download tracking — no auth required, but rate limited (A6, 30/min per IP)
  if (!(await checkRateLimit(`ebook-dl:${getClientIp(request)}`, { limit: 30 }))) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  let parsed: z.infer<typeof downloadSchema>;
  try {
    parsed = downloadSchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }

  if (!(await isDbAvailable())) {
    // Nothing to track without a DB; the download itself is served elsewhere.
    return NextResponse.json({ success: true, tracked: false });
  }

  try {
    await db.ebook.update({
      where: { id: parsed.id },
      data: { downloads: { increment: 1 } },
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return NextResponse.json({ error: 'Ebook not found' }, { status: 404 });
    }
    log.error('download tracking failed', { error });
    return NextResponse.json({ error: 'Failed to track download' }, { status: 500 });
  }
}