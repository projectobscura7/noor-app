import { NextRequest, NextResponse } from 'next/server';
import { db, isDbAvailable } from '@/lib/db';
import { STATIC_EBOOKS, getEbooksByCategory } from '@/lib/ebooks-static';
import { readFile } from 'fs/promises';
import { join } from 'path';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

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

// Shape of a Prisma Ebook record (as stored in DB and manifest.json)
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
  createdAt?: string | null;
  updatedAt?: string | null;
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

  // Always start with static ebooks (curated)
  let ebooks: NormalizedEbook[] = STATIC_EBOOKS as unknown as NormalizedEbook[];
  let source: 'db' | 'manifest' | 'static' | 'merged' = 'static';

  // Merge DB books (admin uploads) on top
  if (await isDbAvailable()) {
    try {
      const dbEbooks = await db.ebook.findMany({ orderBy: { createdAt: 'desc' } });
      if (dbEbooks.length > 0) {
        const staticIds = new Set(STATIC_EBOOKS.map(b => b.id));
        const newDbEbooks = dbEbooks.map(normalizeDbEbook).filter(e => !staticIds.has(e.id));
        ebooks = [...newDbEbooks, ...ebooks];
        source = 'merged';
      }
    } catch {}
  }

  // Source 2: manifest.json (only if DB didn't add anything)
  if (source === 'static') {
    try {
      const manifestPath = join(process.cwd(), 'public', 'books', 'manifest.json');
      const data = await readFile(manifestPath, 'utf-8');
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const manifestEbooks = parsed.map(normalizeDbEbook);
        const staticIds = new Set(STATIC_EBOOKS.map(b => b.id));
        const newManifestEbooks = manifestEbooks.filter(e => !staticIds.has(e.id));
        if (newManifestEbooks.length > 0) {
          ebooks = [...newManifestEbooks, ...ebooks];
          source = 'merged';
        }
      }
    } catch {}
  }

  // Apply filtering
  const filtered = filterEbooks(ebooks, search, category, featured);
  const categories = computeCategories(ebooks);

  return NextResponse.json({ ebooks: filtered, categories, source });
}

export async function POST(request: NextRequest) {
  // Download tracking — no auth required, but rate limited (A6, 30/min per IP)
  try {
    if (!checkRateLimit(`ebook-dl:${getClientIp(request)}`, { limit: 30 })) {
      return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
    }
    const body = await request.json();
    const { id } = body as { id?: string };

    if (!id) {
      return NextResponse.json({ error: 'Ebook ID is required' }, { status: 400 });
    }

    if (!(await isDbAvailable())) {
      // Silently succeed — can't track on serverless
      return NextResponse.json({ success: true });
    }

    await db.ebook.update({
      where: { id },
      data: { downloads: { increment: 1 } },
    });

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ success: true });
  }
}