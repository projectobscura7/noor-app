'use client';

import type { ReactNode } from 'react';
import { MotionConfig } from 'framer-motion';

/**
 * Honor the OS "reduce motion" setting for every framer-motion animation.
 *
 * framer-motion animates transforms and layout regardless of the preference by
 * default; `reducedMotion="user"` disables those while keeping opacity
 * crossfades, which is the accessible behavior the roadmap requires. The
 * canvas and Reveal animations already check the media query themselves.
 */
export function MotionProvider({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
