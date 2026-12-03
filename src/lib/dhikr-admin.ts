import type { DhikrLanguage, DhikrType } from '@/lib/dhikr-config';
import { dhikrMediaUrl } from '@/lib/dhikr-media';

export interface DhikrContentRowLike {
  id: string;
  seedKey: string | null;
  type: DhikrType;
  title: string;
  description: string | null;
  language: string;
  arabic: string | null;
  transliteration: string | null;
  translation: string | null;
  source: string | null;
  body: string | null;
  mediaUrl: string | null;
  mediaKey: string | null;
  mimeType: string | null;
  mediaSize: number | null;
  published: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface AdminDhikrItem {
  id: string;
  seedKey: string | null;
  type: DhikrType;
  title: string;
  description: string | null;
  language: DhikrLanguage;
  arabic: string | null;
  transliteration: string | null;
  translation: string | null;
  source: string | null;
  body: string | null;
  mediaUrl: string | null;
  mimeType: string | null;
  mediaSize: number | null;
  published: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

export function toAdminDhikrItem(row: DhikrContentRowLike): AdminDhikrItem {
  return {
    id: row.id,
    seedKey: row.seedKey,
    type: row.type,
    title: row.title,
    description: row.description,
    language: row.language as DhikrLanguage,
    arabic: row.arabic,
    transliteration: row.transliteration,
    translation: row.translation,
    source: row.source,
    body: row.body,
    mediaUrl: dhikrMediaUrl(row),
    mimeType: row.mimeType,
    mediaSize: row.mediaSize,
    published: row.published,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
