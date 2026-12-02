/**
 * Bounded pagination for list endpoints.
 *
 * Admin lists were unbounded (`findMany()` with no `take`), so a growing
 * catalog could exhaust memory and the response payload. These helpers clamp
 * client input to a safe window while keeping a stable default.
 */
export interface Pagination {
  limit: number;
  offset: number;
}

export const DEFAULT_PAGE_LIMIT = 50;
export const MAX_PAGE_LIMIT = 200;

export function parsePagination(
  params: URLSearchParams,
  defaults: { defaultLimit?: number; maxLimit?: number } = {}
): Pagination {
  const defaultLimit = defaults.defaultLimit ?? DEFAULT_PAGE_LIMIT;
  const maxLimit = defaults.maxLimit ?? MAX_PAGE_LIMIT;

  const rawLimit = Number.parseInt(params.get('limit') ?? '', 10);
  const limit =
    Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, maxLimit) : defaultLimit;

  const rawOffset = Number.parseInt(params.get('offset') ?? '', 10);
  const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;

  return { limit, offset };
}
