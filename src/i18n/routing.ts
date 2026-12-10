import { defineRouting } from 'next-intl/routing';

// Website languages: English, Russian, Arabic only.
// (The in-app Noor shell has its own language system — see src/lib/i18n —
// which will be aligned in the app-level update pass.)
export const routing = defineRouting({
  locales: ['en', 'ru', 'ar'],
  defaultLocale: 'en',
  localePrefix: 'always',
  pathnames: {
    '/': '/',
    '/blog': {
      en: '/blog',
      ar: '/المدونة',
      ru: '/блог',
    },
    '/blog/[slug]': {
      en: '/blog/[slug]',
      ar: '/المدونة/[slug]',
      ru: '/блог/[slug]',
    },
    '/guides': {
      en: '/guides',
      ar: '/الأدلة',
      ru: '/гайды',
    },
    '/faq': {
      en: '/faq',
      ar: '/الأسئلة-الشائعة',
      ru: '/faq',
    },
    '/tutorials': {
      en: '/tutorials',
      ar: '/الدروس',
      ru: '/туториалы',
    },
    '/knowledge-hub': {
      en: '/knowledge-hub',
      ar: '/مركز-المعرفة',
      ru: '/центр-знаний',
    },
    '/contact': {
      en: '/contact',
      ar: '/اتصل-بنا',
      ru: '/контакты',
    },
    '/login': {
      en: '/login',
      ar: '/تسجيل-الدخول',
      ru: '/вход',
    },
    '/register': {
      en: '/register',
      ar: '/التسجيل',
      ru: '/регистрация',
    },
    '/forgot-password': {
      en: '/forgot-password',
      ar: '/نسيت-كلمة-المرور',
      ru: '/забыл-пароль',
    },
    '/verify-email': {
      en: '/verify-email',
      ar: '/تحقق-من-البريد',
      ru: '/подтвердить-емейл',
    },
    '/reset-password': {
      en: '/reset-password',
      ar: '/إعادة-تعيين-كلمة-المرور',
      ru: '/сброс-пароля',
    },
    '/account': {
      en: '/account',
      ar: '/الحساب',
      ru: '/аккаунт',
    },
    // Legal pages are linked from the registration form (UX-08 will add the
    // pages themselves; the localized paths already keep the locale).
    '/terms': {
      en: '/terms',
      ar: '/الشروط',
      ru: '/условия',
    },
    '/privacy': {
      en: '/privacy',
      ar: '/الخصوصية',
      ru: '/конфиденциальность',
    },
    '/prayer-times': {
      en: '/prayer-times',
      ar: '/أوقات-الصلاة',
      ru: '/время-намаза',
    },
    '/quran': {
      en: '/quran',
      ar: '/القرآن',
      ru: '/куран',
    },
    '/dhikr': {
      en: '/dhikr',
      ar: '/الذكر',
      ru: '/зикр',
    },
    '/qibla': {
      en: '/qibla',
      ar: '/القبلة',
      ru: '/кибла',
    },
    '/ebooks': {
      en: '/ebooks',
      ar: '/الكتب-الإلكترونية',
      ru: '/электронные-книги',
    },
    '/calendar': {
      en: '/calendar',
      ar: '/التقويم',
      ru: '/календарь',
    },
    '/zakat': {
      en: '/zakat',
      ar: '/الزكاة',
      ru: '/закят',
    },
    '/admin': {
      en: '/admin',
      ar: '/الإدارة',
      ru: '/админ',
    },
  },
});

export type Locale = (typeof routing.locales)[number];
export type Pathnames = typeof routing.pathnames;

/**
 * Paths whose links are generated outside the locale tree (email confirmation
 * links, external integrations). With `localePrefix: 'always'` these would be
 * redirected to `/{locale}/...` and 404; the proxy lets them render directly.
 */
export const LOCALE_AGNOSTIC_PATHS = ['/newsletter/verify'] as const;

export function isLocaleAgnosticPath(pathname: string): boolean {
  return (LOCALE_AGNOSTIC_PATHS as readonly string[]).includes(pathname);
}
