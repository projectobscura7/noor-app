/**
 * Simple cache utilities (placeholder for future implementation)
 */

export async function cleanupCache(): Promise<void> {
  // No-op for now
  return;
}

export async function getCached(key: string): Promise<unknown> {
  return null;
}

export async function setCache(key: string, value: unknown, ttlMs?: number): Promise<void> {
  // No-op for now
  return;
}

export async function deleteCache(key: string): Promise<void> {
  // No-op for now
  return;
}