import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import AccountPageClient from './page.client';

export const dynamic = 'force-dynamic';

export default async function AccountPage() {
  const session = await getServerSession(authOptions);
  
  return <AccountPageClient initialSession={session} />;
}