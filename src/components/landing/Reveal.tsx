'use client';

import { motion, useReducedMotion } from 'framer-motion';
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
 */
export function Reveal({ children, delay = 0, y = 24, duration = 0.6, className }: RevealProps) {
  const reduceMotion = useReducedMotion();

  if (reduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}
