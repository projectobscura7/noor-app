import { describe, expect, it } from 'vitest';
import { csvEscape, toCsv } from '@/lib/csv';

describe('csvEscape', () => {
  it('leaves plain values untouched', () => {
    expect(csvEscape('hello')).toBe('hello');
    expect(csvEscape(42)).toBe('42');
    expect(csvEscape(true)).toBe('true');
  });

  it('renders null and undefined as empty fields', () => {
    expect(csvEscape(null)).toBe('');
    expect(csvEscape(undefined)).toBe('');
  });

  it('quotes commas, quotes and line breaks', () => {
    expect(csvEscape('Doe, Jane')).toBe('"Doe, Jane"');
    expect(csvEscape('He said "hi"')).toBe('"He said ""hi"""');
    expect(csvEscape('line one\nline two')).toBe('"line one\nline two"');
    expect(csvEscape('crlf\r\n')).toBe('"crlf\r\n"');
  });
});

describe('toCsv', () => {
  it('adds a BOM, joins cells and terminates every row', () => {
    const csv = toCsv([
      ['id', 'name'],
      [1, 'Doe, Jane'],
      [2, null],
    ]);

    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv).toBe('﻿id,name\r\n1,"Doe, Jane"\r\n2,\r\n');
  });
});
