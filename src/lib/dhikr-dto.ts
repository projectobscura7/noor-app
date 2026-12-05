import { dhikrMediaUrl } from '@/lib/dhikr-media';
import type { DhikrLanguage, DhikrType } from '@/lib/dhikr-config';
import type {
  DhikrCollectionRef,
  DhikrLibraryItem,
} from '@/lib/dhikr-content';

/**
 * Shape shared by Prisma rows and the route-level mocks. Only the fields the
 * public/admin DTOs expose are required; storage-only columns stay here.
 */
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
  featured: boolean;
  featuredOrder: number | null;
  published: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
  collections?: DhikrCollectionRef[];
}

export interface AdminDhikrItem extends DhikrLibraryItem {
  seedKey: string | null;
  mimeType: string | null;
  mediaSize: number | null;
  published: boolean;
  sortOrder: number;
  featuredOrder: number | null;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Canonical public-row mapper. The library route and admin API both use this
 * so a new DTO field cannot be added to one path and silently missed in the
 * other.
 */
export function mapDhikrContentRow(row: DhikrContentRowLike): DhikrLibraryItem {
  return {
    id: row.id,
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
    featured: row.featured,
    collections: row.collections ?? [],
  };
}

export function toAdminDhikrItem(row: DhikrContentRowLike): AdminDhikrItem {
  return {
    ...mapDhikrContentRow(row),
    seedKey: row.seedKey,
    mimeType: row.mimeType,
    mediaSize: row.mediaSize,
    published: row.published,
    sortOrder: row.sortOrder,
    featuredOrder: row.featuredOrder,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
