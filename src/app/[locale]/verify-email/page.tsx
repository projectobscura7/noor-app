import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { routing } from '@/i18n/routing';
import { getTranslations } from '@/i18n/server';
import VerifyEmailForm from '@/app/(auth)/verify-email/VerifyEmailForm';
import { Suspense } from 'react';

export async function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!routing.locales.includes(locale as any)) notFound();

  const t = await getTranslations({ locale, namespace: 'auth.verifyEmail' });

  return {
    title: t('title') || 'Verify Email — Noor',
    description: t('description') || 'Verify your email address.',
  };
}

export default async function VerifyEmailPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!routing.locales.includes(locale as any)) notFound();

  return (
    <Suspense fallback={<div className="min-h-screen bg-[#030208] flex items-center justify-center"><div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" /></div>}>
      <VerifyEmailForm />
    </Suspense>
  );
}