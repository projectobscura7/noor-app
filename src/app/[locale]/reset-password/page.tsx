import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { routing } from '@/i18n/routing';
import { getTranslations } from '@/i18n/server';
import ResetPasswordForm from '@/app/(auth)/reset-password/ResetPasswordForm';
import { Suspense } from 'react';

export async function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!routing.locales.includes(locale as any)) notFound();

  const t = await getTranslations({ locale, namespace: 'auth.resetPassword' });

  return {
    title: t('title') || 'Reset Password — Noor',
    description: t('description') || 'Reset your Noor account password.',
  };
}

export default async function ResetPasswordPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!routing.locales.includes(locale as any)) notFound();

  return (
    <Suspense fallback={<div className="min-h-screen bg-[#030208] flex items-center justify-center"><div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" /></div>}>
      <ResetPasswordForm />
    </Suspense>
  );
}