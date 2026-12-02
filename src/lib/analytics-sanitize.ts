/**
 * Analytics URL hygiene.
 *
 * Page-view events must never receive query strings (reset/verify tokens,
 * emails) or fragments. Auth, account and admin paths are not tracked at all.
 * Localized auth routes are included because next-intl exposes translated
 * pathnames (e.g. `/ru/вход`, `/ar/تسجيل-الدخول`).
 */

const SENSITIVE_SEGMENTS = new Set([
  'login',
  'register',
  'forgot-password',
  'reset-password',
  'verify-email',
  'account',
  'admin',
  // Russian routes
  'вход',
  'регистрация',
  'забыл-пароль',
  'сброс-пароля',
  'подтвердить-емейл',
  'аккаунт',
  'админ',
  // Arabic routes
  'تسجيل-الدخول',
  'التسجيل',
  'نسيت-كلمة-المرور',
  'إعادة-تعيين-كلمة-المرور',
  'تحقق-من-البريد',
  'الحساب',
  'الإدارة',
]);

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/** True when a path belongs to auth/account/admin and must not be tracked. */
export function isSensitiveAnalyticsPath(pathname: string): boolean {
  return pathname
    .split('/')
    .filter(Boolean)
    .map((segment) => decodeSegment(segment).toLowerCase())
    .some((segment) => SENSITIVE_SEGMENTS.has(segment));
}

/** Keep only the pathname — drop query strings and fragments entirely. */
export function sanitizeAnalyticsPath(value: string): string {
  try {
    const url = new URL(value, 'https://analytics.invalid');
    return url.pathname || '/';
  } catch {
    return value.split(/[?#]/)[0] || '/';
  }
}
