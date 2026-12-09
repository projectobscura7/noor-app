/**
 * OAuth email attestation helpers.
 *
 * NextAuth's GitHub provider asks `/user/emails` only when the public profile
 * has no email, and it picks the primary/first entry **without checking
 * `verified`**. A sign-in callback must never link an existing account on an
 * unverified address (pre-hijacking). Fetch the list with the OAuth token and
 * accept only verified entries.
 */

export interface VerifiedOAuthEmail {
  email: string;
  primary: boolean;
}

const GITHUB_EMAILS_URL = 'https://api.github.com/user/emails';
const TIMEOUT_MS = 5_000;

/**
 * Resolve a verified GitHub email. Prefers the address NextAuth already chose,
 * then the primary verified address, then the first verified one. Returns null
 * (fail closed) on a missing token, network/API failure, or no verified email.
 */
export async function resolveGithubVerifiedEmail(
  accessToken: string | null | undefined,
  preferredEmail?: string | null
): Promise<VerifiedOAuthEmail | null> {
  const token = accessToken?.trim();
  if (!token) return null;

  let response: Response;
  try {
    response = await fetch(GITHUB_EMAILS_URL, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'NoorApp/1.0',
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    return null;
  }
  if (!response.ok) return null;

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return null;
  }
  if (!Array.isArray(payload)) return null;

  const verified = payload
    .filter(
      (entry): entry is { email: string; primary?: unknown; verified?: unknown } =>
        Boolean(entry) &&
        typeof entry === 'object' &&
        typeof (entry as { email?: unknown }).email === 'string' &&
        (entry as { verified?: unknown }).verified === true
    )
    .map((entry) => ({
      email: entry.email.trim().toLowerCase(),
      primary: entry.primary === true,
    }))
    .filter((entry) => entry.email.length > 3 && entry.email.includes('@'));

  if (verified.length === 0) return null;

  const preferred = preferredEmail?.trim().toLowerCase();
  return (
    verified.find((entry) => entry.email === preferred) ??
    verified.find((entry) => entry.primary) ??
    verified[0]
  );
}
