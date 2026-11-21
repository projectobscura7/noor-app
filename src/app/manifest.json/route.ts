import { NextRequest, NextResponse } from 'next/server';
import { buildManifest, localeFromAcceptLanguage } from '@/lib/manifest';

/** Locale-aware PWA manifest (Accept-Language selects en/ru/ar). */
export async function GET(request: NextRequest) {
  const locale = localeFromAcceptLanguage(request.headers.get('accept-language'));
  return NextResponse.json(buildManifest(locale), {
    headers: {
      'Cache-Control': 'public, max-age=3600',
      Vary: 'Accept-Language',
    },
  });
}
