/** RFC 7233 single-range parser. Returns null for absent/multi-range requests. */
export function parseRange(
  range: string,
  total: number
): { start: number; end: number } | null {
  // Only the first single range is honored; multi-range (comma) is rejected.
  if (range.includes(',')) return null;
  const match = range.match(/^bytes=(\d*)-(\d*)$/);
  if (!match) return null;

  if (match[1] === '' && match[2] === '') return null;
  if (match[1] === '') {
    // Suffix range: last N bytes — previously served the FIRST N bytes (F025)
    const suffix = parseInt(match[2], 10);
    if (!Number.isFinite(suffix) || suffix <= 0) return null;
    if (suffix >= total) return { start: 0, end: total - 1 };
    return { start: total - suffix, end: total - 1 };
  }

  const start = parseInt(match[1], 10);
  const end = match[2] !== '' ? Math.min(parseInt(match[2], 10), total - 1) : total - 1;
  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    start > end ||
    start >= total
  ) {
    return null;
  }
  return { start, end };
}
