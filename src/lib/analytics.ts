'use client';

import { useEffect } from 'react';
import { analyticsConfig } from '@/lib/analytics-config';
import { isSensitiveAnalyticsPath, sanitizeAnalyticsPath } from '@/lib/analytics-sanitize';

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    dataLayer: unknown[];
    posthog: {
      capture: (name: string, props?: Record<string, unknown>) => void;
      identify: (id: string, props?: Record<string, unknown>) => void;
      reset: () => void;
      init: (token: string, config?: Record<string, unknown>) => void;
      captureException?: (err: Error) => void;
    } | unknown[];
    mixpanel: {
      init: (token: string, config?: Record<string, unknown>) => void;
      track: (name: string, props?: Record<string, unknown>) => void;
      identify: (id: string) => void;
      alias: (id: string) => void;
      people: {
        set: (props: Record<string, unknown>) => void;
        set_once: (props: Record<string, unknown>) => void;
      };
    } | unknown[];
  }
}

type EventParams = Record<string, string | number | boolean | undefined>;

let isInitialized = false;

type Provider = 'ga' | 'posthog' | 'mixpanel';
const readyProviders = new Set<Provider>();
const lastSentPath = new Map<Provider, string>();
let lastPageViewPath: string | null = null;

function sendPageView(provider: Provider, path: string): void {
  if (typeof window === 'undefined' || lastSentPath.get(provider) === path) return;
  const url = `${window.location.origin}${path}`;

  if (provider === 'ga' && window.gtag) {
    window.gtag('event', 'page_view', {
      page_location: url,
      page_path: path,
      page_title: document.title,
    });
  } else if (provider === 'posthog' && window.posthog) {
    (window.posthog as { capture: (name: string, props?: Record<string, unknown>) => void })
      .capture('$pageview', { $current_url: url, $pathname: path });
  } else if (provider === 'mixpanel' && window.mixpanel) {
    (window.mixpanel as { track: (name: string, props?: Record<string, unknown>) => void })
      .track('Page View', { path, url });
  }
  lastSentPath.set(provider, path);
}

function markReady(provider: Provider): void {
  readyProviders.add(provider);
  if (lastPageViewPath) sendPageView(provider, lastPageViewPath);
}

/**
 * Track one sanitized page view. Automatic pageview capture is disabled on
 * every provider; query strings and auth/account/admin paths never reach them.
 */
export function trackPageView(pathname: string): void {
  const path = sanitizeAnalyticsPath(pathname);
  if (isSensitiveAnalyticsPath(path)) return;
  lastPageViewPath = path;
  for (const provider of readyProviders) sendPageView(provider, path);
}

/**
 * Initialize all configured analytics providers
 */
export function initAnalytics() {
  if (typeof window === 'undefined' || isInitialized) return;
  isInitialized = true;

  // Initialize Google Analytics 4
  if (analyticsConfig.ga.enabled) {
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${analyticsConfig.ga.measurementId}`;
    document.head.appendChild(script);

    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag(...args: unknown[]) {
      window.dataLayer.push(args);
    };
    window.gtag('js', new Date());
    window.gtag('config', analyticsConfig.ga.measurementId, {
      // Page views are sent explicitly by trackPageView (sanitized path only).
      send_page_view: false,
    });
    markReady('ga');
  }

  // Initialize PostHog
  if (analyticsConfig.posthog.enabled) {
    (function () {
      const script = document.createElement('script');
      script.async = true;
      script.src = `${analyticsConfig.posthog.host}/static/array.js`;
      script.onload = () => {
        window.posthog = window.posthog || [];
        (window.posthog as { init: (token: string, config?: Record<string, unknown>) => void }).init(analyticsConfig.posthog.apiKey, {
          api_host: analyticsConfig.posthog.host,
          autocapture: true,
          capture_pageview: false,
          capture_pageleave: true,
          persistence: 'localStorage',
        });
        markReady('posthog');
      };
      document.head.appendChild(script);
    })();
  }

  // Initialize Mixpanel
  if (analyticsConfig.mixpanel.enabled) {
    (function () {
      const script = document.createElement('script');
      script.async = true;
      script.src = 'https://cdn.mxpnl.com/libs/mixpanel-2-latest.min.js';
      script.onload = () => {
        window.mixpanel = window.mixpanel || [];
        (window.mixpanel as { init: (token: string, config?: Record<string, unknown>) => void }).init(analyticsConfig.mixpanel.token, {
          track_pageview: false,
          persistence: 'localStorage',
        });
        markReady('mixpanel');
      };
      document.head.appendChild(script);
    })();
  }
}

/**
 * Track an event across all enabled analytics providers
 */
export function trackEvent(eventName: string, params?: EventParams) {
  if (typeof window === 'undefined') return;

  // Google Analytics 4
  if (analyticsConfig.ga.enabled && window.gtag) {
    window.gtag('event', eventName, params);
  }

  // PostHog
  if (analyticsConfig.posthog.enabled && window.posthog) {
    (window.posthog as { capture: (name: string, props?: Record<string, unknown>) => void }).capture(eventName, params);
  }

  // Mixpanel
  if (analyticsConfig.mixpanel.enabled && window.mixpanel) {
    (window.mixpanel as { track: (name: string, props?: Record<string, unknown>) => void }).track(eventName, params);
  }

  // Console log for development
  if (process.env.NODE_ENV === 'development') {
    console.log('[Analytics]', eventName, params);
  }
}

/**
 * Identify user across all providers
 */
export function identifyUser(userId: string, traits?: Record<string, unknown>) {
  if (typeof window === 'undefined') return;

  // Defence in depth: never forward identity PII even if a caller passes it.
  const safeTraits = traits ? { ...traits } : undefined;
  if (safeTraits) {
    delete safeTraits.email;
    delete safeTraits.name;
    delete safeTraits.phone;
  }

  if (analyticsConfig.ga.enabled && window.gtag) {
    window.gtag('set', { user_id: userId });
  }

  if (analyticsConfig.posthog.enabled && window.posthog) {
    (window.posthog as { identify: (id: string, traits?: Record<string, unknown>) => void }).identify(userId, safeTraits);
  }

  if (analyticsConfig.mixpanel.enabled && window.mixpanel) {
    (window.mixpanel as { identify: (id: string) => void; people: { set: (props: Record<string, unknown>) => void } }).identify(userId);
    if (safeTraits) {
      (window.mixpanel as { people: { set: (props: Record<string, unknown>) => void } }).people.set(safeTraits);
    }
  }
}

/**
 * Reset user identity (on logout)
 */
export function resetUser() {
  if (typeof window === 'undefined') return;

  if (analyticsConfig.posthog.enabled && window.posthog) {
    (window.posthog as { reset: () => void }).reset();
  }

  if (analyticsConfig.mixpanel.enabled && window.mixpanel) {
    (window.mixpanel as { alias: (id: string) => void }).alias('');
  }
}

/**
 * Track CTA button clicks
 */
export function trackCTAClick(
  ctaType: 'get_started' | 'sign_in' | 'open_app' | 'install_app',
  location: string,
  meta?: Record<string, unknown>
) {
  trackEvent('cta_click', {
    cta_type: ctaType,
    location,
    timestamp: Date.now(),
    ...meta,
  });
}

/**
 * Track scroll depth for landing page
 */
export function trackScrollDepth(section: string, depth: number) {
  trackEvent('scroll_depth', {
    section,
    depth_percent: depth,
  });
}

/**
 * Track feature card interactions
 */
export function trackFeatureInteraction(featureName: string, action: 'hover' | 'click') {
  trackEvent('feature_interaction', {
    feature_name: featureName,
    action,
  });
}

/**
 * Track form submissions
 */
export function trackFormSubmit(
  formType: 'login' | 'register' | 'forgot_password' | 'verify_email' | 'reset_password',
  success: boolean,
  meta?: Record<string, unknown>
) {
  trackEvent('form_submit', {
    form_type: formType,
    success,
    ...meta,
  });
}

/**
 * Track authentication events
 */
export function trackAuthEvent(
  event: 'login' | 'register' | 'logout' | 'password_reset' | 'email_verify' | 'password_change' | 'account_delete',
  method: 'email' | 'google' | 'github',
  meta?: Record<string, unknown>
) {
  trackEvent('auth_event', {
    auth_event: event,
    method,
    ...meta,
  });
}

/**
 * Track app engagement
 */
export function trackAppEngagement(action: 'open' | 'close' | 'feature_used', feature?: string) {
  trackEvent('app_engagement', {
    action,
    feature,
  });
}

/**
 * Track session management events
 */
export function trackSessionEvent(action: 'created' | 'revoked' | 'revoked_all', sessionCount?: number) {
  trackEvent('session_event', {
    action,
    session_count: sessionCount,
  });
}

/**
 * Track 2FA events
 */
export function track2FAEvent(action: 'enabled' | 'disabled' | 'verified' | 'failed', method: 'totp') {
  trackEvent('2fa_event', {
    action,
    method,
  });
}

/**
 * Hook for tracking scroll depth on landing page sections
 */
export function useScrollDepthTracking(sectionName: string) {
  useEffect(() => {
    let maxDepth = 0;
    const section = document.getElementById(sectionName);
    if (!section) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const depth = Math.round(entry.intersectionRatio * 100);
          if (depth > maxDepth) {
            maxDepth = depth;
            if (depth % 25 === 0) {
              trackScrollDepth(sectionName, depth);
            }
          }
        });
      },
      {
        threshold: [0, 0.25, 0.5, 0.75, 1],
        rootMargin: '0px',
      }
    );

    observer.observe(section);
    return () => observer.disconnect();
  }, [sectionName]);
}

/**
 * Hook to initialize analytics on client side
 * Call this in your root layout or _app
 */
export function useAnalytics() {
  useEffect(() => {
    initAnalytics();
  }, []);
}

/**
 * Flush analytics events (for batch processing)
 * This is a no-op in the current implementation since events are sent immediately
 * but can be extended to support batch flushing
 */
export async function flushAnalytics(events: unknown[]): Promise<void> {
  // In a production implementation, this would batch and send events
  // For now, we just log them in development
  if (process.env.NODE_ENV === 'development') {
    console.log('[Analytics] Flushing events:', events);
  }
  // Events are already sent immediately via trackEvent, so this is a no-op
}