import { NextResponse } from 'next/server';

export const maxDuration = 10;

export async function GET() {
  return NextResponse.json({
    name: 'Noor API',
    version: '1.0.0',
    description: 'Noor Islamic Companion API v1',
    basePath: '/api/v1',
    documentation: '/api/v1/docs',
    openapi: '/api/v1/openapi.json',
    endpoints: {
      health: '/api/v1/health',
      auth: {
        register: 'POST /api/v1/auth/register',
        login: 'POST /api/v1/auth/login',
        logout: 'POST /api/v1/auth/logout',
        me: 'GET /api/v1/auth/me',
        forgotPassword: 'POST /api/v1/auth/forgot-password',
        resetPassword: 'POST /api/v1/auth/reset-password',
        verifyEmail: 'POST /api/v1/auth/verify-email',
      },
      quran: {
        surahs: 'GET /api/v1/quran/surahs',
        surah: 'GET /api/v1/quran/surahs/{id}',
        search: 'GET /api/v1/quran/search',
        tafsir: 'GET /api/v1/quran/tafsir/{id}',
        tajweed: 'GET /api/v1/quran/tajweed/{id}',
        wordByWord: 'GET /api/v1/quran/wordbyword/{id}',
        audio: 'GET /api/v1/quran/audio/{reciter}/{ayah}',
        editions: 'GET /api/v1/quran/editions',
      },
      prayer: {
        times: 'GET /api/v1/prayer/times',
        methods: 'GET /api/v1/prayer/methods',
        log: {
          get: 'GET /api/v1/prayer/log',
          create: 'POST /api/v1/prayer/log',
        },
      },
      dhikr: {
        types: 'GET /api/v1/dhikr',
        sessions: {
          get: 'GET /api/v1/dhikr/sessions',
          create: 'POST /api/v1/dhikr/sessions',
        },
      },
      bookmarks: {
        list: 'GET /api/v1/bookmarks',
        create: 'POST /api/v1/bookmarks',
        delete: 'DELETE /api/v1/bookmarks',
      },
      collections: {
        list: 'GET /api/v1/collections',
        create: 'POST /api/v1/collections',
        delete: 'DELETE /api/v1/collections',
      },
      progress: {
        get: 'GET /api/v1/progress',
        create: 'POST /api/v1/progress',
      },
      ebooks: {
        list: 'GET /api/v1/ebooks',
        stream: 'GET /api/v1/ebooks/{id}/stream',
        download: 'GET /api/v1/ebooks/{id}/download',
      },
      editions: {
        list: 'GET /api/v1/editions',
      },
      verseOfTheDay: 'GET /api/v1/verse-of-the-day',
      islamicEvents: 'GET /api/v1/islamic-events',
      reciters: 'GET /api/v1/reciters',
      prayerMethods: 'GET /api/v1/prayer-methods',
      tajweedRules: 'GET /api/v1/tajweed-rules',
    },
    authentication: {
      type: 'Bearer Token (JWT)',
      header: 'Authorization: Bearer <token>',
      obtain: 'POST /api/v1/auth/login',
    },
    rateLimits: {
      default: '60 requests/minute',
      auth: '5 requests/minute',
      write: '30 requests/minute',
    },
  });
}