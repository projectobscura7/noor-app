/**
 * D3 — Storage abstraction for admin uploads (docs/BACKEND-AUDIT.md §10 Phase D).
 *
 * Two drivers, selected by env — callers never touch the filesystem or a cloud
 * SDK directly:
 *
 *   local (default)  → `public/<folder>/<file>`, returned as `/<folder>/<file>`.
 *                      Works offline and on self-hosted/long-lived servers.
 *   blob             → Vercel Blob REST API (S3-compatible object storage on
 *                      Vercel). Required for read-only serverless filesystems,
 *                      where `public/` uploads do not persist.
 *
 * Env:
 *   STORAGE_DRIVER=local | blob          (default: blob when a token exists)
 *   BLOB_READ_WRITE_TOKEN=vercel_blob_... (required for the blob driver)
 *
 * Security: the local driver asserts every resolved path stays inside
 * `public/` (Phase A2/A3 containment), so a malicious filename or stored URL can
 * never escape the web root. The blob driver only ever talks to the official
 * blob endpoint; the host is validated against `BLOB_HOST`.
 */

import { writeFile, mkdir, unlink } from 'fs/promises';
import { resolve, sep } from 'path';

export type StorageDriver = 'local' | 'blob';

const PUBLIC_ROOT = resolve(process.cwd(), 'public');
const BLOB_HOST = 'blob.vercel-storage.com';

const BLOB_TOKEN = (process.env.BLOB_READ_WRITE_TOKEN || '').trim();

/** Which driver is active for writes. */
export function storageDriver(): StorageDriver {
  const configured = (process.env.STORAGE_DRIVER || '').trim().toLowerCase();
  if (configured === 'local') return 'local';
  if (configured === 'blob') return 'blob';
  return BLOB_TOKEN ? 'blob' : 'local';
}

/** True when the configured driver is ready to accept writes. */
export function storageReady(): boolean {
  return storageDriver() === 'blob' ? Boolean(BLOB_TOKEN) : true;
}

/** Ensure a user-supplied path stays inside `public/`. Throws otherwise. */
function assertInsidePublic(relPath: string): string {
  // Normalize both separator styles before resolving (Windows + POSIX).
  const normalized = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  const full = resolve(PUBLIC_ROOT, normalized);
  if (full !== PUBLIC_ROOT && !full.startsWith(PUBLIC_ROOT + sep)) {
    throw new Error('Path traversal detected');
  }
  return full;
}

export interface PutResult {
  /** Public URL: relative for the local driver, absolute for blob. */
  url: string;
  driver: StorageDriver;
  size: number;
}

/**
 * Store an object. Throws on failure (callers map this to a 500/400 response).
 * `folder` must be a single path segment — callers validate against an allowlist.
 */
export async function putObject(opts: {
  folder: string;
  filename: string;
  body: Buffer;
  contentType?: string;
}): Promise<PutResult> {
  const { folder, filename, body, contentType } = opts;
  const driver = storageDriver();

  if (driver === 'blob') {
    if (!BLOB_TOKEN) throw new Error('Blob storage token missing');

    const pathname = `${folder}/${filename}`;
    const res = await fetch(`https://${BLOB_HOST}/${pathname}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${BLOB_TOKEN}`,
        'x-api-version': '7',
        'x-content-type': contentType || 'application/octet-stream',
        'x-add-random-suffix': '0',
        'Content-Type': contentType || 'application/octet-stream',
      },
      body: new Uint8Array(body),
    });

    if (!res.ok) {
      throw new Error(`Blob upload failed (${res.status})`);
    }

    const json = (await res.json()) as { url?: string };
    if (!json.url) throw new Error('Blob upload returned no URL');
    return { url: json.url, driver, size: body.length };
  }

  // ── local driver ──
  const dir = assertInsidePublic(folder);
  await mkdir(dir, { recursive: true });
  const filePath = assertInsidePublic(`${folder}/${filename}`);
  await writeFile(filePath, body);
  return { url: `/${folder}/${filename}`, driver, size: body.length };
}

/**
 * Delete a stored object by its public URL (absolute blob URL or local path).
 * Best-effort: returns false instead of throwing so admin deletes still succeed
 * when the object is already gone.
 */
export async function deleteObject(url: string): Promise<boolean> {
  if (!url) return false;

  if (/^https?:\/\//i.test(url)) {
    let host: string;
    try {
      host = new URL(url).hostname.toLowerCase();
    } catch {
      return false;
    }
    // Only ever talk to the official blob endpoint
    if (host !== BLOB_HOST && !host.endsWith(`.${BLOB_HOST}`)) return false;
    if (!BLOB_TOKEN) return false;

    try {
      const res = await fetch(`https://${BLOB_HOST}/delete`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${BLOB_TOKEN}`,
          'x-api-version': '7',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ urls: [url] }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  try {
    const filePath = assertInsidePublic(url);
    await unlink(filePath);
    return true;
  } catch {
    return false;
  }
}

/** Diagnostics for /api/health. */
export function storageInfo(): { driver: StorageDriver; ready: boolean } {
  return { driver: storageDriver(), ready: storageReady() };
}
