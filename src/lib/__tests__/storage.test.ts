/**
 * Storage abstraction tests (local filesystem + Vercel Blob drivers).
 *
 * `fs/promises` is mocked so the local driver never touches the repository,
 * and `fetch` is mocked for the blob driver. The blob token is read at module
 * load, so each test re-imports the module with its env applied.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonResponse } from '@/app/api/__tests__/test-db-mock';

const fsMock = vi.hoisted(() => ({
  writeFile: vi.fn(async () => undefined),
  mkdir: vi.fn(async () => undefined),
  unlink: vi.fn(async () => undefined),
}));

vi.mock('fs/promises', () => fsMock);

const ORIGINAL_ENV = {
  STORAGE_DRIVER: process.env.STORAGE_DRIVER,
  BLOB_READ_WRITE_TOKEN: process.env.BLOB_READ_WRITE_TOKEN,
};

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.resetModules();
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  fsMock.writeFile.mockClear();
  fsMock.mkdir.mockClear();
  fsMock.unlink.mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  for (const [key, value] of Object.entries(ORIGINAL_ENV)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

async function load(env: { driver?: string; token?: string } = {}) {
  if (env.driver === undefined) delete process.env.STORAGE_DRIVER;
  else process.env.STORAGE_DRIVER = env.driver;
  if (env.token === undefined) delete process.env.BLOB_READ_WRITE_TOKEN;
  else process.env.BLOB_READ_WRITE_TOKEN = env.token;
  return import('@/lib/storage');
}

describe('driver selection', () => {
  it('defaults to local with no blob token', async () => {
    const storage = await load();
    expect(storage.storageDriver()).toBe('local');
    expect(storage.storageReady()).toBe(true);
    expect(storage.storageInfo()).toEqual({ driver: 'local', ready: true });
  });

  it('defaults to blob when a token exists', async () => {
    const storage = await load({ token: 'vercel_blob_test' });
    expect(storage.storageDriver()).toBe('blob');
    expect(storage.storageReady()).toBe(true);
  });

  it('honours STORAGE_DRIVER=local over token inference', async () => {
    const local = await load({ driver: 'local', token: 'vercel_blob_test' });
    expect(local.storageDriver()).toBe('local');
  });

  it('reports blob as not ready when STORAGE_DRIVER=blob has no token', async () => {
    const blob = await load({ driver: 'blob', token: '' });
    expect(blob.storageDriver()).toBe('blob');
    expect(blob.storageReady()).toBe(false);
  });
});

describe('putObject — local driver', () => {
  it('writes under public/ and returns the public path', async () => {
    const storage = await load({ driver: 'local' });
    const result = await storage.putObject({
      folder: 'media',
      filename: 'book.pdf',
      body: Buffer.from('abc'),
      contentType: 'application/pdf',
    });

    expect(result).toEqual({ url: '/media/book.pdf', driver: 'local', size: 3 });
    expect(fsMock.mkdir).toHaveBeenCalledWith(expect.stringMatching(/public[\\/]media$/), {
      recursive: true,
    });
    expect(fsMock.writeFile).toHaveBeenCalledWith(
      expect.stringMatching(/public[\\/]media[\\/]book\.pdf$/),
      Buffer.from('abc')
    );
  });

  it('rejects path traversal in the folder and filename', async () => {
    const storage = await load({ driver: 'local' });

    await expect(
      storage.putObject({ folder: '..', filename: 'evil', body: Buffer.from('x') })
    ).rejects.toThrow('Path traversal detected');

    await expect(
      storage.putObject({ folder: 'media', filename: '../../evil.sh', body: Buffer.from('x') })
    ).rejects.toThrow('Path traversal detected');

    expect(fsMock.writeFile).not.toHaveBeenCalled();
  });
});

describe('putObject — blob driver', () => {
  it('uploads to the blob endpoint with bearer auth', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ url: 'https://blob.vercel-storage.com/media/book.pdf' })
    );
    const storage = await load({ driver: 'blob', token: 'vercel_blob_test' });

    const result = await storage.putObject({
      folder: 'media',
      filename: 'book.pdf',
      body: Buffer.from('abc'),
      contentType: 'application/pdf',
    });

    expect(result).toEqual({
      url: 'https://blob.vercel-storage.com/media/book.pdf',
      driver: 'blob',
      size: 3,
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://blob.vercel-storage.com/media/book.pdf');
    expect(init.method).toBe('PUT');
    expect(init.headers.Authorization).toBe('Bearer vercel_blob_test');
    expect(init.headers['x-content-type']).toBe('application/pdf');
    expect(init.headers['x-add-random-suffix']).toBe('0');
    expect(init.body).toBeInstanceOf(Uint8Array);
  });

  it('defaults the content type to octet-stream', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ url: 'https://blob.vercel-storage.com/x' }));
    const storage = await load({ driver: 'blob', token: 'tok' });
    await storage.putObject({ folder: 'media', filename: 'x', body: Buffer.from('x') });
    expect(fetchMock.mock.calls[0][1].headers['Content-Type']).toBe('application/octet-stream');
  });

  it('throws on a failed upload or a response without a URL', async () => {
    const storage = await load({ driver: 'blob', token: 'tok' });

    fetchMock.mockResolvedValueOnce(jsonResponse({}, { status: 500 }));
    await expect(
      storage.putObject({ folder: 'media', filename: 'x', body: Buffer.from('x') })
    ).rejects.toThrow('Blob upload failed (500)');

    fetchMock.mockResolvedValueOnce(jsonResponse({}));
    await expect(
      storage.putObject({ folder: 'media', filename: 'x', body: Buffer.from('x') })
    ).rejects.toThrow('Blob upload returned no URL');
  });

  it('throws when the blob driver has no token', async () => {
    const storage = await load({ driver: 'blob' });
    await expect(
      storage.putObject({ folder: 'media', filename: 'x', body: Buffer.from('x') })
    ).rejects.toThrow('Blob storage token missing');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('deleteObject', () => {
  it('returns false for an empty URL', async () => {
    const storage = await load();
    expect(await storage.deleteObject('')).toBe(false);
  });

  it('only talks to the official blob host for absolute URLs', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({}));
    const storage = await load({ token: 'tok' });

    expect(await storage.deleteObject('https://evil.example.com/media/a.pdf')).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();

    expect(await storage.deleteObject('http://[')).toBe(false);

    expect(
      await storage.deleteObject('https://store.blob.vercel-storage.com/media/a.pdf')
    ).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith('https://blob.vercel-storage.com/delete', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer tok',
        'x-api-version': '7',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ urls: ['https://store.blob.vercel-storage.com/media/a.pdf'] }),
    });
  });

  it('returns false for a blob URL without a token or when the request throws', async () => {
    const noToken = await load({ token: undefined, driver: 'blob' });
    expect(await noToken.deleteObject('https://blob.vercel-storage.com/a.pdf')).toBe(false);

    fetchMock.mockRejectedValueOnce(new Error('network'));
    const withToken = await load({ token: 'tok' });
    expect(await withToken.deleteObject('https://blob.vercel-storage.com/a.pdf')).toBe(false);
  });

  it('unlinks local paths inside public/', async () => {
    const storage = await load({ driver: 'local' });
    expect(await storage.deleteObject('/media/book.pdf')).toBe(true);
    expect(fsMock.unlink).toHaveBeenCalledWith(expect.stringMatching(/public[\\/]media[\\/]book\.pdf$/));

    expect(await storage.deleteObject('/../outside.txt')).toBe(false);
    fsMock.unlink.mockRejectedValueOnce(new Error('ENOENT'));
    expect(await storage.deleteObject('/media/gone.pdf')).toBe(false);
  });
});
