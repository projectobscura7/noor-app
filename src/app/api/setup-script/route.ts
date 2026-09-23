import { NextResponse } from 'next/server';

/**
 * SECURITY (Phase A1, docs/BACKEND-AUDIT.md §6 finding #1):
 * This route previously returned a bash script embedding a base64 tar of the
 * ENTIRE source code, with no authentication — a full source-code disclosure.
 *
 * It is now permanently disabled. The repository itself is the source of
 * truth for setting up the project. If a setup generator is ever needed
 * again, it must live outside the deployed app and require authentication.
 */
export function GET() {
  return NextResponse.json({ error: 'Not found' }, { status: 404 });
}

export const dynamic = 'force-dynamic';
// D6: permanently disabled route — nothing to run
export const maxDuration = 10;
