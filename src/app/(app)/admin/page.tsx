'use client';

import { useRouter } from 'next/navigation';
import AdminPanel from '@/components/admin/AdminPanel';

export default function AdminPage() {
  const router = useRouter();

  // Admin is a dark-designed surface; the scoped `dark` class keeps all
  // theme tokens inside it resolving to dark values in both site themes.
  return (
    <div className="dark">
      <AdminPanel onBack={() => router.push('/')} />
    </div>
  );
}