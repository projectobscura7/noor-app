'use client';

import { useParams, useRouter } from 'next/navigation';
import AdminPanel from '@/components/admin/AdminPanel';

/**
 * Admin surface at /{locale}/admin (and /admin, which the i18n middleware
 * prefixes). It lives outside the (app) route group on purpose: the (app)
 * layout requires a next-auth user session, while the admin panel has its own
 * password gate (AdminPanel → AdminLogin) and must stay reachable without it.
 */
export default function AdminPage() {
  const router = useRouter();
  const params = useParams<{ locale?: string }>();
  const locale = typeof params?.locale === 'string' ? params.locale : 'en';

  // Admin is a dark-designed surface; the scoped `dark` class keeps all
  // theme tokens inside it resolving to dark values in both site themes.
  return (
    <div dir="ltr" className="dark min-h-screen bg-background text-foreground">
      <AdminPanel onBack={() => router.push(`/${locale}`)} />
    </div>
  );
}
