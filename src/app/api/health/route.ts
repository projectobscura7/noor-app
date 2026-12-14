/**
 * D4 — Operational health endpoint (docs/BACKEND-AUDIT.md §10 Phase D).
 *
 * Unauthenticated but intentionally minimal: backend selection (memory vs
 * Redis), database reachability + latency, upload-storage driver readiness and
 * process uptime. No secrets, no row counts, nothing an attacker can use for
 * reconnaissance.
 *
 * Monitoring platforms (UptimeRobot, Vercel checks, k8s probes) can poll this
 * to detect a Redis/CDN/database outage before users report one. `ok` tracks
 * the database only (the app cannot serve without it); `storage.ready` is
 * reported separately because a missing blob token breaks admin uploads but
 * does not make the app unable to serve, and a rollback cannot repair it.
 */
import { NextRequest, NextResponse } from 'next/server';
import { db, isDbAvailable } from '@/lib/db';
import { kvHealth } from '@/lib/kv';
import { rateLimitBackend } from '@/lib/rate-limit';
import { storageInfo } from '@/lib/storage';
import { getUpstreamHealth } from '@/lib/health-checks';
import { appCommit } from '@/lib/app-release';

export const dynamic = 'force-dynamic';
// D6: health probes must return fast; 10s is plenty
export const maxDuration = 10;

const STARTED_AT = Date.now();

export async function GET(request: NextRequest) {
  // Database: reachable + round-trip latency
  let database: { ok: boolean; latencyMs: number | null } = { ok: false, latencyMs: null };
  if (await isDbAvailable()) {
    const started = Date.now();
    try {
      await db.$queryRaw`SELECT 1`;
      database = { ok: true, latencyMs: Date.now() - started };
    } catch {
      database = { ok: false, latencyMs: null };
    }
  }

  // L2 cache (Upstash Redis REST) — enabled + PING latency
  const cache = await kvHealth();

  // Upload storage driver: local filesystem vs Vercel Blob. `ready` is false
  // only when the blob driver is selected without a token, which makes admin
  // uploads return 503 while the rest of the app keeps serving.
  const storage = storageInfo();

  const healthy = database.ok;

  // Deep mode (?deep=1) also probes third-party upstreams (cached 60s in-process).
  // Default probes stay fast and only check local dependencies.
  const deepParam = request ? new URL(request.url).searchParams.get('deep') : null;
  const deep = deepParam === '1' || deepParam === 'true';

  const body: Record<string, unknown> = {
    ok: healthy,
    database,
    cache: {
      shared: cache.enabled,
      ok: cache.enabled ? cache.ok : null,
      latencyMs: cache.latencyMs,
    },
    rateLimit: rateLimitBackend(),
    storage,
    uptimeSec: Math.round((Date.now() - STARTED_AT) / 1000),
    commit: appCommit()?.slice(0, 7) ?? null,
  };

  let status = healthy ? 200 : 503;
  if (deep) {
    const upstreams = await getUpstreamHealth();
    body.upstreams = upstreams;
    body.ready = healthy && upstreams.ok;
    if (!upstreams.ok) status = 503;
  }

  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}
