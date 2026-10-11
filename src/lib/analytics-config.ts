/**
 * Analytics Configuration
 * 
 * Configure your analytics providers here using environment variables.
 * Add the following to your .env.local:
 * 
 * NEXT_PUBLIC_GA_ID=G-XXXXXXXXXX
 * NEXT_PUBLIC_POSTHOG_KEY=phc_xxxxxxxxxxxxx
 * NEXT_PUBLIC_POSTHOG_HOST=https://us.i.posthog.com
 * NEXT_PUBLIC_MIXPANEL_TOKEN=xxxxxxxxxxxxxxxxxx
 */

export const analyticsConfig = {
  // Google Analytics 4
  ga: {
    enabled: !!process.env.NEXT_PUBLIC_GA_ID,
    measurementId: process.env.NEXT_PUBLIC_GA_ID || '',
  },
  
  // PostHog
  posthog: {
    enabled: !!process.env.NEXT_PUBLIC_POSTHOG_KEY,
    apiKey: process.env.NEXT_PUBLIC_POSTHOG_KEY || '',
    host: process.env.NEXT_PUBLIC_POSTHOG_HOST || 'https://us.i.posthog.com',
  },
  
  // Mixpanel
  mixpanel: {
    enabled: !!process.env.NEXT_PUBLIC_MIXPANEL_TOKEN,
    token: process.env.NEXT_PUBLIC_MIXPANEL_TOKEN || '',
  },
};

export type AnalyticsConfig = typeof analyticsConfig;