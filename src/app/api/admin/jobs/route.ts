import { NextRequest, NextResponse } from 'next/server';
import { getJobQueue, initializeJobHandlers } from '@/lib/job-queue';
import { checkAdminAuth } from '@/lib/admin-auth';

export const maxDuration = 30;

function requireAuth(request: NextRequest) {
  if (!checkAdminAuth(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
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

  const queue = await getQueue();
  const stats = await queue.getStats();

  return NextResponse.json({ stats });
}

export async function POST(request: NextRequest) {
  const authErr = requireAuth(request);
  if (authErr) return authErr;

  const queue = await getQueue();

  try {
    const body = await request.json();
    const { type, payload, priority = 'normal', maxAttempts, scheduledAt } = body;

    if (!type) {
      return NextResponse.json({ error: 'type is required' }, { status: 400 });
    }

    const jobId = await queue.enqueue(type, payload, {
      priority,
      maxAttempts,
      scheduledAt,
    });

    return NextResponse.json({ jobId });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to enqueue job' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const authErr = requireAuth(request);
  if (authErr) return authErr;

  const queue = await getQueue();
  const { searchParams } = new URL(request.url);
  const jobId = searchParams.get('jobId');

  if (!jobId) {
    return NextResponse.json({ error: 'jobId is required' }, { status: 400 });
  }

  const cancelled = await queue.cancelJob(jobId);
  if (!cancelled) {
    return NextResponse.json({ error: 'Job not found or cannot be cancelled' }, { status: 404 });
  }

  return NextResponse.json({ success: true });
}