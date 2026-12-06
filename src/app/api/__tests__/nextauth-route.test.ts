import { describe, expect, it, vi } from 'vitest';

const { handler } = vi.hoisted(() => ({
  handler: vi.fn(() => new Response('ok')),
}));

vi.mock('next-auth', () => ({
  default: vi.fn(() => handler),
}));

vi.mock('@/lib/auth', () => ({
  authOptions: {},
}));

import { GET, POST } from '@/app/api/auth/[...nextauth]/route';

describe('NextAuth route contract', () => {
  it('exports the same handler for GET and POST', async () => {
    expect(GET).toBe(POST);
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('ok');
  });
});
