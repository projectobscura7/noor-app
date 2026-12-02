import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { parseJsonBody, readJsonBody } from '@/lib/read-json';

function jsonRequest(body: string): Request {
  return new Request('http://localhost/api/test', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body,
  });
}

describe('readJsonBody', () => {
  it('returns parsed data for a valid body', async () => {
    const result = await readJsonBody<{ name: string }>(jsonRequest('{"name":"Noor"}'));
    expect(result).toEqual({ ok: true, data: { name: 'Noor' } });
  });

  it('returns a 400 response for malformed or empty JSON', async () => {
    const malformed = await readJsonBody(jsonRequest('{not json'));
    expect(malformed.ok).toBe(false);
    if (!malformed.ok) {
      expect(malformed.response.status).toBe(400);
      expect(await malformed.response.json()).toEqual({ error: 'Invalid JSON body' });
    }

    const empty = await readJsonBody(new Request('http://localhost/api/test', { method: 'POST' }));
    expect(empty.ok).toBe(false);
  });
});

describe('parseJsonBody', () => {
  const schema = z.object({ name: z.string().min(1) });

  it('returns validated data', async () => {
    const result = await parseJsonBody(jsonRequest('{"name":"Noor"}'), schema);
    expect(result).toEqual({ success: true, data: { name: 'Noor' } });
  });

  it('reports malformed JSON as a failed parse instead of throwing', async () => {
    const result = await parseJsonBody(jsonRequest('{'), schema);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe('Invalid JSON body');
    }
  });

  it('passes schema issues through', async () => {
    const result = await parseJsonBody(jsonRequest('{"name":""}'), schema);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.length).toBeGreaterThan(0);
    }
  });
});
