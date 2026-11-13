import { createNavigation } from 'next-intl/navigation';
import { routing } from '@/i18n/routing';

// Re-export the website routing (en/ru/ar) so client navigation helpers can
// never drift from the canonical list in src/i18n/routing.ts. The in-app Noor
// shell keeps its own language store (src/lib/i18n).
export { routing };

export const { Link, redirect, usePathname, useRouter, getPathname } =
  createNavigation(routing);
