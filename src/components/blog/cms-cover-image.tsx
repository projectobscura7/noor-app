import Image from 'next/image';

/**
 * CMS cover renderer.
 *
 * Local uploads and the hosts configured in `next.config.ts` go through the
 * Next image optimizer (AVIF/WebP, responsive sizes). An admin can still paste
 * an arbitrary https URL, so unknown hosts use `unoptimized` — they render
 * through next/image's lazy-loading/sizing without failing the optimizer's
 * remotePatterns check.
 */
const ALLOWED_REMOTE_HOSTS = new Set([
  'lh3.googleusercontent.com',
  'avatars.githubusercontent.com',
]);

function isOptimizable(src: string): boolean {
  if (src.startsWith('/')) return true;
  try {
    const url = new URL(src);
    return (
      url.protocol === 'https:' &&
      (ALLOWED_REMOTE_HOSTS.has(url.hostname) ||
        url.hostname.endsWith('.supabase.co') ||
        url.hostname.endsWith('.vercel-storage.com'))
    );
  } catch {
    return false;
  }
}

interface CmsCoverImageProps {
  src: string;
  alt: string;
  className?: string;
  sizes: string;
  priority?: boolean;
}

export function CmsCoverImage({
  src,
  alt,
  className,
  sizes,
  priority = false,
}: CmsCoverImageProps) {
  if (!src) return null;

  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      className={className}
      priority={priority}
      unoptimized={!isOptimizable(src)}
    />
  );
}
