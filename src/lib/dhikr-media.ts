import { mkdir, unlink, writeFile } from 'fs/promises';
import { randomUUID } from 'crypto';
import { basename, join, resolve, sep } from 'path';
import {
  DHIKR_MAX_FILE_BYTES,
  DHIKR_MEDIA_FORMATS,
  type DhikrMediaType,
} from '@/lib/dhikr-config';
import { deleteObject, putObject, storageDriver } from '@/lib/storage';

export interface StoredDhikrMedia {
  mediaKey?: string;
  mediaUrl?: string;
  mimeType: string;
  mediaSize: number;
}

export function dhikrMediaRoot(): string {
  const configured = process.env.DHIKR_MEDIA_DIR?.trim();
  return resolve(configured || join(process.cwd(), '.data', 'dhikr-media'));
}

function resolveInsideRoot(mediaKey: string): string {
  const root = dhikrMediaRoot();
  const normalized = mediaKey.replace(/\\/g, '/').replace(/^\/+/, '');
  const full = resolve(root, normalized);
  if (full !== root && !full.startsWith(root + sep)) {
    throw new Error('Path traversal detected');
  }
  return full;
}

/** Validate an upload and return its extension-derived MIME type. */
export function inspectDhikrMediaFile(
  type: DhikrMediaType,
  file: File
): { extension: string; mimeType: string } {
  if (file.size <= 0 || file.size > DHIKR_MAX_FILE_BYTES) {
    throw new Error(`File must be between 1 byte and ${DHIKR_MAX_FILE_BYTES / 1024 / 1024} MB`);
  }

  const extension = file.name.substring(file.name.lastIndexOf('.')).toLowerCase();
  const format = DHIKR_MEDIA_FORMATS[type];
  const mimeType = format.mimeByExtension[extension];

  // Never trust file.type: it is stored and served back as Content-Type.
  if (!mimeType || !format.extensions.includes(extension)) {
    throw new Error(
      `Invalid ${type} file. Allowed: ${format.extensions.join(', ')}`
    );
  }

  return { extension, mimeType };
}

function safeFilename(name: string): string {
  return basename(name).replace(/[^a-zA-Z0-9._-]/g, '_');
}

/** Store a Dhikr upload in durable local storage, or Blob when configured. */
export async function storeDhikrMedia(
  type: DhikrMediaType,
  file: File
): Promise<StoredDhikrMedia> {
  const { mimeType } = inspectDhikrMediaFile(type, file);
  const buffer = Buffer.from(await file.arrayBuffer());
  const filename = `${type}-${randomUUID()}-${safeFilename(file.name)}`;

  if (storageDriver() === 'blob') {
    const stored = await putObject({
      folder: 'dhikr',
      filename,
      body: buffer,
      contentType: mimeType,
    });
    return { mediaUrl: stored.url, mimeType, mediaSize: buffer.length };
  }

  const mediaKey = `${type}/${filename}`;
  const filePath = resolveInsideRoot(mediaKey);
  await mkdir(resolve(dhikrMediaRoot(), type), { recursive: true });
  await writeFile(filePath, buffer);

  return { mediaKey, mimeType, mediaSize: buffer.length };
}

/**
 * Remove an admin-uploaded object. Bundled seed files (`mediaUrl` under
 * `/audio/dhikr/`) are never touched.
 */
export async function deleteDhikrMedia(item: {
  mediaKey?: string | null;
  mediaUrl?: string | null;
}): Promise<boolean> {
  if (item.mediaKey) {
    try {
      await unlink(resolveInsideRoot(item.mediaKey));
      return true;
    } catch {
      return false;
    }
  }

  if (item.mediaUrl && /^https?:\/\//i.test(item.mediaUrl)) {
    return deleteObject(item.mediaUrl);
  }

  return false;
}

export function resolveDhikrMediaPath(mediaKey: string): string {
  return resolveInsideRoot(mediaKey);
}

/** Public URL for an item; local uploads route through the range-safe endpoint. */
export function dhikrMediaUrl(item: {
  id: string;
  mediaKey?: string | null;
  mediaUrl?: string | null;
  updatedAt?: Date | string | null;
}): string | null {
  if (item.mediaKey) {
    // Version the URL so replacing an admin upload invalidates both browser
    // and service-worker (offline download) caches for the old file.
    const version = item.updatedAt ? new Date(item.updatedAt).getTime() : 0;
    return `/api/dhikr/media/${item.id}${version ? `?v=${version}` : ''}`;
  }
  return item.mediaUrl ?? null;
}
