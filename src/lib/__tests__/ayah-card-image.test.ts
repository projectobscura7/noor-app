import { describe, expect, it } from 'vitest';
import { containsRtl, wrapTextLines } from '@/lib/ayah-card-image';

/** Fixed-width measurer: every character is 10px wide. */
const measure = (line: string) => line.length * 10;

describe('containsRtl', () => {
  it('detects Arabic and Hebrew, not Latin', () => {
    expect(containsRtl('بِسْمِ اللَّهِ')).toBe(true);
    expect(containsRtl('שלום')).toBe(true);
    expect(containsRtl('In the name of Allah')).toBe(false);
  });
});

describe('wrapTextLines', () => {
  it('returns no lines for empty/whitespace text', () => {
    expect(wrapTextLines('', 100, measure)).toEqual([]);
    expect(wrapTextLines('   \n  ', 100, measure)).toEqual([]);
  });

  it('normalizes whitespace and wraps greedily at word boundaries', () => {
    expect(wrapTextLines('one   two\nthree four five six', 100, measure)).toEqual([
      'one two',
      'three four',
      'five six',
    ]);
  });

  it('keeps a single word longer than maxWidth on its own line', () => {
    expect(wrapTextLines('abcdefghijkl mnop', 50, measure)).toEqual(['abcdefghijkl', 'mnop']);
  });

  it('fits lines exactly at maxWidth', () => {
    expect(wrapTextLines('abcde fghij', 110, measure)).toEqual(['abcde fghij']);
    expect(wrapTextLines('abcde fghij k', 110, measure)).toEqual(['abcde fghij', 'k']);
  });

  it('truncates with an ellipsis after maxLines', () => {
    const lines = wrapTextLines('aaaaa bbbbb ccccc ddddd', 60, measure, 2);
    expect(lines).toEqual(['aaaaa', 'bbbbb…']);
  });

  it('trims the last line until the ellipsis fits', () => {
    // maxWidth 55 fits 5 chars; "bbbbb…" is 6 chars so a character is removed.
    const lines = wrapTextLines('aaaaa bbbbb ccccc ddddd', 55, measure, 2);
    expect(lines).toEqual(['aaaaa', 'bbbb…']);
    expect(lines.every((line) => measure(line) <= 55)).toBe(true);
  });

  it('does not add an ellipsis when every line fits', () => {
    expect(wrapTextLines('one two three', 100, measure, 5)).toEqual(['one two', 'three']);
  });
});
