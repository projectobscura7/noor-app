import type { NextRequest } from 'next/server';
import { servePublicMedia } from '@/lib/serve-public-file';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const { path } = await params;
  return servePublicMedia(request, 'uploads', path);
}
