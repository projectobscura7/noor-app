import type { Metadata } from 'next';

/** The admin panel is password-gated; keep it out of search indexes. */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
