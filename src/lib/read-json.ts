import { NextResponse } from 'next/server';
import type { ZodType } from 'zod';

/**
 * Read a JSON request body without letting malformed input escape as a 500.
 *
 * `request.json()` throws on an empty or syntactically invalid body; route
 * try/catch blocks around the whole handler used to turn that into a 500 even
 * though the client sent a bad request. These helpers keep the contract
 * consistent: malformed JSON is always a 400.
 */

export type ReadJsonResult<T> =
  | { ok: true; data: T }
  | { ok: false; response: NextResponse };

export async function readJsonBody<T = unknown>(request: Request): Promise<ReadJsonResult<T>> {
  try {
    return { ok: true, data: (await request.json()) as T };
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 }),
    };
  }
}

/** The subset of ZodError the route handlers format into their responses. */
export interface JsonIssues {
  issues: Array<{ message: string }>;
}

export type ParseJsonResult<T> =
  | { success: true; data: T }
  | { success: false; error: JsonIssues };

/**
 * Parse a JSON body and validate it with a Zod schema in one step. A malformed
 * body produces the same `{ success: false }` shape as a schema failure, so
 * existing `if (!parsed.success) return 400 ...` branches keep working.
 */
export async function parseJsonBody<T>(
  request: Request,
  schema: ZodType<T>
): Promise<ParseJsonResult<T>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return { success: false, error: { issues: [{ message: 'Invalid JSON body' }] } };
  }

  const parsed = schema.safeParse(body);
  if (parsed.success) return { success: true, data: parsed.data };
  return { success: false, error: parsed.error };
}
