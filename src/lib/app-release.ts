/**
 * Release/commit identity for observability (Sentry release tagging and the
 * health endpoint's `commit` field).
 *
 * Works on Vercel (`VERCEL_GIT_COMMIT_SHA`), GitHub Actions/CI (`GITHUB_SHA`)
 * and self-hosted builds that set `NEXT_PUBLIC_APP_RELEASE`. Values are read
 * at runtime on the server; the client bundle only sees the `NEXT_PUBLIC_*`
 * variables that Next inlines.
 */

export function appCommit(): string | undefined {
  const raw =
    process.env.NEXT_PUBLIC_APP_RELEASE ||
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.GITHUB_SHA;
  const value = raw?.trim();
  return value ? value : undefined;
}

/** Sentry release string, e.g. `noor@a1b2c3d4e5f6`. */
export function appRelease(): string | undefined {
  const commit = appCommit();
  return commit ? `noor@${commit.slice(0, 12)}` : undefined;
}

export function appEnvironment(): string | undefined {
  return (
    process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT ||
    process.env.VERCEL_ENV ||
    process.env.NODE_ENV
  );
}
