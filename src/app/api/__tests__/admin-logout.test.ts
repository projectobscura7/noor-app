import { describe, expect, it } from 'vitest';
import { POST } from '@/app/api/admin/auth/logout/route';
import { ADMIN_SESSION_COOKIE } from '@/lib/admin-auth';

describe('admin logout contract', () => {
  it('clears the HttpOnly admin session cookie', async () => {
    const response = await POST();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true });
    const cookie = response.headers.get('set-cookie') ?? '';
    expect(cookie).toContain(`${ADMIN_SESSION_COOKIE}=`);
    expect(cookie.toLowerCase()).toContain('max-age=0');
    expect(cookie.toLowerCase()).toContain('httponly');
    expect(cookie.toLowerCase()).toContain('samesite=strict');
    expect(cookie).toContain('Path=/');
  });
});
