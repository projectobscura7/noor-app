import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET as bundleGet } from '@/app/api/quran/audio/bundle/[reciter]/[surah]/route';

const AUDIO = new Uint8Array([0x49, 0x44, 0x33, 0x04, 0x05]); // "ID3" + 2 bytes

function req(path: string): NextRequest {
  return new NextRequest(`http://localhost:3000${path}`);
}

function params(reciter: string, surah: string) {
  return { params: Promise.resolve({ reciter, surah }) };
}

/** Parse the NBR1 frame stream and require a clean terminator. */
function parseFrames(bytes: Uint8Array): { ayah: number; length: number }[] {
  expect(String.fromCharCode(...bytes.slice(0, 4))).toBe('NBR1');

  const frames: { ayah: number; length: number }[] = [];
  let offset = 4;
  let terminated = false;

  while (offset + 8 <= bytes.length) {
    const view = new DataView(bytes.buffer, bytes.byteOffset + offset, 8);
    const ayah = view.getUint32(0, true);
    const length = view.getUint32(4, true);
    offset += 8;

    if (ayah === 0 && length === 0) {
      terminated = true;
      break;
    }
    expect(offset + length).toBeLessThanOrEqual(bytes.length);
    frames.push({ ayah, length });
    offset += length;
  }

  expect(terminated).toBe(true);
  expect(offset).toBe(bytes.length);
  return frames;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('GET /api/quran/audio/bundle', () => {
  it('streams frames using the upstream Content-Length', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(AUDIO, {
          status: 200,
          headers: {
            'content-type': 'audio/mpeg',
            'content-length': String(AUDIO.byteLength),
          },
        })
      )
    );

    const res = await bundleGet(
      req('/api/quran/audio/bundle/ar.alafasy/1'),
      params('ar.alafasy', '1')
    );

    expect(res.status).toBe(200);
    const frames = parseFrames(new Uint8Array(await res.arrayBuffer()));

    // Al-Fatihah has 7 ayahs.
    expect(frames).toHaveLength(7);
    expect(frames.every((frame) => frame.length === AUDIO.byteLength)).toBe(true);
  });

  it('buffers and frames an upstream that omits Content-Length', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        const body = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(AUDIO);
            controller.close();
          },
        });
        return new Response(body, {
          status: 200,
          headers: { 'content-type': 'audio/mpeg' },
        });
      })
    );

    const res = await bundleGet(
      req('/api/quran/audio/bundle/ar.alafasy/1'),
      params('ar.alafasy', '1')
    );

    expect(res.status).toBe(200);
    const frames = parseFrames(new Uint8Array(await res.arrayBuffer()));
    expect(frames).toHaveLength(7);
    expect(frames.every((frame) => frame.length === AUDIO.byteLength)).toBe(true);
  });

  it('rejects an unknown reciter', async () => {
    const res = await bundleGet(
      req('/api/quran/audio/bundle/not-a-reciter/1'),
      params('not-a-reciter', '1')
    );
    expect(res.status).toBe(400);
  });
});
