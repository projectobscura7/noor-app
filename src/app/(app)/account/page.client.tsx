'use client';

import { useSession } from 'next-auth/react';
import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { useTheme } from 'next-themes';
import { purgeUserCaches } from '@/lib/cache-purge';
import { clearLocalUserData } from '@/lib/device-data-cleanup';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { MoonStar, Mail, Lock, User, Bell, Moon, Palette, Save, Loader2, Eye, EyeOff, Shield, Key, LogOut, Globe, Smartphone, Monitor, X, Sun, CalendarDays, KeyRound, BadgeCheck, BadgeAlert, Download } from 'lucide-react';
import { toast } from 'sonner';
import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/request';
import { useI18nStore, type Locale } from '@/lib/i18n';
import TwoFactorCard from '@/components/account/TwoFactorCard';

const APP_LANGUAGES = ['en', 'az', 'tr', 'ka', 'ru'] as const;

// Session Manager Card Component
function SessionManagerCard({ userId }: { userId: string }) {
  const t = useTranslations('account');
  const locale = useLocale();
  const [sessions, setSessions] = useState<Array<{
    id: string;
    ip: string | null;
    userAgent: string | null;
    deviceInfo: string | null;
    location: string | null;
    lastActive: string;
    expiresAt: string;
    createdAt: string;
    revokedAt: string | null;
  }>>([]);
  const [loading, setLoading] = useState(true);
  const [revoking, setRevoking] = useState<string | null>(null);
  const [revokingAll, setRevokingAll] = useState(false);
  const [currentSessionId, setCurrentSessionId] = useState<string>('');

  useEffect(() => {
    fetchSessions();
  }, [userId]);

  const fetchSessions = async () => {
    try {
      const res = await fetch('/api/auth/sessions');
      if (!res.ok) throw new Error(t('sessionsLoadFailed'));
      const data = await res.json();
      setSessions(data.sessions);

      // The server reports which session is the current one (from the JWT).
      if (data.currentSessionId) {
        setCurrentSessionId(data.currentSessionId);
      } else if (data.sessions.length > 0) {
        setCurrentSessionId(data.sessions[0].id);
      }
    } catch (err) {
      console.error('Failed to fetch sessions:', err);
      toast.error(t('sessionsLoadFailed'));
    } finally {
      setLoading(false);
    }
  };

  const handleRevoke = async (sessionId: string) => {
    setRevoking(sessionId);
    try {
      // Single-session revoke lives on the [id] route (F033).
      const res = await fetch(`/api/auth/sessions/${encodeURIComponent(sessionId)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || t('sessionRevokeFailed'));
      }
      toast.success(t('sessionRevoked'));
      fetchSessions();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('sessionRevokeFailed'));
    } finally {
      setRevoking(null);
    }
  };

  const handleRevokeAll = async () => {
    if (!confirm(t('revokeAllConfirm'))) return;
    setRevokingAll(true);
    try {
      // DELETE on the collection = revoke all others; the current session is
      // identified server-side from the JWT, no spoofable header needed.
      const res = await fetch('/api/auth/sessions', {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || t('sessionsRevokeFailed'));
      }
      toast.success(t('sessionsRevoked'));
      fetchSessions();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('sessionsRevokeFailed'));
    } finally {
      setRevokingAll(false);
    }
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleString(locale, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getDeviceIcon = (deviceInfo: string | null) => {
    if (!deviceInfo) return <Monitor className="w-5 h-5" />;
    const info = deviceInfo.toLowerCase();
    if (info.includes('mobile')) return <Smartphone className="w-5 h-5" />;
    if (info.includes('tablet') || info.includes('ipad')) return <Monitor className="w-5 h-5" />;
    return <Monitor className="w-5 h-5" />;
  };

  if (loading) {
    return (
      <Card className="bg-card/70 border-border backdrop-blur-sm">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Shield className="w-5 h-5" />
            {t('sessions')}
          </CardTitle>
          <CardDescription>{t('manageSessions')}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {[1, 2, 3].map(i => (
              <div key={i} className="flex items-center gap-4 p-4 bg-muted/40 rounded-lg animate-pulse">
                <div className="w-10 h-10 rounded-lg bg-muted" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-3/4 bg-muted rounded" />
                  <div className="h-3 w-1/2 bg-muted rounded" />
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  const activeSessions = sessions.filter(s => !s.revokedAt);
  const revokedSessions = sessions.filter(s => s.revokedAt);

  return (
    <Card className="bg-card/70 border-border backdrop-blur-sm">
      <CardHeader>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">
              <Shield className="w-5 h-5" />
              {t('sessions')}
            </CardTitle>
            <CardDescription>{t('manageSessions')}</CardDescription>
          </div>
          {activeSessions.length > 1 && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleRevokeAll}
              disabled={revokingAll}
              className="gap-2"
            >
              {revokingAll ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogOut className="w-4 h-4" />}
              {t('revokeAllOthers')}
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {activeSessions.length === 0 ? (
          <p className="text-muted-foreground text-center py-4">{t('noActiveSessions')}</p>
        ) : (
          <div className="space-y-3">
            {activeSessions.map((session) => (
              <div
                key={session.id}
                className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-4 bg-muted/40 rounded-lg border ${
                  session.id === currentSessionId ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-border'
                }`}
              >
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-lg bg-emerald-500/10 dark:bg-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                    {getDeviceIcon(session.deviceInfo)}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-medium text-foreground">{session.deviceInfo || t('unknownDevice')}</p>
                      {session.id === currentSessionId && (
                        <span className="px-2 py-0.5 text-xs bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 rounded-full">{t('current')}</span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                      <Globe className="w-3 h-3" />
                      {session.ip && session.ip !== 'oauth' ? session.ip : t('oauthLogin')}
                      {session.location && ` · ${session.location}`}
                    </p>
                    <p className="text-xs text-muted-foreground/80">
                      {t('lastActive')}: {formatDate(session.lastActive)}
                      {session.createdAt && ` · ${t('created')}: ${formatDate(session.createdAt)}`}
                    </p>
                  </div>
                </div>
                {session.id !== currentSessionId && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleRevoke(session.id)}
                    disabled={revoking === session.id}
                    className="text-red-600 dark:text-red-400 hover:text-red-700 dark:text-red-300 hover:bg-red-500/10"
                  >
                    {revoking === session.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <LogOut className="w-4 h-4" />
                    )}
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}

        {revokedSessions.length > 0 && (
          <details className="mt-6">
            <summary className="text-muted-foreground text-sm cursor-pointer flex items-center gap-2">
              <X className="w-4 h-4" />
              {t('revokedSessions', { count: revokedSessions.length })}
            </summary>
            <div className="mt-3 space-y-2 max-h-48 overflow-y-auto">
              {revokedSessions.slice(0, 10).map((session) => (
                <div key={session.id} className="flex items-center justify-between p-3 bg-muted/40 rounded-lg border border-border opacity-50">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-muted flex items-center justify-center">
                      <X className="w-4 h-4 text-muted-foreground/70" />
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">{session.deviceInfo || t('unknownDevice')}</p>
                      <p className="text-xs text-muted-foreground/80">{t('revoked')}: {formatDate(session.revokedAt!)}</p>
                    </div>
                  </div>
                </div>
              ))}
              {revokedSessions.length > 10 && (
                <p className="text-xs text-muted-foreground/80 text-center py-2">{t('moreRevoked', { count: revokedSessions.length - 10 })}</p>
              )}
            </div>
          </details>
        )}
      </CardContent>
    </Card>
  );
}

const TABS = [
  { id: 'profile', labelKey: 'profile', icon: User },
  { id: 'preferences', labelKey: 'preferences', icon: Palette },
  { id: 'security', labelKey: 'security', icon: Shield },
] as const;

type TabId = 'profile' | 'preferences' | 'security';

interface AccountPageClientProps {
  initialSession: {
    user: {
      id: string;
      name?: string | null | undefined;
      email: string;
      image?: string | null | undefined;
      emailVerified?: Date | null | undefined;
      provider?: string | null | undefined;
      createdAt?: Date | null | undefined;
    } | null;
  } | null;
}

export default function AccountPageClient({ initialSession }: AccountPageClientProps) {
  const { data: session, update, status } = useSession();
  const searchParams = useSearchParams();
  const t = useTranslations('account');
  const ta = useTranslations('auth.register');
  const tAuth = useTranslations('auth');
  const tc = useTranslations('common');
  const locale = useLocale();
  const [activeTab, setActiveTab] = useState<TabId>('profile');
  const [isSaving, setIsSaving] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [mounted, setMounted] = useState(false);

  // NOTE: every hook must be declared BEFORE any early return. Declaring hooks
  // after `if (...) return ...` changes the hook count between renders and
  // crashes React with "Rendered more hooks than during the previous render".

  // Use initialSession during SSR, then switch to useSession after hydration
  const user = session?.user ?? initialSession?.user ?? null;

  const [profile, setProfile] = useState({
    name: initialSession?.user?.name ?? '',
    email: initialSession?.user?.email ?? '',
  });
  const profileSeeded = useRef(false);

  const { theme, setTheme } = useTheme();

  const [preferences, setPreferences] = useState({
    theme: 'system' as 'light' | 'dark' | 'system',
    emailNotifications: true,
    prayerNotifications: true,
    language: 'en',
  });

  const [security, setSecurity] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
    showCurrent: false,
    showNew: false,
    showConfirm: false,
  });

  useEffect(() => {
    setMounted(true);
    const tab = searchParams.get('tab') as TabId | null;
    if (tab && ['profile', 'preferences', 'security'].includes(tab)) {
      setActiveTab(tab);
    }
  }, [searchParams]);

  // Seed the profile form once the live session arrives (SSR may not have it)
  useEffect(() => {
    if (!user || profileSeeded.current) return;
    profileSeeded.current = true;
    setProfile({ name: user.name ?? '', email: user.email ?? '' });
  }, [user]);

  // Prefill preferences from the account row. Without this, saving any
  // preference overwrote every stored value with the defaults shown here.
  const preferencesSeeded = useRef(false);
  useEffect(() => {
    if (!user || preferencesSeeded.current) return;
    preferencesSeeded.current = true;
    const stored = (user as { preferences?: Record<string, unknown> | null }).preferences;
    if (!stored) return;
    setPreferences((prev) => ({
      theme:
        stored.theme === 'light' || stored.theme === 'dark' || stored.theme === 'system'
          ? stored.theme
          : prev.theme,
      emailNotifications:
        typeof stored.emailNotifications === 'boolean' ? stored.emailNotifications : prev.emailNotifications,
      prayerNotifications:
        typeof stored.prayerNotifications === 'boolean' ? stored.prayerNotifications : prev.prayerNotifications,
      language:
        typeof stored.language === 'string' && (APP_LANGUAGES as readonly string[]).includes(stored.language)
          ? stored.language
          : prev.language,
    }));
  }, [user]);

  // Sync theme preference changes to next-themes. The first run is skipped so
  // mounting this page never overwrites the user's persisted theme.
  const themeSyncReady = useRef(false);
  useEffect(() => {
    if (!themeSyncReady.current) {
      themeSyncReady.current = true;
      return;
    }
    setTheme(preferences.theme);
  }, [preferences.theme, setTheme]);

  // Credentials accounts store `provider = null` (register + seed); OAuth
  // accounts store 'google' | 'github'. Without the null check, every
  // password account was rendered as social-only and lost the Change
  // Password / Sessions / Two-Factor cards.
  const hasPassword =
    user?.provider === undefined || user?.provider === null || user?.provider === 'credentials';

  if (!mounted || status === 'loading') {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-muted-foreground">{t('signInRequired')}</p>
      </div>
    );
  }

  const initials = user?.name
    ?.split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2) ?? user?.email?.[0]?.toUpperCase() ?? 'U';

  const handleProfileSave = async () => {
    setIsSaving(true);
    try {
      const res = await fetch('/api/auth/user', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: profile.name }),
      });
      if (!res.ok) throw new Error(t('profileUpdateFailed'));
      await update({ name: profile.name });
      toast.success(t('profileUpdated'));
    } catch {
      toast.error(t('profileUpdateFailed'));
    } finally {
      setIsSaving(false);
    }
  };

  const handlePreferencesSave = async () => {
    setIsSaving(true);
    try {
      const res = await fetch('/api/auth/user', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preferences }),
      });
      if (!res.ok) throw new Error(t('preferencesSaveFailed'));
      // Refresh the JWT so a reload/other tab sees the stored preferences.
      await update({ preferences });
      // The app shell keeps its own language store; apply the choice for the
      // next in-app visit instead of leaving the selector inert.
      if ((APP_LANGUAGES as readonly string[]).includes(preferences.language)) {
        useI18nStore.getState().setLocale(preferences.language as Locale);
      }
      toast.success(t('preferencesSaved'));
    } catch {
      toast.error(t('preferencesSaveFailed'));
    } finally {
      setIsSaving(false);
    }
  };

  const handlePasswordChange = async () => {
    if (!hasPassword) {
      toast.error(t('socialPassword'));
      return;
    }
    if (security.newPassword !== security.confirmPassword) {
      toast.error(ta('passwordsMismatch'));
      return;
    }
    if (security.newPassword.length < 8) {
      toast.error(ta('weakPassword'));
      return;
    }
    setIsSaving(true);
    try {
      const res = await fetch('/api/auth/user', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword: security.currentPassword,
          newPassword: security.newPassword,
        }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to change password');
      }
      setSecurity({ ...security, currentPassword: '', newPassword: '', confirmPassword: '' });
      toast.success(t('passwordChanged'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('passwordChangeFailed'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!confirm(t('deleteAccountConfirm'))) return;
    setIsSaving(true);
    try {
      const res = await fetch('/api/auth/user', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: hasPassword ? security.currentPassword : undefined,
          confirm: true,
        }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || t('accountDeleteFailed'));
      }
      toast.success(t('accountDeleted'));
      // Remove cached API responses/pages for the deleted account and wipe the
      // device copy of personal data (bookmarks, logs, notes, zakat form…).
      // A full navigation drops the in-memory stores so nothing re-persists.
      await purgeUserCaches();
      clearLocalUserData();
      window.location.assign('/');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('accountDeleteFailed'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleExportData = async () => {
    setIsExporting(true);
    try {
      const res = await fetch('/api/auth/user/export');
      if (!res.ok) throw new Error(t('exportDataFailed'));
      const blob = await res.blob();
      const disposition = res.headers.get('content-disposition') || '';
      const match = /filename="([^"]+)"/.exec(disposition);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = match?.[1] || 'noor-data-export.json';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success(t('exportDataSuccess'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('exportDataFailed'));
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* User Header */}
      <Card className="bg-card/70 border-border backdrop-blur-sm">
        <CardContent className="pt-6">
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
            <Avatar className="h-24 w-24">
              <AvatarImage src={user?.image ?? undefined} alt={user?.name ?? 'User'} />
              <AvatarFallback className="bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-2xl font-bold">
                {initials}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 text-center sm:text-start">
              <h1 className="text-2xl font-bold bg-gradient-to-r from-amber-700 dark:from-[#D4A574] to-amber-500 dark:to-[#F5DEB3] bg-clip-text text-transparent">
                {user?.name ?? 'User'}
              </h1>
              <p className="text-muted-foreground mt-1">{user?.email}</p>
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mt-3">
                {user?.emailVerified && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs bg-emerald-500/10 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 rounded-full border border-emerald-500/30">
                    <BadgeCheck className="w-3.5 h-3.5" />
                    {t('emailVerified')}
                  </span>
                )}
                {user?.provider && user.provider !== 'credentials' && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs bg-emerald-500/10 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 rounded-full border border-emerald-500/30">
                    <KeyRound className="w-3.5 h-3.5" />
                    {t('accountBadge', {
                      provider:
                        user.provider.charAt(0).toUpperCase() + user.provider.slice(1),
                    })}
                  </span>
                )}
                <span className="px-2.5 py-1 text-xs bg-muted text-foreground/80 rounded-full border border-border">
                  {t('member')}
                </span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Quick stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-border bg-card/70 backdrop-blur-sm p-4 flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-emerald-500/10 dark:bg-emerald-500/15 flex items-center justify-center shrink-0">
            <CalendarDays className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="min-w-0">
            <p className="text-base font-semibold text-foreground leading-tight truncate">
              {user?.createdAt ? new Date(user.createdAt).toLocaleDateString(locale, { month: 'short', year: 'numeric' }) : '—'}
            </p>
            <p className="text-xs text-muted-foreground">{t('memberSince')}</p>
          </div>
        </div>
        <div className="rounded-2xl border border-border bg-card/70 backdrop-blur-sm p-4 flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-amber-500/10 dark:bg-amber-500/15 flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="min-w-0">
            <p className="text-base font-semibold text-foreground leading-tight truncate">
              {user?.provider && user.provider !== 'credentials'
                ? user.provider.charAt(0).toUpperCase() + user.provider.slice(1)
                : t('emailPassword')}
            </p>
            <p className="text-xs text-muted-foreground">{t('signInMethod')}</p>
          </div>
        </div>
        <div className="rounded-2xl border border-border bg-card/70 backdrop-blur-sm p-4 flex items-center gap-3">
          <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${user?.emailVerified ? 'bg-emerald-500/10 dark:bg-emerald-500/15' : 'bg-red-500/10 dark:bg-red-500/15'}`}>
            {user?.emailVerified
              ? <BadgeCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              : <BadgeAlert className="w-5 h-5 text-red-600 dark:text-red-400" />}
          </div>
          <div className="min-w-0">
            <p className={`text-base font-semibold leading-tight truncate ${user?.emailVerified ? 'text-foreground' : 'text-red-700 dark:text-red-300'}`}>
              {user?.emailVerified ? t('verified') : t('unverified')}
            </p>
            <p className="text-xs text-muted-foreground">{t('emailStatus')}</p>
          </div>
        </div>
      </div>

      {/* Sidebar nav (left) + active section content (right).
          Tabs are route links, so this is a plain nav with aria-current —
          no Radix Tabs context needed. */}
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <nav
          aria-label={t('title')}
          className="flex shrink-0 flex-row gap-1 overflow-x-auto rounded-2xl border border-border bg-muted/40 p-1.5 lg:w-56 lg:flex-col lg:overflow-visible lg:p-2"
        >
          {TABS.map(({ id, labelKey, icon: Icon }) => (
            <Link
              key={id}
              href={{ pathname: '/account', query: { tab: id } }}
              aria-current={activeTab === id ? 'page' : undefined}
              className={`flex items-center gap-3 whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-medium transition-colors ${
                activeTab === id
                  ? 'bg-emerald-600 text-foreground shadow-sm'
                  : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{t(labelKey)}</span>
            </Link>
          ))}
        </nav>

        <div className="min-w-0 flex-1 space-y-6">
      {activeTab === 'profile' && (
        <motion.div className="space-y-6 animate-in fade-in-0 zoom-in-95 duration-200">
          <Card className="bg-card/70 border-border backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="text-lg">{t('profile')}</CardTitle>
              <CardDescription>{t('profileDescription')}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name">{t('name')}</Label>
                <Input
                  id="name"
                  value={profile.name}
                  onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                  disabled={isSaving}
                  className="bg-muted/40 border-border"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">{t('email')}</Label>
                <Input
                  id="email"
                  type="email"
                  value={profile.email}
                  disabled
                  className="bg-muted/40 border-border cursor-not-allowed"
                />
                <p className="text-xs text-muted-foreground/80">{t('emailLocked')}</p>
              </div>
              <Button onClick={handleProfileSave} disabled={isSaving} className="w-full sm:w-auto">
                {isSaving ? <Loader2 className="w-4 h-4 me-2 animate-spin" /> : <Save className="w-4 h-4 me-2" />}{t('saveChanges')}
              </Button>
            </CardContent>
          </Card>

          {/* Connected Accounts */}
          <Card className="bg-card/70 border-border backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="text-lg">{t('connectedAccounts')}</CardTitle>
              <CardDescription>{t('connectedAccountsDescription')}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between p-4 bg-muted/40 rounded-lg border border-border">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-emerald-500/10 dark:bg-emerald-500/20 flex items-center justify-center">
                    <MoonStar className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <div>
                    <p className="font-medium">{t('emailPassword')}</p>
                    <p className="text-xs text-muted-foreground">{t('primaryAuthentication')}</p>
                  </div>
                </div>
                <span className="px-2 py-1 text-xs bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 rounded-full">{t('active')}</span>
              </div>
              {user?.provider && user.provider !== 'credentials' && (
                <div className="flex items-center justify-between p-4 bg-muted/40 rounded-lg border border-border">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-emerald-500/10 dark:bg-emerald-500/20 flex items-center justify-center">
                      {user.provider === 'google' ? (
                        <svg className="w-5 h-5" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
                      ) : (
                        <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M12 0C5.374 0 0 5.373 0 12c0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23A11.509 11.509 0 0112 5.803c1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576C20.566 21.797 24 17.3 24 12c0-6.627-5.373-12-12-12z"/></svg>
                      )}
                    </div>
                    <div>
                      <p className="font-medium">{user.provider.charAt(0).toUpperCase() + user.provider.slice(1)}</p>
                      <p className="text-xs text-muted-foreground">{t('connected')}</p>
                    </div>
                  </div>
                  <span className="px-2 py-1 text-xs bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 rounded-full">{t('linked')}</span>
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>
      )}

      {activeTab === 'preferences' && (
        <motion.div className="space-y-6 animate-in fade-in-0 zoom-in-95 duration-200">
          <Card className="bg-card/70 border-border backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="text-lg">{t('appearance')}</CardTitle>
              <CardDescription>{t('appearanceDescription')}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>{tc('theme')}</Label>
                <div className="grid grid-cols-3 gap-3">
                  {(['light', 'dark', 'system'] as const).map((themeValue) => (
                    <button
                      key={themeValue}
                      onClick={() => {
                        setPreferences({ ...preferences, theme: themeValue });
                        setTheme(themeValue);
                      }}
                      className={`p-4 rounded-lg border-2 transition-all ${
                        preferences.theme === themeValue
                          ? 'border-emerald-500 bg-emerald-500/10'
                          : 'border-border hover:border-border'
                      }`}
                    >
                      <span>
                        {themeValue === 'light'
                          ? t('themeLight')
                          : themeValue === 'dark'
                            ? t('themeDark')
                            : t('themeSystem')}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <Label>{t('language')}</Label>
                <select
                  value={preferences.language}
                  onChange={(e) => setPreferences({ ...preferences, language: e.target.value })}
                  className="w-full bg-muted/40 border-border rounded-lg px-4 py-2 text-foreground focus:border-emerald-500/50 focus:outline-none [&>option]:bg-white [&>option]:text-zinc-900"
                >
                  {/* App languages: az/tr/ka/en/ru (the website adds Arabic). */}
                  <option value="en">English</option>
                  <option value="az">Azərbaycan</option>
                  <option value="tr">Türkçe</option>
                  <option value="ka">ქართული</option>
                  <option value="ru">Русский</option>
                </select>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card/70 border-border backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="text-lg">{t('notifications')}</CardTitle>
              <CardDescription>{t('notificationsDescription')}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <label className="flex items-center justify-between cursor-pointer">
                <div>
                  <p className="font-medium">{t('emailNotifications')}</p>
                  <p className="text-sm text-muted-foreground">{t('emailNotificationsDescription')}</p>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.emailNotifications}
                  onChange={(e) => setPreferences({ ...preferences, emailNotifications: e.target.checked })}
                  className="w-5 h-5 rounded border-border bg-muted/40 text-emerald-500 focus:ring-emerald-500"
                />
              </label>
              <Separator className="border-border" />
              <label className="flex items-center justify-between cursor-pointer">
                <div>
                  <p className="font-medium">{t('prayerNotifications')}</p>
                  <p className="text-sm text-muted-foreground">{t('prayerNotificationsDescription')}</p>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.prayerNotifications}
                  onChange={(e) => setPreferences({ ...preferences, prayerNotifications: e.target.checked })}
                  className="w-5 h-5 rounded border-border bg-muted/40 text-emerald-500 focus:ring-emerald-500"
                />
              </label>
            </CardContent>
          </Card>

          <Button onClick={handlePreferencesSave} disabled={isSaving} className="w-full sm:w-auto">
            {isSaving ? <Loader2 className="w-4 h-4 me-2 animate-spin" /> : <Save className="w-4 h-4 me-2" />}{t('savePreferences')}
          </Button>
        </motion.div>
      )}

      {activeTab === 'security' && (
        <motion.div className="space-y-6 animate-in fade-in-0 zoom-in-95 duration-200">
          {hasPassword ? (
            <>
              <Card className="bg-card/70 border-border backdrop-blur-sm">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Key className="w-5 h-5" />
                    {t('changePassword')}
                  </CardTitle>
                  <CardDescription>{t('updatePasswordDescription')}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="currentPassword">{t('currentPassword')}</Label>
                    <div className="relative">
                      <Input
                        id="currentPassword"
                        type={security.showCurrent ? 'text' : 'password'}
                        value={security.currentPassword}
                        onChange={(e) => setSecurity({ ...security, currentPassword: e.target.value })}
                        placeholder={t('enterCurrentPassword')}
                        className="bg-muted/40 border-border pe-10"
                      />
                      <button
                        type="button"
                        onClick={() => setSecurity({ ...security, showCurrent: !security.showCurrent })}
                        aria-label={security.showCurrent ? tAuth('hidePassword') : tAuth('showPassword')}
                        className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground/70 hover:text-muted-foreground"
                      >
                        {security.showCurrent ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                      </button>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="newPassword">{t('newPassword')}</Label>
                    <div className="relative">
                      <Input
                        id="newPassword"
                        type={security.showNew ? 'text' : 'password'}
                        value={security.newPassword}
                        onChange={(e) => setSecurity({ ...security, newPassword: e.target.value })}
                        placeholder={ta('passwordHint')}
                        className="bg-muted/40 border-border pe-10"
                      />
                      <button
                        type="button"
                        onClick={() => setSecurity({ ...security, showNew: !security.showNew })}
                        aria-label={security.showNew ? tAuth('hidePassword') : tAuth('showPassword')}
                        className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground/70 hover:text-muted-foreground"
                      >
                        {security.showNew ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                      </button>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="confirmPassword">{t('confirmNewPassword')}</Label>
                    <div className="relative">
                      <Input
                        id="confirmPassword"
                        type={security.showConfirm ? 'text' : 'password'}
                        value={security.confirmPassword}
                        onChange={(e) => setSecurity({ ...security, confirmPassword: e.target.value })}
                        placeholder={t('confirmNewPassword')}
                        className="bg-muted/40 border-border pe-10"
                      />
                      <button
                        type="button"
                        onClick={() => setSecurity({ ...security, showConfirm: !security.showConfirm })}
                        aria-label={security.showConfirm ? tAuth('hidePassword') : tAuth('showPassword')}
                        className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground/70 hover:text-muted-foreground"
                      >
                        {security.showConfirm ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                      </button>
                    </div>
                  </div>
                  <Button onClick={handlePasswordChange} disabled={isSaving} className="w-full sm:w-auto">
                    {isSaving ? <Loader2 className="w-4 h-4 me-2 animate-spin" /> : <Key className="w-4 h-4 me-2" />}{t('changePassword')}
                  </Button>
                </CardContent>
              </Card>

              <SessionManagerCard userId={user.id} />

              <TwoFactorCard />
            </>
          ) : (
            <Card className="bg-card/70 border-border backdrop-blur-sm">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Shield className="w-5 h-5" />
                  {t('security')}
                </CardTitle>
                <CardDescription>{t('socialSecurity')}</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground text-sm">{t('socialSecurityBody', { provider: user?.provider ?? '' })}</p>
              </CardContent>
            </Card>
          )}

          {/* Data export */}
          <Card className="bg-card/70 border-border backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Download className="w-5 h-5" />
                {t('exportData')}
              </CardTitle>
              <CardDescription>{t('exportDataDescription')}</CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                variant="outline"
                onClick={handleExportData}
                disabled={isExporting}
                className="w-full sm:w-auto"
              >
                {isExporting ? <Loader2 className="w-4 h-4 me-2 animate-spin" /> : <Download className="w-4 h-4 me-2" />}
                {isExporting ? t('exportDataPreparing') : t('exportDataButton')}
              </Button>
            </CardContent>
          </Card>

          {/* Danger Zone */}
          <Card className="bg-muted/40 border-red-500/20 backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="text-lg text-red-600 dark:text-red-400 flex items-center gap-2">
                <Shield className="w-5 h-5" />
                {t('dangerZone')}
              </CardTitle>
              <CardDescription>{t('dangerZoneDescription')}</CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                variant="destructive"
                onClick={handleDeleteAccount}
                disabled={isSaving}
                className="w-full sm:w-auto bg-red-600/20 border-red-500/30 hover:bg-red-600/30"
              >
                {isSaving ? <Loader2 className="w-4 h-4 me-2 animate-spin" /> : <Shield className="w-4 h-4 me-2" />}{t('deleteAccount')}
              </Button>
            </CardContent>
          </Card>
        </motion.div>
      )}
        </div>
      </div>
    </div>
  );
}