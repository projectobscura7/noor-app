import { NextRequest, NextResponse } from 'next/server';
import { apiDatabaseUnavailable, apiError, apiRateLimited } from '@/lib/api-response';
import { requireAdmin } from '@/lib/api-helpers';
import { NO_STORE } from '@/lib/cache-headers';
import { db, isDbAvailable } from '@/lib/db';
import { toAdminDhikrItem } from '@/lib/dhikr-admin';
import { dhikrCollectionsExist } from '@/lib/dhikr-collection-server';
import {
  isDhikrLanguage,
  isDhikrType,
  type DhikrLanguage,
  type DhikrType,
} from '@/lib/dhikr-config';
import { parseDhikrForm } from '@/lib/dhikr-form';
import { deleteDhikrMedia, inspectDhikrMediaFile, storeDhikrMedia } from '@/lib/dhikr-media';
import { buildDhikrSearchText, normalizeDhikrSearch } from '@/lib/dhikr-search';
import { createLogger } from '@/lib/logger';
import { parsePagination } from '@/lib/pagination';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { storageReady } from '@/lib/storage';

const log = createLogger('admin/dhikr');

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  if (!(await isDbAvailable())) return apiDatabaseUnavailable();

  const params = new URL(request.url).searchParams;
  const typeRaw = params.get('type') ?? '';
  const languageRaw = params.get('language') ?? '';
  if (typeRaw && !isDhikrType(typeRaw)) return apiError('Invalid type', 400);
  if (languageRaw && !isDhikrLanguage(languageRaw)) return apiError('Invalid language', 400);

  const q = (params.get('q') ?? '').trim().slice(0, 100);
  const publishedRaw = params.get('published');
  const featuredRaw = params.get('featured');
  const collectionRaw = (params.get('collection') ?? '').trim();
  if (collectionRaw && !/^[A-Za-z0-9_-]{1,64}$/.test(collectionRaw)) {
    return apiError('Invalid collection', 400);
  }
  const { limit, offset } = parsePagination(params);

  const where = {
    ...(typeRaw ? { type: typeRaw as DhikrType } : {}),
    ...(languageRaw ? { language: languageRaw as DhikrLanguage } : {}),
    ...(publishedRaw === 'true'
      ? { published: true }
      : publishedRaw === 'false'
        ? { published: false }
        : {}),
    ...(featuredRaw === 'true'
      ? { featured: true }
      : featuredRaw === 'false'
        ? { featured: false }
        : {}),
    ...(collectionRaw
      ? { collections: { some: { id: collectionRaw } } }
      : {}),
    ...(q ? { searchText: { contains: normalizeDhikrSearch(q) } } : {}),
  };

  try {
    const [rows, total] = await Promise.all([
      db.dhikrContent.findMany({
        where,
        include: {
          collections: {
            select: { id: true, name: true },
            orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
          },
        },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
        take: limit,
        skip: offset,
      }),
      db.dhikrContent.count({ where }),
    ]);

    return NextResponse.json(
      { items: rows.map(toAdminDhikrItem), total },
      { headers: NO_STORE }
    );
  } catch (error) {
    log.error('list failed', { error });
    return apiError('Failed to load Dhikr content', 500);
  }
}

export async function POST(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  if (!(await isDbAvailable())) return apiDatabaseUnavailable();

  const ip = getClientIp(request);
  if (!(await checkRateLimit(`admin:dhikr:post:${ip}`, { limit: 20, windowMs: 60_000 }))) {
    return apiRateLimited();
  }

  try {
    const formData = await request.formData();
    const typeRaw = (formData.get('type') as string) || '';
    if (!isDhikrType(typeRaw)) return apiError('Invalid type', 400);

    const parsed = parseDhikrForm(formData, typeRaw, true);
    if (parsed.error || !parsed.values) return apiError(parsed.error ?? 'Invalid content', 400);
    if (!(await dhikrCollectionsExist(parsed.collectionIds))) {
      return apiError('Invalid collection', 400);
    }

    let stored: Awaited<ReturnType<typeof storeDhikrMedia>> | null = null;
    if (typeRaw !== 'text' && parsed.file) {
      if (!storageReady()) return apiError('Media storage is not configured', 503);
      try {
        inspectDhikrMediaFile(typeRaw, parsed.file);
      } catch (error) {
        return apiError(error instanceof Error ? error.message : 'Invalid media file', 400);
      }
      try {
        stored = await storeDhikrMedia(typeRaw, parsed.file);
      } catch (error) {
        log.error('storage failed', { error, type: typeRaw });
        return apiError('Upload failed', 500);
      }
    }

    const values = parsed.values;
    const searchText = buildDhikrSearchText(values);

    try {
      const created = await db.dhikrContent.create({
        data: {
          ...values,
          type: typeRaw,
          searchText,
          ...(stored
            ? {
                mediaKey: stored.mediaKey ?? null,
                mediaUrl: stored.mediaUrl ?? null,
                mimeType: stored.mimeType,
                mediaSize: stored.mediaSize,
              }
            : {}),
          ...(parsed.collectionIds?.length
            ? {
                collections: {
                  connect: parsed.collectionIds.map((id) => ({ id })),
                },
              }
            : {}),
        },
        include: {
          collections: {
            select: { id: true, name: true },
            orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
          },
        },
      });

      return NextResponse.json(toAdminDhikrItem(created), { status: 201 });
    } catch (error) {
      if (stored) await deleteDhikrMedia(stored);
      log.error('create failed', { error });
      return apiError('Failed to save Dhikr content', 500);
    }
  } catch (error) {
    log.error('request failed', { error });
    return apiError('Invalid request', 400);
  }
}
