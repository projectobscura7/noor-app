import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/api-helpers';
import { parseJsonBody } from '@/lib/read-json';
import {
  apiDatabaseUnavailable,
  apiError,
  apiErrorWithDetails,
  apiRateLimited,
} from '@/lib/api-response';
import { NO_STORE } from '@/lib/cache-headers';
import { db, isDbAvailable } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import {
  FEATURE_FLAG_KEYS,
  FEATURE_FLAGS,
  type FeatureFlagRow,
  type FeatureFlagValues,
} from '@/lib/feature-flags';
import {
  clearFeatureFlagCache,
  getFeatureFlags,
} from '@/lib/feature-flags-server';
import { createLogger } from '@/lib/logger';

const log = createLogger('admin/features');

export const maxDuration = 30;

const patchSchema = z
  .object({
    key: z.enum(['reading_plans', 'push_reminders']),
    enabled: z.boolean(),
  })
  .strict();

function rowsFor(values: FeatureFlagValues): FeatureFlagRow[] {
  return FEATURE_FLAG_KEYS.map((key) => ({
    key,
    enabled: values[key],
    defaultEnabled: FEATURE_FLAGS[key].defaultEnabled,
    label: FEATURE_FLAGS[key].label,
    description: FEATURE_FLAGS[key].description,
  }));
}

export async function GET(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  if (!(await isDbAvailable())) return apiDatabaseUnavailable();

  const values = await getFeatureFlags();
  return NextResponse.json({ flags: rowsFor(values) }, { headers: NO_STORE });
}

export async function PATCH(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  if (!(await checkRateLimit(`admin-features:${getClientIp(request)}`, { limit: 30 }))) {
    return apiRateLimited();
  }
  if (!(await isDbAvailable())) return apiDatabaseUnavailable();

  try {
    const parsed = await parseJsonBody(request, patchSchema);
    if (!parsed.success) {
      return apiErrorWithDetails(
        'Invalid request',
        parsed.error.issues.map((issue) => issue.message),
        400
      );
    }

    const { key, enabled } = parsed.data;
    await db.featureFlag.upsert({
      where: { key },
      create: { key, enabled },
      update: { enabled },
    });
    clearFeatureFlagCache();

    const values = await getFeatureFlags();
    return NextResponse.json({ flags: rowsFor(values) }, { headers: NO_STORE });
  } catch (error) {
    log.error('feature flag update failed', { error });
    return apiError('Failed to update the feature flag', 500);
  }
}
