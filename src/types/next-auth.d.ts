import 'next-auth';
import 'next-auth/jwt';

declare module 'next-auth' {
  interface Session {
    user: {
      id: string;
      email: string;
      name?: string | null;
      image?: string | null;
      emailVerified?: Date | null;
      preferences?: Record<string, unknown> | null;
      provider?: string | null;
      createdAt?: Date | null;
      currentSessionId?: string | null;
    };
  }

  interface User {
    id: string;
    email: string;
    name?: string | null;
    image?: string | null;
    emailVerified?: Date | null;
    preferences?: Record<string, unknown> | null;
    provider?: string | null;
    providerAccountId?: string | null;
    rememberMe?: boolean;
    sessionId?: string;
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    id: string;
    email: string;
    name?: string | null;
    image?: string | null;
    emailVerified?: Date | null;
    preferences?: Record<string, unknown> | null;
    provider?: string | null;
    providerAccountId?: string | null;
    rememberMe?: boolean;
    createdAt?: Date | null;
    sessionId?: string | null;
    lastRevCheck?: number;
  }
}
