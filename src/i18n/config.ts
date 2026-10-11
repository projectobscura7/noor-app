export default async function getRequestConfig({ locale }: { locale: string }) {
  if (!['en', 'az', 'tr', 'ka', 'ar', 'ru'].includes(locale)) {
    locale = 'en';
  }
  return {
    locale,
    messages: (await import(`../messages/${locale}.json`)).default,
  };
}