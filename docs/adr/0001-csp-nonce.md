# ADR 0001 — CSP nonces vs. statically rendered pages

- **Status:** Accepted (deferred implementation)
- **Date:** 2026-12-02
- **Related:** SEC-12, PERF static-render slice (`58b6b0b`)

## Context

The production Content-Security-Policy allows `'unsafe-inline'` in `script-src`
because Next.js injects inline bootstrap/hydration scripts. Removing it in favour
of a per-request nonce (`'nonce-…' 'strict-dynamic'`) requires every HTML
document to embed that nonce at render time.

The landing page, legal pages and several marketing routes are statically
rendered (`○`/`●` in the build output) and cached at the CDN. Static HTML cannot
carry a per-request nonce: middleware would have to rewrite the HTML on every
request, or the routes would have to become dynamic. That reverses the
static-render performance slice and adds a server hop to the highest-traffic
pages.

## Decision

Keep `'unsafe-inline'` for `script-src` and compensate with the controls already
in place:

- React escapes all interpolated text; user-authored HTML is only rendered for
  admin-controlled CMS fields and passes through `sanitize-html` with an
  allowlist.
- Script origins are allowlisted (self, GA/GTM, Mixpanel, PostHog, Sentry), and
  `object-src`, `base-uri`, `frame-ancestors` and `form-action` are locked down.
- No third-party script may be added without updating `src/lib/csp.ts` and the
  allowlisted hosts in the analytics configuration.

Revisit this ADR when the marketing pages become dynamic for another reason
(personalisation, A/B tests) or when Next provides a nonce mechanism compatible
with static output.

## Consequences

- A hypothetical inline-script injection on a statically rendered page would not
  be blocked by CSP; it still has to bypass React escaping or the sanitizer.
- The policy remains one header shared by standalone, Vercel and self-hosted
  deployments, and the static pages keep their CDN cacheability.
