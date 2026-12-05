import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const LOCALES = ['en', 'ru', 'ar'] as const;

function leafKeys(value: unknown, prefix = '', out: string[] = []): string[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    out.push(prefix);
    return out;
  }
  for (const [key, child] of Object.entries(value)) {
    leafKeys(child, prefix ? `${prefix}.${key}` : key, out);
  }
  return out;
}

function messages(locale: (typeof LOCALES)[number]) {
  return JSON.parse(
    readFileSync(join(process.cwd(), 'src', 'messages', `${locale}.json`), 'utf8')
  ) as unknown;
}

describe('website locale messages', () => {
  it('keeps the same leaf keys across en, ru and ar', () => {
    const base = new Set(leafKeys(messages('en')));
    for (const locale of LOCALES) {
      const keys = new Set(leafKeys(messages(locale)));
      const missing = [...base].filter((key) => !keys.has(key)).sort();
      const extra = [...keys].filter((key) => !base.has(key)).sort();
      expect({ locale, missing, extra }).toEqual({
        locale,
        missing: [],
        extra: [],
      });
    }
  });
});
