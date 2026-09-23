import { NextRequest, NextResponse } from 'next/server';
import { validateAdminPassword, checkAdminLoginRateLimit } from '@/lib/admin-auth';
import { getClientIp } from '@/lib/rate-limit';
import { createLogger } from '@/lib/logger';

const log = createLogger('admin/auth');

// D6: credential check + token signing is fast; 30s is ample
export const maxDuration = 30;

export async function POST(request: NextRequest) {
  // Rate limiting — 5 attempts / minute / IP
  if (!(await checkAdminLoginRateLimit(getClientIp(request)))) {
    return NextResponse.json(
      { success: false, error: 'Too many attempts. Please try again later.' },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();
    const { password } = body;

    if (!password || typeof password !== 'string') {
      return NextResponse.json({ success: false, error: 'Password is required' }, { status: 400 });
    }

    const token = validateAdminPassword(password);
    if (token) {
      log.info('admin login ok', { ip: getClientIp(request) });
      return NextResponse.json({ success: true, token });
    }

    log.warn('admin login rejected', { ip: getClientIp(request) });
    return NextResponse.json({ success: false, error: 'Invalid password' }, { status: 401 });
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid request' }, { status: 400 });
  }
}