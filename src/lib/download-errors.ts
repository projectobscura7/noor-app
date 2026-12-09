/** A download finished with missing pieces; callers must not report success. */
export class DownloadIncompleteError extends Error {
  readonly scope: 'translation' | 'audio';
  readonly completed: number;
  readonly failed: number;
  readonly total: number;

  constructor(
    scope: 'translation' | 'audio',
    completed: number,
    failed: number,
    total: number
  ) {
    super(`Download incomplete (${completed}/${total})`);
    this.name = 'DownloadIncompleteError';
    this.scope = scope;
    this.completed = completed;
    this.failed = failed;
    this.total = total;
  }
}

/** Full-surah reciters can stream but cannot be cached as per-ayah files. */
export class AudioNotDownloadableError extends Error {
  constructor(message = 'This reciter is streaming-only') {
    super(message);
    this.name = 'AudioNotDownloadableError';
  }
}
