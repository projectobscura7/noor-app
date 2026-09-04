import { NextRequest, NextResponse } from 'next/server';

import { QURAN_API_BASE } from '@/lib/api-config';
const API_BASE = QURAN_API_BASE;

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get('q') || '';
  const lang = searchParams.get('lang') || 'en';
  const size = searchParams.get('size') || '20';

  if (!query.trim()) {
    return NextResponse.json({ code: 200, status: 'OK', data: [] });
  }

  try {
    const edition = lang === 'ar' ? 'quran-uthmani' : 'en.sahih';
    const url = `${API_BASE}/search/${encodeURIComponent(query)}/${edition}`;
    const response = await fetch(url, {
      next: { revalidate: 300 },
      headers: { 'Accept': 'application/json' },
    });

    if (!response.ok) {
      return NextResponse.json({ code: 200, status: 'OK', data: [] });
    }

    const data = await response.json();
    // Limit results
    if (data.data?.matches) {
      data.data.matches = data.data.matches.slice(0, parseInt(size));
    }
    return NextResponse.json(data);
  } catch (error) {
    console.error('Search API error:', error);
    return NextResponse.json({ code: 200, status: 'OK', data: [] });
  }
}