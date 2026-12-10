/**
 * Minimal RFC-4180-style CSV serialization.
 *
 * Values containing a comma, quote or line break are quoted and embedded
 * quotes are doubled. A UTF-8 BOM is prepended so spreadsheets open non-Latin
 * names correctly.
 */

export type CsvValue = string | number | boolean | null | undefined;

export function csvEscape(value: CsvValue): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  if (!/[",\r\n]/.test(text)) return text;
  return `"${text.replace(/"/g, '""')}"`;
}

export function toCsv(rows: CsvValue[][]): string {
  const body = rows.map((row) => row.map(csvEscape).join(',')).join('\r\n');
  return `﻿${body}\r\n`;
}
