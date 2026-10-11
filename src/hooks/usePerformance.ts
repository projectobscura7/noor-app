'use client';

import { useEffect, useRef, useState, useCallback } from 'react';

interface UseInViewOptions {
  threshold?: number | number[];
  rootMargin?: string;
  triggerOnce?: boolean;
}

/**
 * Custom hook for IntersectionObserver-based scroll animations
 * Better performance than framer-motion's useInView for simple cases
 */
export function useInView(options: UseInViewOptions = {}) {
  const { threshold = 0.1, rootMargin = '0px', triggerOnce = true } = options;
  const ref = useRef<HTMLElement | null>(null);
  const [isInView, setIsInView] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsInView(true);
          if (triggerOnce) {
            observer.unobserve(element);
          }
        } else if (!triggerOnce) {
          setIsInView(false);
        }
      },
      { threshold, rootMargin }
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [threshold, rootMargin, triggerOnce]);

  return { ref, isInView };
}

/**
 * Hook for lazy loading images - only loads when in viewport
 */
export function useLazyImage(src: string, placeholder?: string) {
  const [imageSrc, setImageSrc] = useState(placeholder || '');
  const [isLoaded, setIsLoaded] = useState(false);
  const { ref, isInView } = useInView({ rootMargin: '100px', triggerOnce: true });

  useEffect(() => {
    if (!isInView) return;

    const img = new Image();
    img.src = src;
    img.onload = () => {
      setImageSrc(src);
      setIsLoaded(true);
    };
    img.onerror = () => {
      setImageSrc(placeholder || '');
      setIsLoaded(true);
    };
  }, [isInView, src, placeholder]);

  return { ref, src: imageSrc, isLoaded };
}

/**
 * Hook for scroll-based animations (parallax, reveal, etc.)
 */
export function useScrollAnimation<T extends HTMLElement = HTMLElement>() {
  const ref = useRef<T>(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const handleScroll = () => {
      const rect = element.getBoundingClientRect();
      const windowHeight = window.innerHeight;
      const elementTop = rect.top;
      const elementBottom = rect.bottom;

      // Calculate progress from 0 to 1
      const start = windowHeight * 0.8;
      const end = -element.offsetHeight * 0.2;
      const current = start - elementTop;
      const total = start - end;

      const newProgress = Math.max(0, Math.min(1, current / total));
      setProgress(newProgress);
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return { ref, progress };
}

/**
 * Hook for optimized counter animations
 * Uses requestAnimationFrame for smooth counting
 */
export function useCountUp(
  target: number,
  isInView: boolean,
  options: { duration?: number; easing?: (t: number) => number; formatter?: (n: number) => string } = {}
) {
  const { duration = 2000, easing = (t) => 1 - Math.pow(1 - t, 3), formatter = (n) => n.toLocaleString() } = options;
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!isInView) return;

    let startTime: number;
    let animationFrame: number;

    const animate = (currentTime: number) => {
      if (!startTime) startTime = currentTime;
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = easing(progress);
      const current = Math.round(eased * target);
      setCount(current);

      if (progress < 1) {
        animationFrame = requestAnimationFrame(animate);
      }
    };

    animationFrame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animationFrame);
  }, [isInView, target, duration, easing]);

  return formatter(count);
}

/**
 * Hook for detecting reduced motion preference
 */
export function useReducedMotion() {
  const [prefersReduced, setPrefersReduced] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReduced(mediaQuery.matches);
    const handler = (e: MediaQueryListEvent) => setPrefersReduced(e.matches);
    mediaQuery.addEventListener('change', handler);
    return () => mediaQuery.removeEventListener('change', handler);
  }, []);

  return prefersReduced;
}

/**
 * Hook for scroll direction detection
 */
export function useScrollDirection() {
  const [scrollDirection, setScrollDirection] = useState<'up' | 'down' | null>(null);
  const [lastScrollY, setLastScrollY] = useState(0);

  useEffect(() => {
    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      if (currentScrollY > lastScrollY) {
        setScrollDirection('down');
      } else if (currentScrollY < lastScrollY) {
        setScrollDirection('up');
      }
      setLastScrollY(currentScrollY);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [lastScrollY]);

  return scrollDirection;
}

/**
 * Hook for element visibility with multiple thresholds
 */
export function useScrollReveal(thresholds: number[] = [0, 0.25, 0.5, 0.75, 1]) {
  const ref = useRef<HTMLElement>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [revealProgress, setRevealProgress] = useState(0);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true);
          setRevealProgress(entry.intersectionRatio);
        }
      },
      { threshold: thresholds }
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [thresholds]);

  return { ref, isVisible, revealProgress };
}

/**
 * Hook for staggering animations based on index
 */
export function useStaggeredAnimation(
  itemCount: number,
  baseDelay: number = 100,
  isInView: boolean = true
) {
  return Array.from({ length: itemCount }, (_, i) => ({
    index: i,
    delay: isInView ? i * baseDelay : 0,
  }));
}