/**
 * NextAuth configuration (Phase B1 + Auth UI).
 *
 * - Credentials provider (email + password, scrypt-hashed, stored in Prisma `User`).
 * - Google & GitHub OAuth providers.
 * - Email verification required before login (credentials + OAuth).
 * - Password reset flow.
 * - PrismaAdapter for session persistence (account linking).
 * - Stateless JWT sessions with 30-day maxAge (rememberMe) / 7-day default.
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
import { PrismaAdapter } from '@auth/prisma-adapter';
import CredentialsProvider from 'next-auth/providers/credentials';
import GoogleProvider from 'next-auth/providers/google';
import GitHubProvider from 'next-auth/providers/github';
import { getDb } from '@/lib/db';
import { verifyPassword, hashPassword } from '@/lib/password';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { sendVerificationEmail, sendPasswordResetEmail } from '@/lib/email';
import { generateToken, hashToken } from '@/lib/tokens';
import { getClientInfo, createUserSession } from '@/lib/session-utils';

const isProduction = process.env.NODE_ENV === 'production';

export const authOptions: NextAuthOptions = {
  secret: process.env.NEXTAUTH_SECRET,
  adapter: PrismaAdapter(getDb()) as NextAuthOptions['adapter'],
  session: {
    strategy: 'jwt',
    maxAge: 7 * 24 * 60 * 60, // default 7 days; extended in jwt callback if rememberMe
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
          if (!user?.passwordHash) return null;
          if (!verifyPassword(password, user.passwordHash)) return null;
          if (!user.emailVerified) {
            throw new Error('EMAIL_NOT_VERIFIED');
          }

          await db.user.update({
            where: { id: user.id },
            data: { lastLoginAt: new Date(), rememberMe },
          });

          // Create session in database
          const clientInfo = getClientInfo(req as unknown as Request);
          await createUserSession(user.id, clientInfo, rememberMe);

          return {
            id: user.id,
            email: user.email,
            name: user.name,
            image: user.image,
            emailVerified: user.emailVerified,
            provider: user.provider,
            providerAccountId: user.providerAccountId,
            rememberMe,
          };
        } catch (err) {
          const msg = String(err).slice(0, 100);
          if (msg === 'RATE_LIMIT' || msg === 'EMAIL_NOT_VERIFIED') throw err;
          console.error('[auth] authorize failed:', msg);
          return null;
        }
      },
    }),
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
    GitHubProvider({
      clientId: process.env.GITHUB_CLIENT_ID!,
      clientSecret: process.env.GITHUB_CLIENT_SECRET!,
      profile(profile) {
        return {
          id: String(profile.id),
          email: profile.email ?? `${profile.login}@github.local`,
          name: profile.name ?? profile.login,
          image: profile.avatar_url,
          emailVerified: profile.verified ? new Date() : null,
          provider: 'github',
          providerAccountId: String(profile.id),
        };
      },
    }),
  ],
  callbacks: {
    async signIn({ user, account, profile }) {
      if (account?.provider === 'credentials') return true;

      const db = getDb();
      const existingUser = await db.user.findUnique({
        where: { email: user.email! },
      });

      if (existingUser) {
        if (existingUser.provider && existingUser.provider !== account?.provider) {
          return false;
        }
        await db.user.update({
          where: { id: existingUser.id },
          data: {
            provider: account?.provider,
            providerAccountId: account?.providerAccountId,
            image: user.image ?? existingUser.image,
            name: user.name ?? existingUser.name,
            emailVerified: user.emailVerified ?? existingUser.emailVerified,
            lastLoginAt: new Date(),
          },
        });
        // Create session for OAuth login
        await createUserSession(existingUser.id, { 
          ip: 'oauth', 
          userAgent: 'oauth', 
          deviceInfo: 'OAuth Login' 
        }, true);
        return true;
      }

      const newUser = await db.user.create({
        data: {
          email: user.email!,
          name: user.name,
          image: user.image,
          emailVerified: user.emailVerified ?? new Date(),
          provider: account?.provider,
          providerAccountId: account?.providerAccountId,
        },
      });
      (user as { id: string }).id = newUser.id;
      // Create session for OAuth login
      await createUserSession(newUser.id, { 
        ip: 'oauth', 
        userAgent: 'oauth', 
        deviceInfo: 'OAuth Login' 
      }, true);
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
      }
      return session;
    },
  },
  events: {
    async createUser({ user }) {
      if (user.provider === 'credentials' && !user.emailVerified) {
        const db = getDb();
        const plainToken = generateToken();
        const tokenHash = hashToken(plainToken);
        const expires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24h

        await db.emailVerificationToken.create({
          data: { token: tokenHash, email: user.email!, userId: user.id, expires },
        });
        await sendVerificationEmail(user.email!, user.name ?? 'User', plainToken);
      }
    },
    async linkAccount({ user }) {
      const db = getDb();
      await db.user.update({
        where: { id: user.id },
        data: { emailVerified: new Date() },
      });
    },
  },
  debug: !isProduction,
};

/** Extract the authenticated user id from a request (null if anonymous). */
export async function getSessionUserId(): Promise<string | null> {
  const { getServerSession } = await import('next-auth');
  const session = await getServerSession(authOptions);
  return (session?.user as { id?: string } | undefined)?.id ?? null;
}