/**
 * Proxy (formerly middleware) tests — Phase D4 request correlation ids.
 *
 * The proxy must never overwrite a client/proxy-supplied id and must add one
 * when absent, forwarding it to the handler and echoing it on the response.
 */
import { describe, it, expect, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { proxy, config } from '@/lib/request-proxy';

function makeRequest(headers: Record<string, string> = {}): NextRequest {
  return new NextRequest('http://localhost:3000/api/health', { headers });
}

describe('api request-id proxy', () => {
  it('only runs for /api routes', () => {
    expect(config.matcher).toBe('/api/:path*');
  });

  it('generates a request id when the client did not send one', async () => {
    const res = await proxy(makeRequest());
    const requestId = res.headers.get('x-request-id');
    expect(requestId).toBeTruthy();
    expect(requestId).toMatch(/^[a-z0-9]{6,}/);
  });

  it('preserves a client/proxy-supplied request id', async () => {
    const res = await proxy(makeRequest({ 'x-request-id': 'trace-123' }));
    expect(res.headers.get('x-request-id')).toBe('trace-123');
  });

  it('logs at debug level without throwing', async () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    await proxy(makeRequest({ 'x-forwarded-for': '203.0.113.9' }));
    // LOG_LEVEL=error in tests → debug is suppressed; nothing should be logged
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});