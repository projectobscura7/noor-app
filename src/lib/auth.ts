/**
 * NextAuth configuration (Phase B1 + Auth UI).
 *
 * - Credentials provider (email + password, scrypt-hashed, stored in Prisma `User`).
 * - Google & GitHub OAuth providers (provider-attested email required; GitHub
 *   verified addresses are resolved through /user/emails before linking).
 * - Email verification required before login (credentials + OAuth).
 * - Password reset flow.
 * - PrismaAdapter for session persistence (account linking).
 * - Stateless JWT sessions with a 30-day ceiling. The per-login lifetime is
 *   enforced by the DB `UserSession.expiresAt` (7 days by default, 30 days for
 *   "remember me"), which the jwt callback checks on every session read.
 * - `session.user.id` exposed via jwt/session callbacks — used by API routes
 *   to scope all user data (bookmarks, progress, prayer log, dhikr).
 *
 * Env required:
 *   NEXTAUTH_SECRET (generate: `openssl rand -base64 32`)
 *   GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET
 *   GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET
 *   RESEND_API_KEY, EMAIL_FROM
 *   NEXTAUTH_URL
 */
import type { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import GoogleProvider from 'next-auth/providers/google';
import GitHubProvider from 'next-auth/providers/github';
import { getDb } from '@/lib/db';
import { verifyPassword, getDummyPasswordHash } from '@/lib/password';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { getClientInfo, createUserSession } from '@/lib/session-utils';
import { resolveGithubVerifiedEmail } from '@/lib/oauth-email';
import {
  decryptTwoFactorPayload,
  encryptTwoFactorPayload,
  verifySecondFactor,
} from '@/lib/two-factor';

/**
 * NOTE: PrismaAdapter was removed (docs/BACKEND-AUDIT-2026-11.md F262).
 * With `session.strategy = 'jwt'` the adapter is never called, but the schema
 * lacks the NextAuth Account/Session/VerificationToken models it expects —
 * account linking is handled manually in the signIn callback instead.
 */
export const authOptions: NextAuthOptions = {
  secret: process.env.NEXTAUTH_SECRET,
  session: {
    strategy: 'jwt',
    // Upper bound for "remember me" sessions. The JWT used to expire after 7
    // days for every login, which silently cut rememberMe sessions short. The
    // DB UserSession row (7 days without rememberMe, 30 with) is the source of
    // truth: the jwt callback returns null once it expires or is revoked.
    maxAge: 30 * 24 * 60 * 60,
  },
  pages: {
    signIn: '/login',
    verifyRequest: '/verify-email',
    error: '/login',
    newUser: '/verify-email',
  },
  providers: [
    CredentialsProvider({
      name: 'Email & Password',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
        rememberMe: { label: 'Remember me', type: 'checkbox' },
        twoFactorCode: { label: 'Authentication code', type: 'text' },
      },
      async authorize(credentials, req) {
        try {
          const email = credentials?.email?.trim?.().toLowerCase?.();
          const password = credentials?.password;
          const rememberMe = credentials?.rememberMe === 'true' || credentials?.rememberMe === 'on';
          if (!email || !password) return null;

          const ip = req ? getClientIp(req as unknown as Request) : 'unknown';
          if (!(await checkRateLimit(`login:${ip}`, { limit: 10 }))) {
            throw new Error('RATE_LIMIT');
          }

          const db = getDb();
          const user = await db.user.findUnique({ where: { email } });

          // Always run scrypt (dummy hash when the account is missing) so
          // response timing does not reveal account existence.
          const passwordOk = await verifyPassword(password, user?.passwordHash ?? (await getDummyPasswordHash()));
          if (!user?.passwordHash || !passwordOk) return null;
          if (!user.emailVerified) {
            throw new Error('EMAIL_NOT_VERIFIED');
          }

          // Two-factor gate: must pass BEFORE lastLoginAt/session creation so a
          // password-only request never leaves a session row behind. Missing or
          // undecryptable secret material fails closed.
          if (user.twoFactorEnabled) {
            const suppliedCode = credentials?.twoFactorCode?.trim?.() ?? '';
            if (!suppliedCode) {
              throw new Error('TWO_FACTOR_REQUIRED');
            }
            if (
              !(await checkRateLimit(`2fa:login:${user.id}`, { limit: 10, windowMs: 5 * 60_000 }))
            ) {
              throw new Error('RATE_LIMIT');
            }
            const payload = decryptTwoFactorPayload(user.twoFactorSecret);
            if (!payload) {
              console.error('[auth] 2FA enabled but secret payload is unreadable');
              throw new Error('INVALID_TWO_FACTOR_CODE');
            }
            const secondFactor = verifySecondFactor(payload, suppliedCode);
            if (!secondFactor.ok) {
              throw new Error('INVALID_TWO_FACTOR_CODE');
            }
            if (secondFactor.usedRecoveryHash) {
              // Recovery codes are single-use: drop the matched hash with an
              // optimistic compare-and-swap so two concurrent logins cannot
              // spend the same code.
              const remaining = payload.recoveryCodeHashes.filter(
                (hash) => hash !== secondFactor.usedRecoveryHash
              );
              const consumed = await db.user.updateMany({
                where: { id: user.id, twoFactorSecret: user.twoFactorSecret },
                data: {
                  twoFactorSecret: encryptTwoFactorPayload({
                    secret: payload.secret,
                    recoveryCodeHashes: remaining,
                  }),
                },
              });
              if (consumed.count === 0) {
                throw new Error('INVALID_TWO_FACTOR_CODE');
              }
            }
          }

          await db.user.update({
            where: { id: user.id },
            data: { lastLoginAt: new Date(), rememberMe },
          });

          // Create session in database; its id goes into the JWT so the jwt
          // callback can enforce revocation (docs/BACKEND-AUDIT-2026-11.md F032).
          const clientInfo = getClientInfo(req as unknown as Request);
          const sessionId = await createUserSession(user.id, clientInfo, rememberMe);

          // Close the enrollment race. `user` was read before the async
          // password check; if 2FA was switched on meanwhile, /enable's session
          // sweep may have run before this row was inserted. Re-read the flag
          // after the insert: either the sweep already revoked this session, or
          // this read observes the new flag (it blocks on the enable
          // transaction's row lock) and revokes it here.
          if (!user.twoFactorEnabled) {
            const latest = await db.user.findUnique({
              where: { id: user.id },
              select: { twoFactorEnabled: true },
            });
            if (latest?.twoFactorEnabled) {
              await db.userSession.updateMany({
                where: { id: sessionId, revokedAt: null },
                data: { revokedAt: new Date() },
              });
              throw new Error('TWO_FACTOR_REQUIRED');
            }
          }

          return {
            id: user.id,
            email: user.email,
            name: user.name,
            image: user.image,
            emailVerified: user.emailVerified,
            provider: user.provider,
            providerAccountId: user.providerAccountId,
            rememberMe,
            sessionId,
          };
        } catch (err) {
          // Re-throw sentinel errors so next-auth surfaces the code to the UI;
          // everything else becomes a generic "invalid credentials".
          if (
            err instanceof Error &&
            (err.message === 'RATE_LIMIT' ||
              err.message === 'EMAIL_NOT_VERIFIED' ||
              err.message === 'TWO_FACTOR_REQUIRED' ||
              err.message === 'INVALID_TWO_FACTOR_CODE')
          ) {
            throw err;
          }
          console.error('[auth] authorize failed:', String(err).slice(0, 100));
          return null;
        }
      },
    }),
    // Only register a provider when both credentials exist. Otherwise
    // /api/auth/providers advertises a button that can only fail with
    // OAuthSignin, which is exactly what happened on the dev tunnel before
    // the client credentials were configured.
    ...(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      ? [
          GoogleProvider({
            clientId: process.env.GOOGLE_CLIENT_ID!,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
            authorization: {
              params: { scope: 'openid email profile', prompt: 'consent', access_type: 'offline' },
            },
            profile(profile) {
              return {
                id: profile.sub,
                email: profile.email,
                name: profile.name,
                image: profile.picture,
                emailVerified: profile.email_verified ? new Date() : null,
                provider: 'google',
                providerAccountId: profile.sub,
              };
            },
          }),
        ]
      : []),
    ...(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET
      ? [
          GitHubProvider({
            clientId: process.env.GITHUB_CLIENT_ID!,
            clientSecret: process.env.GITHUB_CLIENT_SECRET!,
            profile(profile) {
              return {
                id: String(profile.id),
                email: profile.email ?? '',
                name: profile.name ?? profile.login,
                image: profile.avatar_url,
                // GitHub's /user response has no verification flag. The
                // signIn callback resolves the address through /user/emails
                // and only accepts verified entries before linking/creating.
                emailVerified: null,
                provider: 'github',
                providerAccountId: String(profile.id),
              };
            },
          }),
        ]
      : []),
  ],
  callbacks: {
    async signIn({ user, account }) {
      if (account?.provider === 'credentials') return true;

      let email = user.email?.trim().toLowerCase() ?? null;
      let emailVerified = (user as { emailVerified?: Date | null }).emailVerified ?? null;

      if (account?.provider === 'github') {
        // Never trust the provider's public profile email: GitHub can return
        // an unverified address (or null for private emails). Resolve the
        // verified list with the OAuth token and fail closed otherwise.
        const resolved = await resolveGithubVerifiedEmail(account.access_token, email);
        if (!resolved) {
          console.warn('[auth] GitHub sign-in rejected: the account has no verified email.');
          return false;
        }
        email = resolved.email;
        emailVerified = new Date();
      } else if (account?.provider === 'google') {
        // Google's profile includes email_verified; require it before linking.
        if (!email || !emailVerified) {
          console.warn('[auth] Google sign-in rejected: the provider did not attest the email.');
          return false;
        }
      }

      if (!email) {
        console.warn('[auth] OAuth sign-in rejected: the provider returned no email.');
        return false;
      }

      // Credentials logins store lowercase emails; normalize OAuth addresses so
      // the unique index cannot be bypassed by case differences.
      user.email = email;
      (user as { emailVerified?: Date | null }).emailVerified = emailVerified;

      const db = getDb();
      const existingUser = await db.user.findUnique({
        where: { email },
      });

      if (existingUser) {
        if (existingUser.provider && existingUser.provider !== account?.provider) {
          return false;
        }
        // OAuth cannot satisfy a TOTP challenge, so a linked provider would be
        // a way around 2FA. Accounts with 2FA enabled must use credentials.
        // Returning an internal URL (instead of false → generic AccessDenied
        // "verify your email" copy) tells the login page why it was blocked.
        if (existingUser.twoFactorEnabled) {
          console.warn('[auth] OAuth sign-in rejected: two-factor authentication is enabled.');
          return '/login?error=TwoFactorRequired';
        }
        // Linking an unverified password account to OAuth must not leave the
        // password that a pre-registration attacker chose in place. Once the
        // provider attests the email, clear it; the owner can set a new one
        // through password reset.
        const clearPassword = !existingUser.emailVerified && Boolean(existingUser.passwordHash);
        await db.user.update({
          where: { id: existingUser.id },
          data: {
            provider: account?.provider,
            providerAccountId: account?.providerAccountId,
            image: user.image ?? existingUser.image,
            name: user.name ?? existingUser.name,
            emailVerified: emailVerified ?? existingUser.emailVerified,
            lastLoginAt: new Date(),
            ...(clearPassword ? { passwordHash: null } : {}),
          },
        });
        // NextAuth's `user` here is the provider profile (Google `sub` /
        // GitHub id). Every user-scoped API keys off the DB id, so returning
        // the profile id would break scoping from the second OAuth login on.
        (user as { id: string }).id = existingUser.id;
        // Create session for OAuth login
        const oauthSessionId = await createUserSession(existingUser.id, {
          ip: 'oauth',
          userAgent: 'oauth',
          deviceInfo: 'OAuth Login'
        }, true);
        (user as { sessionId?: string }).sessionId = oauthSessionId;
        return true;
      }

      const newUser = await db.user.create({
        data: {
          email,
          name: user.name,
          image: user.image,
          // Only set when the provider attested the address (GitHub via
          // /user/emails, Google via email_verified).
          emailVerified: emailVerified ?? null,
          provider: account?.provider,
          providerAccountId: account?.providerAccountId,
        },
      });
      (user as { id: string }).id = newUser.id;
      // Create session for OAuth login
      const newSessionId = await createUserSession(newUser.id, {
        ip: 'oauth',
        userAgent: 'oauth',
        deviceInfo: 'OAuth Login'
      }, true);
      (user as { sessionId?: string }).sessionId = newSessionId;
      return true;
    },
    async jwt({ token, user, account, trigger, session }) {
      if (user) {
        token.id = user.id;
        token.email = user.email!;
        token.name = user.name ?? null;
        token.image = user.image ?? null;
        token.emailVerified = (user as { emailVerified?: Date | null }).emailVerified ?? null;
        token.preferences = (user as { preferences?: Record<string, unknown> | null }).preferences ?? null;
        token.provider = (user as { provider?: string | null }).provider ?? null;
        token.providerAccountId = (user as { providerAccountId?: string | null }).providerAccountId ?? null;
        token.rememberMe = (user as { rememberMe?: boolean }).rememberMe ?? false;
        token.createdAt = (user as { createdAt?: Date | null }).createdAt ?? null;
        token.sessionId = (user as { sessionId?: string | null }).sessionId ?? token.sessionId ?? null;
      }
      if (account) {
        token.provider = account.provider;
        token.providerAccountId = account.providerAccountId;
      }
      if (trigger === 'update' && session) {
        token.name = session.name ?? token.name;
        token.image = session.image ?? token.image;
        token.preferences = session.preferences ?? token.preferences;
      }

      // Session revocation enforcement (F032): the DB UserSession row is the
      // source of truth. Returning null destroys the session cookie.
      // Throttled to at most one DB check per minute per session.
      if (token.sessionId) {
        const now = Date.now();
        const lastCheck = (token.lastRevCheck as number | undefined) ?? 0;
        if (now - lastCheck > 60_000) {
          try {
            const db = getDb();
            const sess = await db.userSession.findUnique({
              where: { id: token.sessionId as string },
              select: { revokedAt: true, expiresAt: true },
            });
            if (!sess || sess.revokedAt || sess.expiresAt < new Date(now)) return null as unknown as typeof token;
            token.lastRevCheck = now;
          } catch {
            // DB hiccup: fail open rather than logging everyone out.
          }
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id;
        session.user.email = token.email;
        session.user.name = token.name;
        session.user.image = token.image;
        session.user.emailVerified = token.emailVerified;
        session.user.preferences = token.preferences as Record<string, unknown> | null;
        session.user.provider = token.provider as string | null;
        session.user.createdAt = token.createdAt as Date | null;
        session.user.currentSessionId = token.sessionId as string | null;
      }
      return session;
    },
  },
  events: {
    // Revoke the server-side session row on logout. JWT sessions otherwise
    // stay valid until expiry and the account page keeps listing the
    // signed-out device as active.
    async signOut({ token }) {
      const sessionId = (token as { sessionId?: string | null } | null)?.sessionId;
      if (!sessionId) return;
      try {
        await getDb().userSession.updateMany({
          where: { id: sessionId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      } catch {
        // Never block logout if the DB is unavailable.
      }
    },
    // NOTE: the createUser / linkAccount handlers were removed with the
    // adapter (F046 dead code): registration sends its own verification email
    // (register route), and linkAccount should not force emailVerified (F041).
  },
  // Opt-in only: next-auth logs a DEBUG_ENABLED warning (and noisy logs) when
  // this is on. Set NEXTAUTH_DEBUG=true locally when diagnosing auth.
  debug: process.env.NEXTAUTH_DEBUG === 'true',
};

/** Extract the authenticated user id from a request (null if anonymous). */
export async function getSessionUserId(): Promise<string | null> {
  const { getServerSession } = await import('next-auth');
  const session = await getServerSession(authOptions);
  return (session?.user as { id?: string } | undefined)?.id ?? null;
}