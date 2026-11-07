'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';

interface RevealProps {
  children: ReactNode;
  /** Extra delay in seconds before the reveal starts (for staggering siblings) */
  delay?: number;
  /** How far (px) the content slides up from */
  y?: number;
  duration?: number;
  className?: string;
}

/**
 * Shared scroll-reveal wrapper for landing sections.
 * Fades + slides content in once it enters the viewport.
 * Users who prefer reduced motion get the content immediately, unanimated.
 *
 * Hydration-safe: the server render and the first client render are
 * byte-identical (a plain div with the hidden inline style). The animated
 * framer-motion branch only mounts afterwards, and reduced-motion is only
 * consulted post-hydration — both of which previously caused
 * "A tree hydrated but some attributes didn't match" errors.
 */
export function Reveal({ children, delay = 0, y = 24, duration = 0.6, className }: RevealProps) {
  const reduceMotion = useReducedMotion();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const hidden = { opacity: 0, transform: `translateY(${y}px)` };

  // Server + first client render: identical markup.
  if (!mounted) {
    return <div className={className} style={hidden}>{children}</div>;
  }

  if (reduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      className={className}
      initial={hidden}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}
