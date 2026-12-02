import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { routing } from '@/i18n/routing';
import { getTranslations } from '@/i18n/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import AccountPageClient from '@/app/(app)/account/page.client';
import AppLayout from '@/app/(app)/layout';

export async function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!routing.locales.includes(locale as any)) notFound();

  const t = await getTranslations({ locale, namespace: 'account' });

  return {
    title: t('title') || 'Account — Noor',
    description: t('description') || 'Manage your Noor account settings.',
  };
}

export default async function AccountPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!routing.locales.includes(locale as any)) notFound();

  const session = await getServerSession(authOptions);

  // The account screen needs the authenticated shell: its header renders the
  // user menu (and sign-out), and its guard redirects guests to /login. The
  // import existed but the layout was never applied, so /en/account rendered
  // bare and anonymous visitors were never redirected.
  return (
    <AppLayout>
      <AccountPageClient initialSession={session} />
    </AppLayout>
  );
}