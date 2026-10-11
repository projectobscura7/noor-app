'use client';

import { useSession } from 'next-auth/react';
import { ReactNode } from 'react';

interface RequireAuthProps {
  children: ReactNode;
  fallback?: ReactNode;
}

export default function RequireAuth({ children, fallback = null }: RequireAuthProps) {
  const { data: session, status } = useSession();

  if (status === 'loading') {
    return null;
  }

  if (!session) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
}