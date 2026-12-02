import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { routing, type Locale } from '@/i18n/routing';
import { LEGAL_CONTENT } from '@/data/legal-content';
import { LegalPage } from '@/components/legal/LegalPage';

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!routing.locales.includes(locale as Locale)) notFound();
  const document = LEGAL_CONTENT[locale as Locale].terms;

  return { title: `${document.title} — Noor`, description: document.description };
}

export default async function TermsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!routing.locales.includes(locale as Locale)) notFound();

  return (
    <LegalPage
      locale={locale as Locale}
      document={LEGAL_CONTENT[locale as Locale].terms}
      pathname="/terms"
    />
  );
}
