/**
 * Phase C3 — admin CRUD for the edition catalog (translations + tafsirs).
 * Auth: `Bearer <signed admin token>` via lib/admin-auth.ts.
 *
 * Rows are registered into the in-process proxy allowlist immediately, so a new
 * edition is usable without a redeploy (survives restarts via the DB).
 */
import { NextRequest, NextResponse } from 'next/server';
import { apiError, apiRateLimited } from '@/lib/api-response';
import { db, isDbAvailable } from '@/lib/db';
import { requireAdmin } from '@/lib/api-helpers';
import { registerEdition, unregisterEdition } from '@/lib/quran-editions';
import { ensureEditions } from '@/lib/seed-helpers';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { createLogger } from '@/lib/logger';
import { NO_STORE } from '@/lib/cache-headers';

const log = createLogger('admin/editions');

// D6: DB CRUD is fast; 30s is ample
export const maxDuration = 30;

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{1,63}$/;
const KIND_RE = /^(translation|tafsir)$/;
const LANG_RE = /^[a-z]{2}(-[A-Za-z0-9]{2,8})?$/;
const MAX_NAME = 120;
const MAX_META_BYTES = 16 * 1024;

export async function GET(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  if (!(await isDbAvailable())) {
    return NextResponse.json({ editions: [], source: 'none' }, { headers: NO_STORE });
  }

  await ensureEditions();

  try {
    const { searchParams } = new URL(request.url);
    const kindParam = searchParams.get('kind');
    const kind = kindParam && KIND_RE.test(kindParam) ? kindParam : undefined;
    const rows = await db.edition.findMany({
      where: kind ? { kind } : undefined,
      orderBy: [{ kind: 'asc' }, { name: 'asc' }],
    });
    return NextResponse.json({ editions: rows, source: 'db', total: rows.length }, { headers: NO_STORE });
  } catch (error) {
    log.error('edition list failed', { error });
    return apiError('Failed to fetch editions', 500);
  }
}

export async function POST(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  // A4/A6 pattern: per-IP throttle on mutations
  if (!(await checkRateLimit(`admin-editions:${getClientIp(request)}`, { limit: 60 }))) {
    return apiRateLimited();
  }

  if (!(await isDbAvailable())) {
    return apiError('Editions require a persistent database', 503);
  }

  let body: { id?: unknown; kind?: unknown; name?: unknown; language?: unknown; meta?: unknown };
  try {
    body = await request.json();
  } catch {
    return apiError('Invalid JSON body', 400);
  }

  const id = typeof body.id === 'string' ? body.id.trim() : '';
  const kind = typeof body.kind === 'string' ? body.kind.trim() : '';
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const language = typeof body.language === 'string' ? body.language.trim() : '';

  if (!ID_RE.test(id)) {
    return apiError('Invalid id — 2-64 chars, letters/digits/._- only', 400);
  }
  if (!KIND_RE.test(kind)) {
    return apiError('kind must be \'translation\' or \'tafsir\'', 400);
  }
  if (!name || name.length > MAX_NAME) {
    return apiError(`name is required (max ${MAX_NAME} chars)`, 400);
  }
  if (!LANG_RE.test(language)) {
    return apiError('language must be a code like \'en\' or \'zh-Hans\'', 400);
  }

  const meta = body.meta && typeof body.meta === 'object' && !Array.isArray(body.meta)
    ? (body.meta as object)
    : { id, kind, name, language };

  if (JSON.stringify(meta).length > MAX_META_BYTES) {
    return apiError('meta payload too large', 413);
  }

  try {
    const existing = await db.edition.findUnique({ where: { id } });
    const data = { kind, name, language, meta: meta as object };
    const edition = await db.edition.upsert({
      where: { id },
      update: data,
      create: { id, ...data },
    });

    registerEdition({ id, kind, name, language });

    return NextResponse.json({ edition, updated: Boolean(existing) }, { status: existing ? 200 : 201 });
  } catch (error) {
    log.error('edition upsert failed', { error });
    return apiError('Failed to save edition', 500);
  }
}

export async function DELETE(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  if (!(await checkRateLimit(`admin-editions:${getClientIp(request)}`, { limit: 60 }))) {
    return apiRateLimited();
  }

  if (!(await isDbAvailable())) {
    return apiError('Editions require a persistent database', 503);
  }

  const { searchParams } = new URL(request.url);
  const id = (searchParams.get('id') || '').trim();
  if (!ID_RE.test(id)) {
    return apiError('Invalid id', 400);
  }

  try {
    await db.edition.delete({ where: { id } });
    unregisterEdition(id);
    return NextResponse.json({ success: true, id });
  } catch (error) {
    if ((error as { code?: string }).code === 'P2025') {
      return apiError('Edition not found', 404);
    }
    log.error('edition delete failed', { error });
    return apiError('Failed to delete edition', 500);
  }
}
