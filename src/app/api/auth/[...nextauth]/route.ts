import NextAuth from 'next-auth';
import { authOptions } from '@/lib/auth';

// D6: next-auth handlers are fast; 30s is ample
export const maxDuration = 30;

const handler = NextAuth(authOptions);

export { handler as GET, handler as POST };
