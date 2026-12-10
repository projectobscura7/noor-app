/**
 * Feature-flag definitions shared by server and client code.
 *
 * This module must stay free of Prisma/browser dependencies: client
 * components import it for defaults, while `feature-flags-server.ts` layers
 * the database overrides on top. A flag that is absent from the database uses
 * its shipped default, so a fresh install behaves like the shipped app.
 */

export const FEATURE_FLAGS = {
  reading_plans: {
    defaultEnabled: true,
    label: 'Reading plans',
    description: 'Home reading-plan card and its account sync.',
  },
  push_reminders: {
    defaultEnabled: true,
    label: 'Prayer reminders',
    description: 'Web Push prayer reminders: subscription API, dispatch and Settings card.',
  },
} as const satisfies Record<
  string,
  { defaultEnabled: boolean; label: string; description: string }
>;

export type FeatureFlagKey = keyof typeof FEATURE_FLAGS;

export const FEATURE_FLAG_KEYS = Object.keys(FEATURE_FLAGS) as FeatureFlagKey[];

export type FeatureFlagValues = Record<FeatureFlagKey, boolean>;

/** Shipped defaults, used until the API answers (and when it fails). */
export const DEFAULT_FEATURE_FLAGS: FeatureFlagValues = Object.fromEntries(
  FEATURE_FLAG_KEYS.map((key) => [key, FEATURE_FLAGS[key].defaultEnabled])
) as FeatureFlagValues;

export interface FeatureFlagRow {
  key: FeatureFlagKey;
  enabled: boolean;
  defaultEnabled: boolean;
  label: string;
  description: string;
}
