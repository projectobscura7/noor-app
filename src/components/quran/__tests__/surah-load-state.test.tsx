// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('@/lib/i18n', () => ({
  useT: () => (key: string) => key,
}));

import {
  SurahLoadError,
  SurahRefreshNotice,
  SurahSkeleton,
} from '@/components/quran/surah-load-state';

afterEach(cleanup);

describe('Quran reader load states', () => {
  it('renders a neutral, ayah-shaped skeleton as a status region', () => {
    const { container } = render(<SurahSkeleton />);

    expect(screen.getByRole('status', { name: 'quran.loadingSurah' })).toBeTruthy();
    const blocks = container.querySelectorAll('[data-slot="skeleton"]');
    expect(blocks).toHaveLength(12);
    expect(blocks[0].className).toContain('bg-muted-foreground/15');
    expect(blocks[1].className).toContain('bg-muted-foreground/10');
  });

  it('renders a localized error alert and retries', () => {
    const onRetry = vi.fn();
    render(<SurahLoadError onRetry={onRetry} />);

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByText('quran.surahLoadFailed')).toBeTruthy();
    expect(screen.getByText('quran.surahLoadFailedDesc')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'common.retry' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('disables the retry control while retrying', () => {
    render(<SurahLoadError onRetry={() => undefined} isRetrying />);

    const retry = screen.getByRole('button', { name: 'common.retry' }) as HTMLButtonElement;
    expect(retry.disabled).toBe(true);
  });

  it('shows the non-blocking refresh notice above saved content', () => {
    const onRetry = vi.fn();
    render(<SurahRefreshNotice onRetry={onRetry} />);

    expect(screen.getByRole('status')).toBeTruthy();
    expect(screen.getByText('quran.refreshFailedNotice')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'common.retry' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
