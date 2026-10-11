import { NextResponse } from 'next/server';

export const maxDuration = 10;

export async function GET() {
  const openapiSpec = {
    openapi: '3.1.0',
    info: {
      title: 'Noor API',
      version: '1.0.0',
      description: 'Noor Islamic Companion API v1 - Prayer times, Quran, Dhikr, Qibla, and Islamic ebooks',
      contact: {
        name: 'Noor Team',
        url: 'https://noor.app',
      },
      license: {
        name: 'MIT',
        url: 'https://opensource.org/licenses/MIT',
      },
    },
    servers: [
      {
        url: '/api/v1',
        description: 'Current version',
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
      schemas: {
        Error: {
          type: 'object',
          properties: {
            error: { type: 'string' },
          },
        },
        User: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            name: { type: 'string', nullable: true },
            email: { type: 'string', format: 'email' },
            image: { type: 'string', nullable: true },
            emailVerified: { type: 'string', format: 'date-time', nullable: true },
            provider: { type: 'string', nullable: true },
            createdAt: { type: 'string', format: 'date-time', nullable: true },
          },
        },
        Surah: {
          type: 'object',
          properties: {
            number: { type: 'integer' },
            name: { type: 'string' },
            englishName: { type: 'string' },
            englishNameTranslation: { type: 'string' },
            numberOfAyahs: { type: 'integer' },
            revelationType: { type: 'string', enum: ['Meccan', 'Medinan'] },
          },
        },
        Ayah: {
          type: 'object',
          properties: {
            number: { type: 'integer' },
            numberInSurah: { type: 'integer' },
            juz: { type: 'integer' },
            manzil: { type: 'integer' },
            page: { type: 'integer' },
            ruku: { type: 'integer' },
            hizbQuarter: { type: 'integer' },
            sajda: { type: ['boolean', 'object'] },
            text: { type: 'string' },
          },
        },
        Edition: {
          type: 'object',
          properties: {
            identifier: { type: 'string' },
            language: { type: 'string' },
            name: { type: 'string' },
            englishName: { type: 'string' },
            format: { type: 'string' },
            type: { type: 'string' },
            direction: { type: 'string' },
          },
        },
        PrayerTimes: {
          type: 'object',
          properties: {
            Fajr: { type: 'string' },
            Sunrise: { type: 'string' },
            Dhuhr: { type: 'string' },
            Asr: { type: 'string' },
            Maghrib: { type: 'string' },
            Isha: { type: 'string' },
            Imsak: { type: 'string' },
            Midnight: { type: 'string' },
            Firstthird: { type: 'string' },
            Lastthird: { type: 'string' },
          },
        },
        PrayerMethod: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            name: { type: 'string' },
            displayName: { type: 'string' },
            params: { type: 'object' },
          },
        },
        Reciter: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            name: { type: 'string' },
            nameArabic: { type: 'string' },
            style: { type: 'string' },
            quality: { type: 'array', items: { type: 'integer' } },
            folder: { type: 'string', nullable: true },
            surahUrl: { type: 'string', nullable: true },
          },
        },
        Bookmark: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            surahNumber: { type: 'integer' },
            ayahNumber: { type: 'integer' },
            collectionId: { type: 'string', nullable: true },
            note: { type: 'string', nullable: true },
            createdAt: { type: 'string', format: 'date-time' },
          },
        },
        Ebook: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            title: { type: 'string' },
            author: { type: 'string', nullable: true },
            description: { type: 'string', nullable: true },
            category: { type: 'string' },
            language: { type: 'string' },
            pages: { type: 'integer', nullable: true },
            fileName: { type: 'string' },
            fileUrl: { type: 'string' },
            fileSize: { type: 'integer' },
            mimeType: { type: 'string' },
            coverUrl: { type: 'string', nullable: true },
            featured: { type: 'boolean' },
            downloads: { type: 'integer' },
            source: { type: 'string' },
          },
        },
        VerseOfTheDay: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            key: { type: 'string' },
            surah: { type: 'integer' },
            ayah: { type: 'integer' },
            text: { type: 'string' },
            arabic: { type: 'string' },
            name: { type: 'string' },
            occasion: { type: 'string', nullable: true },
            occasionEmoji: { type: 'string', nullable: true },
          },
        },
        IslamicEvent: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            hijriMonth: { type: 'integer' },
            hijriDay: { type: 'integer' },
            name: { type: 'string' },
            nameAr: { type: 'string', nullable: true },
            type: { type: 'string', enum: ['eid', 'holy', 'notable', 'fasting'] },
            color: { type: 'string', format: 'color' },
            description: { type: 'string' },
          },
        },
        TajweedRule: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            label: { type: 'string' },
            labelAr: { type: 'string' },
            color: { type: 'string', format: 'color' },
            description: { type: 'string' },
          },
        },
        PaginatedResponse: {
          type: 'object',
          properties: {
            data: { type: 'array', items: {} },
            pagination: {
              type: 'object',
              properties: {
                page: { type: 'integer' },
                limit: { type: 'integer' },
                total: { type: 'integer' },
                totalPages: { type: 'integer' },
              },
            },
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
    paths: {
      '/health': {
        get: {
          summary: 'Health check',
          description: 'Check API health and dependency status',
          responses: {
            '200': { description: 'Healthy' },
            '503': { description: 'Unhealthy' },
          },
        },
      },
      '/auth/register': {
        post: {
          summary: 'Register new user',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['email', 'password'],
                  properties: {
                    email: { type: 'string', format: 'email' },
                    password: { type: 'string', minLength: 8, maxLength: 128 },
                    name: { type: 'string', maxLength: 100 },
                  },
                },
              },
            },
          },
          responses: {
            '201': { description: 'User created' },
            '400': { description: 'Validation error' },
            '409': { description: 'Email already exists' },
          },
        },
      },
      '/auth/login': {
        post: {
          summary: 'Login with email/password',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['email', 'password'],
                  properties: {
                    email: { type: 'string', format: 'email' },
                    password: { type: 'string' },
                    rememberMe: { type: 'boolean' },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Login successful' },
            '401': { description: 'Invalid credentials' },
            '429': { description: 'Rate limited' },
          },
        },
      },
      '/quran/surahs': {
        get: {
          summary: 'List all surahs',
          parameters: [
            { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
            { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
          ],
          responses: {
            '200': {
              description: 'List of surahs',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/PaginatedResponse' },
                },
              },
            },
          },
        },
      },
      '/quran/surahs/{id}': {
        get: {
          summary: 'Get surah with translations',
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'integer' } },
            { name: 'translations', in: 'query', schema: { type: 'string' } },
          ],
          responses: {
            '200': { description: 'Surah data' },
            '404': { description: 'Surah not found' },
          },
        },
      },
      '/quran/search': {
        get: {
          summary: 'Search Quran',
          parameters: [
            { name: 'q', in: 'query', required: true, schema: { type: 'string' } },
            { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
            { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
          ],
          responses: {
            '200': { description: 'Search results' },
          },
        },
      },
      '/prayer/times': {
        get: {
          summary: 'Get prayer times for a location',
          parameters: [
            { name: 'latitude', in: 'query', required: true, schema: { type: 'number' } },
            { name: 'longitude', in: 'query', required: true, schema: { type: 'number' } },
            { name: 'method', in: 'query', schema: { type: 'string' } },
            { name: 'date', in: 'query', schema: { type: 'string', format: 'date' } },
          ],
          responses: {
            '200': { description: 'Prayer times' },
          },
        },
      },
      '/ebooks': {
        get: {
          summary: 'List ebooks',
          parameters: [
            { name: 'category', in: 'query', schema: { type: 'string' } },
            { name: 'language', in: 'query', schema: { type: 'string' } },
            { name: 'featured', in: 'query', schema: { type: 'boolean' } },
            { name: 'search', in: 'query', schema: { type: 'string' } },
            { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
            { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
          ],
          responses: {
            '200': {
              description: 'List of ebooks',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/PaginatedResponse' },
                },
              },
            },
          },
        },
      },
    },
  };

  return NextResponse.json(openapiSpec, {
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}