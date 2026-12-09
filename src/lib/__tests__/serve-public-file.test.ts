import { randomUUID } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  buildMediaFileResponse,
  contentTypeFor,
  resolveMediaFile,
} from '@/lib/serve-public-file';

let root: string;

beforeEach(async () => {
  // The OS temp directory is restricted in some sandboxes; node_modules/.cache
  // is writable, gitignored and cleaned up below.
  root = join(process.cwd(), 'node_modules', '.cache', `noor-media-${randomUUID()}`);
  await mkdir(root, { recursive: true });
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

function mediaRequest(path = '/file.png', headers: Record<string, string> = {}): Request {
  return new Request(`http://localhost${path}`, { headers });
}

describe('resolveMediaFile', () => {
  it('rejects empty, hidden, traversal and backslash paths', () => {
    expect(resolveMediaFile(root, [])).toBeNull();
    expect(resolveMediaFile(root, ['..', 'secret.txt'])).toBeNull();
    expect(resolveMediaFile(root, ['nested', '..', 'secret.txt'])).toBeNull();
    expect(resolveMediaFile(root, ['.env'])).toBeNull();
    expect(resolveMediaFile(root, ['a\\b.png'])).toBeNull();
    expect(resolveMediaFile(root, ['/etc/passwd'])).toBeNull();
  });

  it('resolves nested paths inside the root', () => {
    expect(resolveMediaFile(root, ['covers', 'book.png'])).toBe(
      join(root, 'covers', 'book.png')
    );
  });
});

describe('contentTypeFor', () => {
  it('maps common media extensions and falls back to octet-stream', () => {
    expect(contentTypeFor('/x/a.PNG')).toBe('image/png');
    expect(contentTypeFor('/x/a.pdf')).toBe('application/pdf');
    expect(contentTypeFor('/x/a.mp3')).toBe('audio/mpeg');
    expect(contentTypeFor('/x/a.unknown')).toBe('application/octet-stream');
  });
});

describe('buildMediaFileResponse', () => {
  it('streams a file with an immutable cache header', async () => {
    await writeFile(join(root, 'pic.png'), new Uint8Array([1, 2, 3, 4, 5]));

    const res = await buildMediaFileResponse(root, mediaRequest(), ['pic.png']);

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/png');
    expect(res.headers.get('cache-control')).toContain('immutable');
    expect(res.headers.get('content-length')).toBe('5');
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3, 4, 5]));
  });

  it('returns 404 for missing files, directories and hidden paths', async () => {
    await mkdir(join(root, 'folder'));
    await writeFile(join(root, '.hidden'), 'x');

    expect((await buildMediaFileResponse(root, mediaRequest(), ['missing.png'])).status).toBe(404);
    expect((await buildMediaFileResponse(root, mediaRequest(), ['folder'])).status).toBe(404);
    expect((await buildMediaFileResponse(root, mediaRequest(), ['.hidden'])).status).toBe(404);
  });

  it('serves single ranges with 206 and rejects unsatisfiable ranges', async () => {
    await writeFile(join(root, 'clip.mp3'), new Uint8Array([10, 11, 12, 13, 14]));

    const partial = await buildMediaFileResponse(
      root,
      mediaRequest('/clip.mp3', { range: 'bytes=1-2' }),
      ['clip.mp3']
    );
    expect(partial.status).toBe(206);
    expect(partial.headers.get('content-range')).toBe('bytes 1-2/5');
    expect(new Uint8Array(await partial.arrayBuffer())).toEqual(new Uint8Array([11, 12]));

    const invalid = await buildMediaFileResponse(
      root,
      mediaRequest('/clip.mp3', { range: 'bytes=9-' }),
      ['clip.mp3']
    );
    expect(invalid.status).toBe(416);
    expect(invalid.headers.get('content-range')).toBe('bytes */5');
  });
});
