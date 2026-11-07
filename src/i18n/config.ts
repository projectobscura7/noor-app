import { routing } from './routing';

export default async function getRequestConfig({ locale }: { locale: string }) {
  if (!(routing.locales as readonly string[]).includes(locale)) {
    locale = routing.defaultLocale;
  }
  return {
    locale,
    messages: (await import(`../messages/${locale}.json`)).default,
  };
}
