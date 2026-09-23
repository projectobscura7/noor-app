/**
 * NextAuth configuration (Phase B1, docs/BACKEND-AUDIT.md §10 Phase B).
 *
 * - Credentials provider (email + password, scrypt-hashed, stored in Prisma `User`).
 * - Stateless JWT sessions (no session table) with a 7-day lifetime.
 * - `session.user.id` exposed via jwt/session callbacks — used by API routes
 *   to scope all user data (bookmarks, progress, prayer log, dhikr).
 *
 * Env required: NEXTAUTH_SECRET (generate: `openssl rand -base64 32`).
 */
import type { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import { getDb } from '@/lib/db';
import { verifyPassword } from '@/lib/password';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

export const authOptions: NextAuthOptions = {
  secret: process.env.NEXTAUTH_SECRET,
  session: {
    strategy: 'jwt',
    maxAge: 7 * 24 * 60 * 60, // 7 days
  },
  // NOTE: a /login UI page will be added in the frontend integration step;
  // until then the default /api/auth/signin page is used.
  providers: [
    CredentialsProvider({
      name: 'Email & Password',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials, req) {
        try {
          const email = credentials?.email?.trim().toLowerCase();
          const password = credentials?.password;
          if (!email || !password) return null;

          // Brute-force protection: 10 login attempts / minute / IP
          // (getClientIp handles both Web and Node-style request objects)
          const ip = req ? getClientIp(req as unknown as Request) : 'unknown';
          if (!(await checkRateLimit(`login:${ip}`, { limit: 10 }))) return null;

          const db = getDb();
          const user = await db.user.findUnique({ where: { email } });
          if (!user?.passwordHash) return null;
          if (!verifyPassword(password, user.passwordHash)) return null;

          return { id: user.id, email: user.email, name: user.name };
        } catch (err) {
          console.error('[auth] authorize failed:', String(err).slice(0, 300));
          return null;
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.uid = user.id;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.uid) {
        (session.user as { id?: string }).id = token.uid as string;
      }
      return session;
    },
  },
};

/** Extract the authenticated user id from a request (null if anonymous). */
export async function getSessionUserId(): Promise<string | null> {
  const { getServerSession } = await import('next-auth');
  const session = await getServerSession(authOptions);
  return (session?.user as { id?: string } | undefined)?.id ?? null;
}
