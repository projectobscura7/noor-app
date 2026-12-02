/**
 * Shared cache keys.
 *
 * A public reader and the admin writer that invalidates it must use the same
 * constant. When they drift, admin edits stay stale for the full TTL (and the
 * CDN stale-while-revalidate window) even though the write succeeded.
 */
export const RECITERS_PUBLIC_CACHE_KEY = 'reciters:public:v2';
