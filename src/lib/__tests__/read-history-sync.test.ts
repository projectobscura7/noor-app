import { describe, expect, it } from 'vitest';
import {
  chunkReadVerses,
  missingReadVerses,
  parseProgressKey,
  progressKey,
} from '@/lib/read-history-sync';

describe('parseProgressKey', () => {
  it('parses a canonical surah:ayah key', () => {
    expect(parseProgressKey('2:255')).toEqual({ surahNumber: 2, ayahNumber: 255 });
  });

  it('tolerates surrounding whitespace', () => {
    expect(parseProgressKey(' 114:6 ')).toEqual({ surahNumber: 114, ayahNumber: 6 });
  });

  it.each(['0:1', '115:1', '1:0', '1:-1', 'abc', '1:2:3', '', ':'])(
    'rejects the malformed or out-of-range key %s',
    (key) => {
      expect(parseProgressKey(key)).toBeNull();
    }
  );
});

describe('progressKey', () => {
  it('formats a verse reference', () => {
    expect(progressKey({ surahNumber: 18, ayahNumber: 10 })).toBe('18:10');
  });
});

describe('missingReadVerses', () => {
  it('returns local verses the server does not have, in local order', () => {
    const missing = missingReadVerses(
      ['1:1', '1:2', '2:255'],
      [{ surahNumber: 1, ayahNumber: 2 }]
    );

    expect(missing).toEqual([
      { surahNumber: 1, ayahNumber: 1 },
      { surahNumber: 2, ayahNumber: 255 },
    ]);
  });

  it('deduplicates keys and canonicalises whitespace', () => {
    const missing = missingReadVerses(
      ['3:1', '3:1', ' 3:1 ', '3:2'],
      []
    );

    expect(missing).toEqual([
      { surahNumber: 3, ayahNumber: 1 },
      { surahNumber: 3, ayahNumber: 2 },
    ]);
  });

  it('drops malformed keys instead of sending them', () => {
    const missing = missingReadVerses(['nope', '0:1', '5:5'], []);

    expect(missing).toEqual([{ surahNumber: 5, ayahNumber: 5 }]);
  });

  it('returns an empty list when the server already has everything', () => {
    expect(
      missingReadVerses(['1:1'], [{ surahNumber: 1, ayahNumber: 1 }])
    ).toEqual([]);
  });
});

describe('chunkReadVerses', () => {
  const verses = Array.from({ length: 5 }, (_, index) => ({
    surahNumber: 1,
    ayahNumber: index + 1,
  }));

  it('splits into the requested chunk size', () => {
    expect(chunkReadVerses(verses, 2)).toHaveLength(3);
    expect(chunkReadVerses(verses, 2)[2]).toHaveLength(1);
  });

  it('defaults to 500 verses per chunk', () => {
    const many = Array.from({ length: 501 }, (_, index) => ({
      surahNumber: 1,
      ayahNumber: index + 1,
    }));

    const chunks = chunkReadVerses(many);
    expect(chunks).toHaveLength(2);
    expect(chunks[0]).toHaveLength(500);
    expect(chunks[1]).toHaveLength(1);
  });

  it('returns no chunks for an empty list or an invalid size', () => {
    expect(chunkReadVerses([])).toEqual([]);
    expect(chunkReadVerses(verses, 0)).toEqual([]);
    expect(chunkReadVerses(verses, Number.NaN)).toEqual([]);
  });
});
