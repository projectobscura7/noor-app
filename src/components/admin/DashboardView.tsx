'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  FileText,
  Image,
  LayoutGrid,
  Sparkles,
  TrendingUp,
  Activity,
  ArrowRight,
  BarChart3,
  ExternalLink,
  CheckCircle,
  AlertCircle,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useAdminStore } from '@/stores/useAdminStore';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
} from 'recharts';
import { analyticsConfig } from '@/lib/analytics-config';
import { trackEvent } from '@/lib/analytics';

interface StatsData {
  contentCount: number;
  mediaCount: number;
  sections: number;
  features: number;
  recentActivity: { id: string; action: string; target: string; timestamp: string }[];
  systemInfo: {
    appVersion: string;
    framework: string;
    database: string;
    dbAvailable: boolean;
  };
}

interface AnalyticsEvent {
  eventName: string;
  count: number;
  timestamp: string;
}

interface AnalyticsSummary {
  totalEvents: number;
  totalUsers: number;
  eventsToday: number;
  topEvents: AnalyticsEvent[];
  providerStatus: {
    ga: boolean;
    posthog: boolean;
    mixpanel: boolean;
  };
}

const container = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.08 } },
};
const item = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.4, 0, 0.2, 1] as any } },
} as any;

export default function DashboardView() {
  const setActiveSection = useAdminStore((s) => s.setActiveSection);
  const queryClient = useQueryClient();

  const { data: stats, isLoading, isError } = useQuery<StatsData>({
    queryKey: ['admin-stats'],
    queryFn: () =>
      fetch('/api/admin/stats', {
        headers: { Authorization: `Bearer ${localStorage.getItem('noor-admin-token')}` },
      }).then((r) => {
        if (!r.ok) throw new Error('Failed to load stats');
        return r.json();
      }),
    retry: false,
  });

  const { data: analytics, isLoading: analyticsLoading } = useQuery<AnalyticsSummary>({
    queryKey: ['admin-analytics-summary'],
    queryFn: async () => {
      const res = await fetch('/api/admin/analytics/summary', {
        headers: { Authorization: `Bearer ${localStorage.getItem('noor-admin-token')}` },
      });
      if (!res.ok) throw new Error('Failed to load analytics');
      return res.json();
    },
    retry: false,
    enabled: analyticsConfig.ga.enabled || analyticsConfig.posthog.enabled || analyticsConfig.mixpanel.enabled,
  });

  const testEventMutation = useMutation({
    mutationFn: async (eventName: string) => {
      trackEvent(eventName, { source: 'admin_dashboard', timestamp: Date.now() });
      return { success: true };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-analytics-summary'] });
    },
  });

  const statCards = [
    {
      title: 'Content Items',
      value: stats?.contentCount ?? 0,
      icon: FileText,
      color: 'text-emerald-600 bg-emerald-50',
      darkColor: 'dark:text-emerald-400 dark:bg-emerald-500/10',
    },
    {
      title: 'Media Files',
      value: stats?.mediaCount ?? 0,
      icon: Image,
      color: 'text-amber-600 bg-amber-50',
      darkColor: 'dark:text-amber-400 dark:bg-amber-500/10',
    },
    {
      title: 'Page Sections',
      value: stats?.sections ?? 6,
      icon: LayoutGrid,
      color: 'text-violet-600 bg-violet-50',
      darkColor: 'dark:text-violet-400 dark:bg-violet-500/10',
    },
    {
      title: 'App Features',
      value: stats?.features ?? 8,
      icon: Sparkles,
      color: 'text-rose-600 bg-rose-50',
      darkColor: 'dark:text-rose-400 dark:bg-rose-500/10',
    },
  ];

  const analyticsCards = [
    {
      title: 'Total Events',
      value: analytics?.totalEvents ?? 0,
      icon: BarChart3,
      color: 'text-blue-600 bg-blue-50',
      darkColor: 'dark:text-blue-400 dark:bg-blue-500/10',
    },
    {
      title: 'Active Users',
      value: analytics?.totalUsers ?? 0,
      icon: Activity,
      color: 'text-purple-600 bg-purple-50',
      darkColor: 'dark:text-purple-400 dark:bg-purple-500/10',
    },
    {
      title: 'Events Today',
      value: analytics?.eventsToday ?? 0,
      icon: TrendingUp,
      color: 'text-orange-600 bg-orange-50',
      darkColor: 'dark:text-orange-400 dark:bg-orange-500/10',
    },
    {
      title: 'Providers',
      value: [
        analytics?.providerStatus?.ga && 'GA4',
        analytics?.providerStatus?.posthog && 'PostHog',
        analytics?.providerStatus?.mixpanel && 'Mixpanel',
      ].filter(Boolean).length,
      icon: ExternalLink,
      color: 'text-cyan-600 bg-cyan-50',
      darkColor: 'dark:text-cyan-400 dark:bg-cyan-500/10',
    },
  ];

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i}>
              <CardContent className="p-6">
                <Skeleton className="h-10 w-10 rounded-lg mb-3" />
                <Skeleton className="h-4 w-24 mb-1" />
                <Skeleton className="h-8 w-16" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (isError || !stats) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {statCards.map((card) => {
            const Icon = card.icon;
            return (
              <Card key={card.title}>
                <CardContent className="p-5">
                  <div className={`p-2.5 rounded-xl ${card.color} ${card.darkColor}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="mt-4">
                    <p className="text-2xl font-bold text-stone-900 dark:text-white">0</p>
                    <p className="text-sm text-stone-500 dark:text-stone-400 mt-0.5">{card.title}</p>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
        <Card className="border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30">
          <CardContent className="p-4">
            <p className="text-sm text-amber-700 dark:text-amber-400">
              Running in read-only mode — database is not available on this deployment. Content editing and media uploads require a server with persistent storage.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <motion.div variants={container} initial="hidden" animate="show" className="space-y-6">
      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <motion.div key={card.title} variants={item}>
              <Card className="hover:shadow-md transition-shadow">
                <CardContent className="p-5">
                  <div className="flex items-start justify-between">
                    <div className={`p-2.5 rounded-xl ${card.color} ${card.darkColor}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <Badge variant="secondary" className="text-xs font-normal">
                      <TrendingUp className="w-3 h-3 mr-1" />
                      Live
                    </Badge>
                  </div>
                  <div className="mt-4">
                    <p className="text-2xl font-bold text-stone-900 dark:text-white">{card.value}</p>
                    <p className="text-sm text-stone-500 dark:text-stone-400 mt-0.5">{card.title}</p>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          );
        })}
      </div>

      {/* Quick Actions & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Quick Actions */}
        <motion.div variants={item}>
          <Card className="h-full">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-600" />
                Quick Actions
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {[
                { label: 'Edit Home Content', section: 'content' },
                { label: 'Upload Media', section: 'media' },
                { label: 'App Settings', section: 'settings' },
                { label: 'Preview Site', section: 'preview' },
              ].map((action) => (
                <Button
                  key={action.section}
                  variant="ghost"
                  className="w-full justify-between h-11 px-4 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                  onClick={() => setActiveSection(action.section)}
                >
                  <span>{action.label}</span>
                  <ArrowRight className="w-4 h-4 text-stone-400" />
                </Button>
              ))}
            </CardContent>
          </Card>
        </motion.div>

        {/* Recent Activity */}
        <motion.div variants={item} className="lg:col-span-2">
          <Card className="h-full">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-600" />
                Recent Activity
              </CardTitle>
            </CardHeader>
            <CardContent>
              {stats?.recentActivity && stats.recentActivity.length > 0 ? (
                <div className="space-y-3">
                  {stats.recentActivity.map((activity) => (
                    <div
                      key={activity.id}
                      className="flex items-center gap-3 p-2.5 rounded-lg bg-stone-50 dark:bg-stone-800/50"
                    >
                      <div className="w-8 h-8 rounded-full bg-emerald-100 dark:bg-emerald-500/10 flex items-center justify-center shrink-0">
                        <FileText className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-stone-800 dark:text-stone-200 truncate">
                          {activity.action} &mdash; {activity.target}
                        </p>
                        <p className="text-xs text-stone-400">
                          {new Date(activity.timestamp).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-8 text-stone-400">
                  <Activity className="w-8 h-8 mb-2 opacity-40" />
                  <p className="text-sm">No recent activity yet</p>
                  <p className="text-xs mt-1">Changes will appear here</p>
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* System Info */}
      <motion.div variants={item}>
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold">System Information</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[
                { label: 'Version', value: stats?.systemInfo?.appVersion ?? '—' },
                { label: 'Framework', value: stats?.systemInfo?.framework ?? '—' },
                { label: 'Database', value: stats?.systemInfo?.database ?? '—' },
                {
                  label: 'DB Status',
                  value: stats?.systemInfo?.dbAvailable ? 'Connected' : 'Fallback Mode',
                },
              ].map((info) => (
                <div key={info.label}>
                  <p className="text-xs text-stone-400 uppercase tracking-wider font-medium">{info.label}</p>
                  <p className="text-sm font-medium text-stone-700 dark:text-stone-300 mt-0.5">{info.value}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Analytics Dashboard */}
      {(analyticsConfig.ga.enabled || analyticsConfig.posthog.enabled || analyticsConfig.mixpanel.enabled) && (
        <motion.div variants={item}>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-emerald-600" />
                Analytics Dashboard
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Provider Status */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  { name: 'Google Analytics 4', enabled: analyticsConfig.ga.enabled, status: analytics?.providerStatus?.ga, icon: CheckCircle },
                  { name: 'PostHog', enabled: analyticsConfig.posthog.enabled, status: analytics?.providerStatus?.posthog, icon: BarChart3 },
                  { name: 'Mixpanel', enabled: analyticsConfig.mixpanel.enabled, status: analytics?.providerStatus?.mixpanel, icon: Activity },
                ].map((provider) => (
                  <div key={provider.name} className="flex items-center gap-3 p-3 rounded-lg bg-stone-50 dark:bg-stone-800/50">
                    <provider.icon className={`w-5 h-5 ${provider.enabled ? 'text-emerald-600' : 'text-stone-400'}`} />
                    <div className="flex-1">
                      <p className="text-sm font-medium text-stone-700 dark:text-stone-300">{provider.name}</p>
                      <p className="text-xs text-stone-500 dark:text-stone-400">
                        {provider.enabled ? (provider.status ? 'Connected' : 'Configured') : 'Not configured'}
                      </p>
                    </div>
                    <span className={`w-2 h-2 rounded-full ${provider.enabled && provider.status ? 'bg-emerald-500' : provider.enabled ? 'bg-amber-500' : 'bg-stone-300 dark:bg-stone-600'}`} />
                  </div>
                ))}
              </div>

              {/* Analytics Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {analyticsCards.map((card) => {
                  const Icon = card.icon;
                  return (
                    <Card key={card.title} className="hover:shadow-md transition-shadow">
                      <CardContent className="p-5">
                        <div className="flex items-start justify-between">
                          <div className={`p-2.5 rounded-xl ${card.color} ${card.darkColor}`}>
                            <Icon className="w-5 h-5" />
                          </div>
                        </div>
                        <div className="mt-4">
                          <p className="text-2xl font-bold text-stone-900 dark:text-white">{card.value}</p>
                          <p className="text-sm text-stone-500 dark:text-stone-400 mt-0.5">{card.title}</p>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>

              {/* Top Events Chart */}
              {analytics?.topEvents && analytics.topEvents.length > 0 && (
                <div className="space-y-3">
                  <h4 className="text-sm font-medium text-stone-700 dark:text-stone-300">Top Events</h4>
                  <div className="h-48">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analytics.topEvents.slice(0, 8).reverse()}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                        <XAxis dataKey="eventName" type="category" tick={{ fontSize: 11, fill: '#6b7280' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#6b7280' }} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#1f2937',
                            border: 'none',
                            borderRadius: '8px',
                            color: '#f9fafb',
                          }}
                          labelStyle={{ color: '#9ca3af' }}
                        />
                        <Bar dataKey="count" fill="#059669" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {/* Test Event Buttons */}
              <div className="flex flex-wrap gap-2 pt-2 border-t border-stone-200 dark:border-stone-700">
                <span className="text-xs text-stone-500 dark:text-stone-400 self-center mr-2">Test Events:</span>
                {['page_view', 'cta_click', 'form_submit', 'feature_interaction', 'auth_event'].map((event) => (
                  <Button
                    key={event}
                    variant="outline"
                    size="sm"
                    onClick={() => testEventMutation.mutate(event)}
                    disabled={testEventMutation.isPending}
                    className="text-xs h-8 px-3"
                  >
                    {testEventMutation.isPending ? '...' : event}
                  </Button>
                ))}
              </div>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Analytics Not Configured */}
      {!(analyticsConfig.ga.enabled || analyticsConfig.posthog.enabled || analyticsConfig.mixpanel.enabled) && (
        <motion.div variants={item}>
          <Card className="border-stone-200 dark:border-stone-700">
            <CardContent className="p-6 flex flex-col items-center justify-center text-center">
              <WifiOff className="w-12 h-12 text-stone-300 dark:text-stone-600 mb-3" />
              <h4 className="text-lg font-medium text-stone-700 dark:text-stone-300">Analytics Not Configured</h4>
              <p className="text-sm text-stone-500 dark:text-stone-400 mt-1 mb-4 max-w-md">
                Add analytics provider credentials to your environment variables to enable the analytics dashboard.
              </p>
              <div className="text-left space-y-2 text-xs font-mono text-stone-500 dark:text-stone-400 bg-stone-100 dark:bg-stone-800 p-3 rounded w-full max-w-md">
                <div>NEXT_PUBLIC_GA_ID=G-XXXXXXXXXX</div>
                <div>NEXT_PUBLIC_POSTHOG_KEY=phc_xxxxxxxxxxxxx</div>
                <div>NEXT_PUBLIC_POSTHOG_HOST=https://us.i.posthog.com</div>
                <div>NEXT_PUBLIC_MIXPANEL_TOKEN=xxxxxxxxxxxxxxxxxx</div>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      )}
    </motion.div>
  );
}