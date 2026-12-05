import { z } from 'zod';
import {
  DHIKR_COLLECTION_LIMITS,
  DHIKR_LIMITS,
  normalizeDhikrCollectionName,
} from '@/lib/dhikr-config';

export interface DhikrCollectionRowLike {
  id: string;
  name: string;
  description: string | null;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
  _count?: { items: number };
}

export interface AdminDhikrCollection {
  id: string;
  name: string;
  description: string | null;
  sortOrder: number;
  itemCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export const dhikrCollectionSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Name is required')
    .max(DHIKR_COLLECTION_LIMITS.name),
  description: z
    .string()
    .trim()
    .max(DHIKR_COLLECTION_LIMITS.description)
    .nullable()
    .optional(),
  sortOrder: z.coerce
    .number()
    .int()
    .min(0)
    .max(DHIKR_LIMITS.sortOrder)
    .optional(),
});

export type DhikrCollectionInput = z.infer<typeof dhikrCollectionSchema>;

export function toAdminDhikrCollection(
  row: DhikrCollectionRowLike
): AdminDhikrCollection {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    sortOrder: row.sortOrder,
    itemCount: row._count?.items ?? 0,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function collectionNameFields(name: string): {
  name: string;
  normalizedName: string;
} {
  const trimmed = name.trim().replace(/\s+/g, ' ');
  return {
    name: trimmed,
    normalizedName: normalizeDhikrCollectionName(trimmed),
  };
}
