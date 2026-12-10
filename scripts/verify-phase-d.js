/**
 * Phase D verification — live route sweep (docs/BACKEND-AUDIT.md §10, §11).
 *
 * Exercises every public route plus the admin auth gate against a running
 * server and asserts status codes, streaming/cache headers and the D4 request
 * id. Usage:
 *
 *   node scripts/verify-phase-d.js            (default http://localhost:3000)
 *   node scripts/verify-phase-d.js <baseUrl>
 */
const fs = require('fs');
const path = require('path');

const BASE = process.argv[2] || process.env.BASE_URL || 'http://localhost:3000';

/**
 * Per-request timeout. Without it a hung upstream (seen with the prayer-times
 * API) stalls the whole sweep — and the deploy script runs this after a
 * release goes live.
 */
const TIMEOUT_MS = Number(process.env.SMOKE_TIMEOUT_MS) || 15_000;

// Load ADMIN_PASSWORD from .env for the authed admin checks.
let adminPassword = process.env.ADMIN_PASSWORD || '';
try {
  const envPath = path.join(__dirname, '..', '.env');
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)$/);
      if (m && m[1] === 'ADMIN_PASSWORD' && !adminPassword) {
        adminPassword = m[2].trim().replace(/^["']|["']$/g, '');
      }
    }
  }
} catch {}

const checks = [
  { name: 'GET /api/health', url: '/api/health', expect: 200, assert: (b) => b.database && typeof b.ok === 'boolean' },
  { name: 'GET /robots.txt', url: '/robots.txt', expect: 200, text: 'sitemap.xml' },
  { name: 'GET /sitemap.xml', url: '/sitemap.xml', expect: 200, text: '/en/zakat' },
  { name: 'GET /api/auth/session (next-auth catch-all)', url: '/api/auth/session', expect: 200 },
  { name: 'GET /api/setup-script → 404 (disabled)', url: '/api/setup-script', expect: 404 },
  { name: 'GET /api/quran/surah?path=surah', url: '/api/quran/surah?path=surah', expect: 200, cache: 's-maxage' },
  { name: 'GET /api/quran/surah (missing path) → 400', url: '/api/quran/surah', expect: 400 },
  { name: 'GET /api/quran/surah?path=traversal → 400', url: '/api/quran/surah?path=../../etc/passwd', expect: 400 },
  { name: 'GET /api/quran/surah/1', url: '/api/quran/surah/1', expect: 200, cache: 's-maxage' },
  { name: 'GET /api/quran/search?q=mercy', url: '/api/quran/search?q=mercy', expect: 200 },
  { name: 'GET /api/quran/tafsir/1?ayah=1', url: '/api/quran/tafsir/1?ayah=1', expect: [200, 404] },
  { name: 'GET /api/quran/tajweed/1', url: '/api/quran/tajweed/1', expect: [200, 404] },
  { name: 'GET /api/quran/wordbyword/1', url: '/api/quran/wordbyword/1', expect: 200 },
  { name: 'GET /api/quran/wordbyword/999 → 400', url: '/api/quran/wordbyword/999', expect: 400 },
  { name: 'GET /api/quran/audio/ar.alafasy/1', url: '/api/quran/audio/ar.alafasy/1', expect: 200, binary: true, cache: 'immutable' },
  { name: 'GET /api/quran/audio/ar.alafasy/7000 → 400', url: '/api/quran/audio/ar.alafasy/7000', expect: 400 },
  { name: 'GET /api/quran/audio/everyayah/Alafasy_128kbps/001001', url: '/api/quran/audio/everyayah/Alafasy_128kbps/001001', expect: 200, binary: true },
  { name: 'GET /api/quran/audio/everyayah/bad/abc → 400', url: '/api/quran/audio/everyayah/bad/abc', expect: 400 },
  { name: 'GET /api/prayer-times', url: '/api/prayer-times?latitude=41.7&longitude=44.8', expect: 200, cache: 's-maxage' },
  { name: 'GET /api/ebooks', url: '/api/ebooks', expect: 200, assert: (b) => Array.isArray(b.ebooks) && typeof b.total === 'number' },
  { name: 'GET /api/ebooks?sort=bogus → 400', url: '/api/ebooks?sort=bogus', expect: 400 },
  { name: 'GET /api/editions', url: '/api/editions', expect: 200, assert: (b) => typeof b.total === 'number' && b.total > 0 },
  { name: 'GET /api/verse-of-the-day', url: '/api/verse-of-the-day', expect: 200, assert: (b) => Boolean(b.verse && b.key) },
  { name: 'GET /api/dhikr', url: '/api/dhikr', expect: 200, assert: (b) => Array.isArray(b.types) && b.types.length === 6 },
  { name: 'GET /api/bookmarks', url: '/api/bookmarks', expect: 200 },
  { name: 'GET /api/collections', url: '/api/collections', expect: 200 },
  { name: 'GET /api/progress', url: '/api/progress', expect: 200 },
  { name: 'GET /api/prayer-log', url: '/api/prayer-log', expect: 200 },
  { name: 'GET /api/ebooks/unknown/stream → 404', url: '/api/ebooks/unknown-id/stream', expect: 404 },
  { name: 'GET /api/ebooks/unknown/download → 404', url: '/api/ebooks/unknown-id/download', expect: 404 },
  { name: 'GET /api/download-zip', url: '/api/download-zip', expect: 200, binary: true },
  { name: 'GET /api/features', url: '/api/features', expect: 200, assert: (b) => typeof b.flags?.reading_plans === 'boolean' },
  { name: 'GET /api/push/subscribe', url: '/api/push/subscribe', expect: 200, assert: (b) => typeof b.configured === 'boolean' },
  { name: 'GET /api/reading-plan (no token) → 401', url: '/api/reading-plan', expect: 401 },
  { name: 'GET /api/admin/stats (no token) → 401', url: '/api/admin/stats', expect: 401 },
  { name: 'GET /api/admin/ebooks (no token) → 401', url: '/api/admin/ebooks', expect: 401 },
  { name: 'GET /api/admin/editions (no token) → 401', url: '/api/admin/editions', expect: 401 },
  { name: 'GET /api/admin/settings (no token) → 401', url: '/api/admin/settings', expect: 401 },
  { name: 'GET /api/admin/media (no token) → 401', url: '/api/admin/media', expect: 401 },
  { name: 'GET /api/admin/export (no token) → 401', url: '/api/admin/export', expect: 401 },
  { name: 'GET /api/admin/features (no token) → 401', url: '/api/admin/features', expect: 401 },
  {
    name: 'POST /api/admin/auth (wrong password) → 401',
    url: '/api/admin/auth',
    method: 'POST',
    body: { password: 'definitely-not-the-password' },
    expect: [401, 429],
  },
  { name: 'POST /api/quran/surah?path=traversal → 400', url: '/api/quran/surah?path=http://evil.com', expect: 400 },
];

async function run() {
  const results = [];
  let failures = 0;

  for (const check of checks) {
    const expected = Array.isArray(check.expect) ? check.expect : [check.expect];
    const started = Date.now();
    try {
      const res = await fetch(`${BASE}${check.url}`, {
        method: check.method || 'GET',
        headers: check.body ? { 'content-type': 'application/json' } : undefined,
        body: check.body ? JSON.stringify(check.body) : undefined,
        redirect: 'manual',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const ms = Date.now() - started;
      const problems = [];

      if (!expected.includes(res.status)) problems.push(`status ${res.status} (expected ${expected.join('/')})`);

      // D4: middleware must stamp every API response with a request id.
      // Static metadata routes (robots.txt, sitemap.xml) are not API responses.
      if (check.url.startsWith('/api/') && !res.headers.get('x-request-id')) {
        problems.push('missing x-request-id');
      }

      if (check.cache) {
        const cc = res.headers.get('cache-control') || '';
        if (!cc.includes(check.cache)) problems.push(`cache-control "${cc}" lacks "${check.cache}"`);
      }

      if (!check.binary) {
        const text = await res.text();
        if (check.text) {
          // Plain-text routes (robots.txt, sitemap.xml): assert a substring
          // instead of attempting a JSON parse.
          if (!text.includes(check.text)) problems.push(`response lacks "${check.text}"`);
        } else {
          let json = null;
          try {
            json = JSON.parse(text);
          } catch {
            problems.push('response is not JSON');
          }
          if (json && check.assert) {
            try {
              if (!check.assert(json)) problems.push('shape assertion failed');
            } catch (e) {
              problems.push(`shape assertion threw: ${e.message}`);
            }
          }
        }
      }

      if (problems.length) failures++;
      results.push({ name: check.name, ms, ok: problems.length === 0, problems });
    } catch (error) {
      failures++;
      results.push({ name: check.name, ms: Date.now() - started, ok: false, problems: [error.message] });
    }
  }

  // ── Authed admin round-trip (only when a password is configured) ──
  const started = Date.now();
  if (adminPassword) {
    try {
      const login = await fetch(`${BASE}/api/admin/auth`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password: adminPassword }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      // Admin auth moved to an HttpOnly cookie (no token in the JSON body).
      const setCookies = typeof login.headers.getSetCookie === 'function'
        ? login.headers.getSetCookie()
        : [login.headers.get('set-cookie')].filter(Boolean);
      const sessionCookie = setCookies
        .map((cookie) => cookie.split(';')[0])
        .find((cookie) => cookie.startsWith('noor_admin_session='));
      if (!login.ok || !sessionCookie) {
        throw new Error(`login returned ${login.status} (cookie ${sessionCookie ? 'present' : 'missing'})`);
      }

      const stats = await fetch(`${BASE}/api/admin/stats`, {
        headers: { cookie: sessionCookie },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (stats.status !== 200) throw new Error(`authed stats returned ${stats.status}`);
      results.push({ name: 'admin login → cookie → authed stats', ms: Date.now() - started, ok: true, problems: [] });
    } catch (error) {
      failures++;
      results.push({ name: 'admin login → cookie → authed stats', ms: Date.now() - started, ok: false, problems: [error.message] });
    }
  } else {
    results.push({ name: 'admin login → token → authed stats', ms: 0, ok: true, problems: ['skipped (ADMIN_PASSWORD not set)'] });
  }

  console.log('');
  for (const r of results) {
    const icon = r.ok ? '✅' : '❌';
    const detail = r.problems.length ? ` — ${r.problems.join('; ')}` : '';
    console.log(`${icon} ${String(r.ms).padStart(6)} ms  ${r.name}${detail}`);
  }
  console.log(`\n${results.length - failures}/${results.length} checks passed`);
  if (failures > 0) process.exitCode = 1;
}

run();
