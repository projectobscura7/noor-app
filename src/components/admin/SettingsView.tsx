'use client';

import { useState, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  Save,
  RotateCcw,
  Loader2,
  Globe,
  Palette,
  BarChart3,
  Download,
  ToggleLeft,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Skeleton } from '@/components/ui/skeleton';
import { adminFetch } from '@/lib/admin-client';
import { toast } from 'sonner';

const COLOR_OPTIONS = [
  { label: 'Emerald', value: '#059669' },
  { label: 'Teal', value: '#0d9488' },
  { label: 'Cyan', value: '#0891b2' },
  { label: 'Amber', value: '#d97706' },
  { label: 'Rose', value: '#e11d48' },
  { label: 'Violet', value: '#7c3aed' },
  { label: 'Orange', value: '#ea580c' },
  { label: 'Stone', value: '#57534e' },
];

interface SettingsData {
  site_name: string;
  site_description: string;
  primary_color: string;
  show_install_prompt: string;
  analytics_enabled: string;
}

const DEFAULT_SETTINGS: SettingsData = {
  site_name: 'Noor',
  site_description: 'Your trusted Islamic companion — Prayer times, Quran, Dhikr, Qibla & more.',
  primary_color: '#059669',
  show_install_prompt: 'true',
  analytics_enabled: 'false',
};

const container = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.06 } },
};
const item = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.4, 0, 0.2, 1] as any } },
} as any;

interface FeatureFlagItem {
  key: string;
  enabled: boolean;
  defaultEnabled: boolean;
  label: string;
  description: string;
}

function FeatureFlagsCard() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery<{ flags: FeatureFlagItem[] }>({
    queryKey: ['admin-feature-flags'],
    queryFn: async () => {
      const res = await adminFetch('/api/admin/features');
      return res.json();
    },
  });

  const mutation = useMutation({
    mutationFn: async ({ key, enabled }: { key: string; enabled: boolean }) => {
      const res = await adminFetch('/api/admin/features', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, enabled }),
      });
      return (await res.json()) as { flags: FeatureFlagItem[] };
    },
    onSuccess: (body) => {
      queryClient.setQueryData(['admin-feature-flags'], body);
      queryClient.invalidateQueries({ queryKey: ['feature-flags'] });
      toast.success('Feature flag updated');
    },
    onError: () => toast.error('Could not update the feature flag'),
  });

  return (
    <Card>
      <CardHeader className="pb-4">
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <ToggleLeft className="w-4 h-4 text-emerald-600" />
          Feature Flags
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-xs text-stone-400">
          Kill switches take effect on the server within 30 seconds and in open apps on their
          next load.
        </p>
        {isLoading || !data ? (
          <Skeleton className="h-20 w-full" />
        ) : (
          data.flags.map((flag, index) => (
            <div key={flag.key}>
              {index > 0 && (
                <div className="mb-4 border-t border-stone-100 dark:border-stone-800" />
              )}
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <Label className="text-sm font-medium text-stone-700 dark:text-stone-300">
                    {flag.label}
                    {flag.enabled !== flag.defaultEnabled && (
                      <span className="ms-2 text-[10px] uppercase tracking-wide text-amber-600 dark:text-amber-400">
                        overridden
                      </span>
                    )}
                  </Label>
                  <p className="text-xs text-stone-400">{flag.description}</p>
                </div>
                <Switch
                  checked={flag.enabled}
                  disabled={mutation.isPending}
                  onCheckedChange={(checked) =>
                    mutation.mutate({ key: flag.key, enabled: checked })
                  }
                  aria-label={flag.label}
                />
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}

export default function SettingsView() {
  const queryClient = useQueryClient();

  const { data: settings, isLoading, isError, refetch } = useQuery<SettingsData>({
    queryKey: ['admin-settings'],
    queryFn: async () => {
      const res = await adminFetch('/api/admin/settings');
      return res.json();
    },
  });

  // Use query data directly as source of truth, fall back to defaults
  const currentSettings = settings ?? DEFAULT_SETTINGS;
  const [draft, setDraft] = useState<SettingsData | null>(null);
  const [hasChanges, setHasChanges] = useState(false);
  const form = draft ?? currentSettings;

  const handleChange = useCallback((key: keyof SettingsData, value: string) => {
    setDraft((prev) => ({ ...(prev ?? currentSettings), [key]: value }));
    setHasChanges(true);
  }, [currentSettings]);

  const saveMutation = useMutation({
    mutationFn: async (data: SettingsData) => {
      // Never save from the built-in defaults: a failed GET leaves `settings`
      // undefined and the form would PUT the defaults over stored values.
      if (!settings) throw new Error('Settings have not loaded yet');
      const res = await adminFetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const result = await res.json();
      if (result?.persisted === false) {
        throw new Error('Database not available — settings were not saved');
      }
      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-settings'] });
      setDraft(null);
      setHasChanges(false);
      toast.success('Settings saved');
    },
    onError: () => {
      toast.error('Failed to save settings');
    },
  });

  const handleSave = useCallback(() => {
    saveMutation.mutate(form);
  }, [form, saveMutation]);

  const handleReset = useCallback(() => {
    setDraft(null);
    setHasChanges(false);
    toast.info('Settings reset to saved values');
  }, []);

  if (isLoading) {
    return (
      <div className="space-y-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="p-5 space-y-4">
              <Skeleton className="h-5 w-36" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-20 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (isError || (!isLoading && !settings)) {
    return (
      <div className="rounded-2xl border border-red-200 dark:border-red-900/40 bg-red-50 dark:bg-red-950/20 p-8 text-center">
        <h2 className="text-lg font-semibold text-stone-900 dark:text-white mb-1">Failed to load settings</h2>
        <p className="text-sm text-stone-500 dark:text-stone-400 mb-4">
          Editing is disabled so the built-in defaults can never overwrite your saved settings.
        </p>
        <Button variant="outline" onClick={() => void refetch()}>Retry</Button>
      </div>
    );
  }

  return (
    <motion.div variants={container} initial="hidden" animate="show" className="space-y-5">
      {/* General Settings */}
      <motion.div variants={item}>
        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Globe className="w-4 h-4 text-emerald-600" />
              General
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="site_name" className="text-xs font-medium text-stone-600 dark:text-stone-400 uppercase tracking-wider">
                Site Name
              </Label>
              <Input
                id="site_name"
                value={form.site_name}
                onChange={(e) => handleChange('site_name', e.target.value)}
                className="bg-stone-50 dark:bg-stone-800/50 border-stone-200 dark:border-stone-700 focus:border-emerald-500"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="site_description" className="text-xs font-medium text-stone-600 dark:text-stone-400 uppercase tracking-wider">
                Site Description
              </Label>
              <Textarea
                id="site_description"
                value={form.site_description}
                onChange={(e) => handleChange('site_description', e.target.value)}
                className="min-h-[80px] bg-stone-50 dark:bg-stone-800/50 border-stone-200 dark:border-stone-700 focus:border-emerald-500 resize-y"
              />
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Appearance */}
      <motion.div variants={item}>
        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Palette className="w-4 h-4 text-emerald-600" />
              Appearance
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-stone-600 dark:text-stone-400 uppercase tracking-wider">
                Primary Color
              </Label>
              <div className="flex flex-wrap gap-2 mt-2">
                {COLOR_OPTIONS.map((color) => (
                  <button
                    key={color.value}
                    onClick={() => handleChange('primary_color', color.value)}
                    className={`w-9 h-9 rounded-xl border-2 transition-all duration-200 hover:scale-110 ${
                      form.primary_color === color.value
                        ? 'border-stone-900 dark:border-white ring-2 ring-offset-2 ring-offset-white dark:ring-offset-stone-900 ring-stone-900 dark:ring-white scale-110'
                        : 'border-transparent'
                    }`}
                    style={{ backgroundColor: color.value }}
                    title={color.label}
                  />
                ))}
              </div>
              <div className="flex items-center gap-2 mt-3">
                <Label htmlFor="custom_color" className="text-xs text-stone-500 dark:text-stone-400">
                  Custom:
                </Label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    id="custom_color"
                    value={form.primary_color}
                    onChange={(e) => handleChange('primary_color', e.target.value)}
                    className="w-8 h-8 rounded-lg border border-stone-200 dark:border-stone-700 cursor-pointer"
                  />
                  <Input
                    value={form.primary_color}
                    onChange={(e) => handleChange('primary_color', e.target.value)}
                    aria-label="Custom primary colour (hex)"
                    className="w-28 h-8 text-xs font-mono bg-stone-50 dark:bg-stone-800/50 border-stone-200 dark:border-stone-700"
                  />
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Features */}
      <motion.div variants={item}>
        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-emerald-600" />
              Features
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label className="text-sm font-medium text-stone-700 dark:text-stone-300">
                  Install Prompt
                </Label>
                <p className="text-xs text-stone-400">Show the PWA install prompt to users</p>
              </div>
              <Switch
                checked={form.show_install_prompt === 'true'}
                aria-label="Install prompt"
                onCheckedChange={(checked) =>
                  handleChange('show_install_prompt', checked ? 'true' : 'false')
                }
              />
            </div>
            <div className="border-t border-stone-100 dark:border-stone-800" />
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label className="text-sm font-medium text-stone-700 dark:text-stone-300">
                  Analytics
                </Label>
                <p className="text-xs text-stone-400">Enable usage analytics and tracking</p>
              </div>
              <Switch
                checked={form.analytics_enabled === 'true'}
                aria-label="Analytics"
                onCheckedChange={(checked) =>
                  handleChange('analytics_enabled', checked ? 'true' : 'false')
                }
              />
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Feature flags */}
      <motion.div variants={item}>
        <FeatureFlagsCard />
      </motion.div>

      {/* Actions */}
      <motion.div variants={item} className="flex items-center gap-2 pt-1">
        <Button
          onClick={handleSave}
          disabled={saveMutation.isPending || !hasChanges}
          className="bg-emerald-700 hover:bg-emerald-800 text-white"
        >
          {saveMutation.isPending ? (
            <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
          ) : (
            <Save className="w-4 h-4 mr-1.5" />
          )}
          Save Settings
        </Button>
        <Button
          variant="outline"
          onClick={handleReset}
          disabled={saveMutation.isPending || !hasChanges}
        >
          <RotateCcw className="w-4 h-4 mr-1.5" />
          Reset
        </Button>
      </motion.div>
    </motion.div>
  );
}