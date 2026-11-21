import { describe, expect, it } from 'vitest';
import { buildContentSecurityPolicy } from '@/lib/csp';

describe('content security policy', () => {
  it('drops unsafe-eval and adds the hardened directives in production', () => {
    const csp = buildContentSecurityPolicy();
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).toContain("'wasm-unsafe-eval'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("frame-ancestors 'self'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain('upgrade-insecure-requests');
  });

  it('allows the dev server websocket/eval only in development', () => {
    const csp = buildContentSecurityPolicy({ dev: true });
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).toContain('ws:');
    expect(csp).not.toContain('upgrade-insecure-requests');
  });

  it('includes self-hosted PostHog when configured', () => {
    const csp = buildContentSecurityPolicy({
      postHogHost: 'https://analytics.example.org',
    });
    expect(csp).toContain('https://analytics.example.org');
  });
});
