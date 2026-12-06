// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  isDownloadable: vi.fn((url: string) => url.startsWith('/api/dhikr/media/')),
  isDownloaded: vi.fn(async () => false),
  download: vi.fn(async () => 123),
  remove: vi.fn(async () => undefined),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/lib/dhikr-offline', () => ({
  isDownloadableDhikrMedia: mocks.isDownloadable,
  isDhikrMediaDownloaded: mocks.isDownloaded,
  downloadDhikrMedia: mocks.download,
  removeDhikrMediaDownload: mocks.remove,
}));

vi.mock('sonner', () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError },
}));

vi.mock('@/lib/i18n', () => ({
  useT: () => (key: string) => key,
}));

import { DhikrDownloadButton } from '@/components/noor/dhikr-download-button';

const URL = '/api/dhikr/media/content-1';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.isDownloaded.mockResolvedValue(false);
  mocks.download.mockResolvedValue(123);
  mocks.remove.mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
});

describe('DhikrDownloadButton', () => {
  it('downloads and removes media from the cache', async () => {
    render(<DhikrDownloadButton url={URL} title="Morning dhikr" />);
    const button = await screen.findByRole('button', {
      name: 'dhikr.download: Morning dhikr',
    });
    await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));

    fireEvent.click(button);
    await waitFor(() => expect(mocks.download).toHaveBeenCalledWith(URL));
    await screen.findByRole('button', {
      name: 'dhikr.removeDownload: Morning dhikr',
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('dhikr.downloaded');

    fireEvent.click(
      screen.getByRole('button', { name: 'dhikr.removeDownload: Morning dhikr' })
    );
    await waitFor(() => expect(mocks.remove).toHaveBeenCalledWith(URL));
    await screen.findByRole('button', {
      name: 'dhikr.download: Morning dhikr',
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('dhikr.downloadRemoved');
  });

  it('reports download failures and returns to the idle state', async () => {
    mocks.download.mockRejectedValueOnce(new Error('quota'));
    render(<DhikrDownloadButton url={URL} title="Morning dhikr" />);
    const button = await screen.findByRole('button', {
      name: 'dhikr.download: Morning dhikr',
    });
    await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));

    fireEvent.click(button);
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('dhikr.downloadError'));
    await screen.findByRole('button', {
      name: 'dhikr.download: Morning dhikr',
    });
  });

  it('renders nothing for bundled seed media', () => {
    const { container } = render(
      <DhikrDownloadButton url="/audio/dhikr/subhanallah.mp3" title="Seed" />
    );
    expect(container.firstChild).toBeNull();
  });
});
