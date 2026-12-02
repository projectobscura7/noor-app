import { parseJsonBody } from '@/lib/read-json';
import { requireAdmin } from '@/lib/api-helpers';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getJobQueue, initializeJobHandlers } from '@/lib/job-queue';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { createLogger } from '@/lib/logger';

const log = createLogger('admin/jobs');
export const maxDuration = 30;

// M4/F139: type must be a registered handler; payload shape is per-type.
// warm-cache takes absolute URLs only; send-email takes a bounded envelope.
const VALID_TYPES = ['warm-cache', 'cleanup-db', 'cleanup-cache', 'flush-analytics', 'send-email'] as const;

const enqueueSchema = z.object({
  type: z.enum(VALID_TYPES),
  payload: z.unknown(),
  priority: z.enum(['low', 'normal', 'high', 'critical']).default('normal'),
  maxAttempts: z.number().int().min(1).max(10).optional(),
  scheduledAt: z.number().int().min(0).optional(),
}).superRefine((v, ctx) => {
  const p = v.payload as Record<string, unknown> | null;
  if (v.type === 'warm-cache') {
    const urls = (p && Array.isArray(p.urls) ? p.urls : []) as unknown[];
    if (urls.length === 0 || urls.length > 20 || !urls.every((u) => typeof u === 'string' && /^https?:\/\//.test(u))) {
      ctx.addIssue({ code: 'custom', message: 'warm-cache payload requires urls: absolute http(s) URLs (max 20)' });
    }
  }
  if (v.type === 'send-email') {
    const to = p && typeof p.to === 'string' ? p.to : '';
    const subject = p && typeof p.subject === 'string' ? p.subject : '';
    const html = p && typeof p.html === 'string' ? p.html : '';
    const extraKeys = p ? Object.keys(p).filter((k) => !['to', 'subject', 'html'].includes(k)) : [];
    if (!to.includes('@') || to.length > 254) {
      ctx.addIssue({ code: 'custom', message: 'send-email payload requires a valid bounded to address' });
    }
    // The registered handler needs subject + html; missing/oversized values
    // used to fail inside the job after retries.
    if (!subject.trim() || subject.length > 200) {
      ctx.addIssue({ code: 'custom', message: 'send-email payload requires subject (1-200 chars)' });
    }
    if (!html.trim() || html.length > 100_000) {
      ctx.addIssue({ code: 'custom', message: 'send-email payload requires html (1-100000 chars)' });
    }
    if (extraKeys.length > 0) {
      ctx.addIssue({ code: 'custom', message: `send-email payload has unknown keys: ${extraKeys.join(', ')}` });
    }
  }
});

function requireAuth(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  return null;
}

async function rateLimit(request: NextRequest, key: string, limit: number): Promise<NextResponse | null> {
  if (!(await checkRateLimit(`${key}:${getClientIp(request)}`, { limit, windowMs: 60_000 }))) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }
  return null;
}

let queueInitialized = false;

async function getQueue() {
  const queue = getJobQueue();
  if (!queueInitialized) {
    await initializeJobHandlers(queue);
    queueInitialized = true;
  }
  return queue;
}

export async function GET(request: NextRequest) {
  const authErr = requireAuth(request);
  if (authErr) return authErr;
  const rl = await rateLimit(request, 'admin:jobs:list', 30);
  if (rl) return rl;

  try {
    const queue = await getQueue();
    const stats = await queue.getStats();
    return NextResponse.json({ stats });
  } catch (error) {
    log.error('jobs stats failed', { error });
    return NextResponse.json({ error: 'Failed to load job stats' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const authErr = requireAuth(request);
  if (authErr) return authErr;
  const rl = await rateLimit(request, 'admin:jobs:enqueue', 30);
  if (rl) return rl;

  const queue = await getQueue();

  try {
    const parsed = await parseJsonBody(request, enqueueSchema);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request', details: parsed.error.issues.map((i) => i.message) },
        { status: 400 }
      );
    }
    const { type, payload, priority, maxAttempts, scheduledAt } = parsed.data;

    const jobId = await queue.enqueue(type, payload, {
      priority,
      maxAttempts,
      scheduledAt,
    });

    log.info('admin enqueued job', { jobId, type });
    return NextResponse.json({ jobId });
  } catch (error) {
    log.error('job enqueue failed', { error });
    return NextResponse.json({ error: 'Failed to enqueue job' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const authErr = requireAuth(request);
  if (authErr) return authErr;
  const rl = await rateLimit(request, 'admin:jobs:cancel', 30);
  if (rl) return rl;

  try {
    const queue = await getQueue();
    const { searchParams } = new URL(request.url);
    const jobId = searchParams.get('jobId');

    if (!jobId || jobId.length > 64) {
      return NextResponse.json({ error: 'jobId is required' }, { status: 400 });
    }

    const cancelled = await queue.cancelJob(jobId);
    if (!cancelled) {
      return NextResponse.json({ error: 'Job not found or cannot be cancelled' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    log.error('job cancel failed', { error });
    return NextResponse.json({ error: 'Failed to cancel job' }, { status: 500 });
  }
}
