import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { routing } from '@/i18n/routing';
import { LOCALES } from '@/lib/i18n/types';

function localeFiles(directory: string, suffix: string): string[] {
  return readdirSync(join(process.cwd(), directory))
    .filter((file) => file.endsWith(suffix))
    .map((file) => file.slice(0, -suffix.length))
    .sort();
}

describe('locale manifests', () => {
  it('website message catalogs exactly match the routed locales', () => {
    expect(localeFiles('src/messages', '.json')).toEqual(
      [...routing.locales].sort()
    );
  });

  it('app-shell dictionaries exactly match the declared app locales', () => {
    expect(localeFiles('src/lib/i18n/locales', '.ts')).toEqual(
      LOCALES.map((locale) => locale.code).sort()
    );
  });
});
