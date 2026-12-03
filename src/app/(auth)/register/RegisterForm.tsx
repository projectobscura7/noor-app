'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Mail, Lock, User, Eye, EyeOff, AlertCircle } from 'lucide-react';
import { GoogleIcon, GitHubIcon } from '@/components/icons/brand-icons';
import { getProviders, signIn } from 'next-auth/react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Link, useRouter } from '@/i18n/request';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';
import { trackFormSubmit, trackAuthEvent } from '@/lib/analytics';
import { safeCallbackUrl } from '@/lib/safe-redirect';
import AuthLayout from '@/components/auth/AuthLayout';

export default function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const t = useTranslations('auth.register');
  const ta = useTranslations('auth');
  const callbackUrl = safeCallbackUrl(searchParams.get('callbackUrl'), '/login');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [devVerificationUrl, setDevVerificationUrl] = useState<string | null>(null);
  const [passwordStrength, setPasswordStrength] = useState(0);
  const [socialProviders, setSocialProviders] = useState({ google: false, github: false });

  // Only render OAuth buttons the server actually has credentials for.
  useEffect(() => {
    getProviders()
      .then((providers) => {
        const ids = providers ? Object.keys(providers) : [];
        setSocialProviders({ google: ids.includes('google'), github: ids.includes('github') });
      })
      .catch(() => {});
  }, []);

  const checkPasswordStrength = (pwd: string) => {
    let strength = 0;
    if (pwd.length >= 8) strength++;
    if (/[A-Z]/.test(pwd)) strength++;
    if (/[a-z]/.test(pwd)) strength++;
    if (/[0-9]/.test(pwd)) strength++;
    if (/[^A-Za-z0-9]/.test(pwd)) strength++;
    setPasswordStrength(strength);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError(t('passwordsMismatch'));
      trackFormSubmit('register', false);
      return;
    }
    if (password.length < 8) {
      setError(t('weakPassword'));
      trackFormSubmit('register', false);
      return;
    }

    setIsLoading(true);

    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password }),
      });

      const data = (await res.json()) as {
        error?: string;
        devVerificationUrl?: string;
      };

      if (!res.ok) {
        setError(data.error || t('registrationFailed'));
        trackFormSubmit('register', false);
        return;
      }

      trackFormSubmit('register', true);
      trackAuthEvent('register', 'email');

      // Email delivery is not configured locally: show the verification link
      // instead of pretending an email was sent (or attempting an unverified
      // sign-in that can only fail).
      if (data.devVerificationUrl) {
        setDevVerificationUrl(data.devVerificationUrl);
        toast.success(t('accountCreatedVerify'));
        return;
      }

      toast.success(t('accountCreatedVerify'));

      const signInRes = await signIn('credentials', {
        email,
        password,
        redirect: false,
      });

      if (signInRes?.ok) {
        router.push('/verify-email');
        router.refresh();
      } else {
        router.push('/verify-email');
      }
    } catch (err) {
      trackFormSubmit('register', false);
      setError(ta('genericError'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleSocialLogin = (provider: 'google' | 'github') => {
    trackAuthEvent('register', provider);
    signIn(provider, { callbackUrl });
  };

  const strengthKeys = [
    'strengthVeryWeak',
    'strengthWeak',
    'strengthFair',
    'strengthGood',
    'strengthStrong',
  ] as const;
  const strengthColors = ['red-500', 'orange-500', 'amber-500', 'lime-500', 'emerald-500'];

  return (
    <AuthLayout
      title={t('createAccount')}
      subtitle={t('subtitle')}
      variant="register"
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="space-y-2">
          <Label htmlFor="name" className="text-sm font-medium text-white/80">
            {t('name')}
          </Label>
          <div className="relative">
            <User className="absolute start-3 top-1/2 -translate-y-1/2 w-5 h-5 text-white/30" />
            <Input
              id="name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
              className="ps-10 bg-white/5 border-white/10 text-white placeholder-white/30 focus:ring-emerald-500/50 focus:border-emerald-500/50 h-11"
              autoComplete="name"
              disabled={isLoading}
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="email" className="text-sm font-medium text-white/80">
            {t('email')}
          </Label>
          <div className="relative">
            <Mail className="absolute start-3 top-1/2 -translate-y-1/2 w-5 h-5 text-white/30" />
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="ps-10 bg-white/5 border-white/10 text-white placeholder-white/30 focus:ring-emerald-500/50 focus:border-emerald-500/50 h-11"
              autoComplete="email"
              required
              disabled={isLoading}
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="password" className="text-sm font-medium text-white/80">
            {t('password')}
          </Label>
          <div className="relative">
            <Lock className="absolute start-3 top-1/2 -translate-y-1/2 w-5 h-5 text-white/30" />
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                checkPasswordStrength(e.target.value);
              }}
              placeholder={t('passwordHint')}
              className="ps-10 pe-10 bg-white/5 border-white/10 text-white placeholder-white/30 focus:ring-emerald-500/50 focus:border-emerald-500/50 h-11"
              autoComplete="new-password"
              required
              disabled={isLoading}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute end-3 top-1/2 -translate-y-1/2 text-white/30 hover:text-white/60 transition-colors"
              aria-label={showPassword ? ta('hidePassword') : ta('showPassword')}
            >
              {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
            </button>
          </div>
          {password && (
            <div className="mt-2">
              <div className="flex gap-1 mb-1">
                {[1, 2, 3, 4, 5].map((level) => (
                  <div
                    key={level}
                    className={`h-1 flex-1 rounded transition-colors ${
                      level <= passwordStrength
                        ? `bg-${strengthColors[passwordStrength - 1]}`
                        : 'bg-white/10'
                    }`}
                  />
                ))}
              </div>
              <p className="text-[10px] text-white/50 uppercase tracking-wider font-semibold">
                {t('strengthLabel', {
                  level: t(strengthKeys[passwordStrength - 1] ?? 'strengthVeryWeak'),
                })}
              </p>
            </div>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="confirmPassword" className="text-sm font-medium text-white/80">
            {t('confirmPassword')}
          </Label>
          <div className="relative">
            <Lock className="absolute start-3 top-1/2 -translate-y-1/2 w-5 h-5 text-white/30" />
            <Input
              id="confirmPassword"
              type={showPassword ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm your password"
              className="ps-10 bg-white/5 border-white/10 text-white placeholder-white/30 focus:ring-emerald-500/50 focus:border-emerald-500/50 h-11"
              autoComplete="new-password"
              required
              disabled={isLoading}
            />
          </div>
        </div>

        <div className="flex items-start gap-2">
          <Checkbox
            id="terms"
            checked={true}
            disabled
            className="mt-0.5 data-[state=checked]:bg-emerald-500 data-[state=checked]:border-emerald-500"
          />
          <Label htmlFor="terms" className="text-xs text-white/60 leading-tight">
            {t('termsPrefix')}{' '}
            <Link href="/terms" className="text-emerald-400 hover:underline">{t('termsOfService')}</Link>
            {' '}{t('termsAnd')}{' '}
            <Link href="/privacy" className="text-emerald-400 hover:underline">{t('privacyPolicy')}</Link>
          </Label>
        </div>

        {error && (
          <motion.p
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg p-3 flex items-center gap-2"
            role="alert"
          >
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            {error}
          </motion.p>
        )}

        {devVerificationUrl && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-sm text-amber-200 bg-amber-500/10 border border-amber-500/20 rounded-lg p-3 space-y-2"
            role="status"
          >
            <p>{ta('devEmailNotConfigured')}</p>
            <a
              href={devVerificationUrl}
              className="inline-flex font-medium text-amber-100 underline underline-offset-2 hover:text-white"
            >
              {t('devVerifyNow')}
            </a>
          </motion.div>
        )}

        <Button
          type="submit"
          className="w-full h-12 text-base font-medium bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-700 hover:to-emerald-800 disabled:opacity-50 transition-all"
          disabled={isLoading}
        >
          {isLoading ? (
            <span className="flex items-center justify-center gap-2">
              <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
              {t('creatingAccount')}
            </span>
          ) : (
            t('createAccount')
          )}
        </Button>
      </form>

      {(socialProviders.google || socialProviders.github) && (
        <>
          <div className="relative py-4">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-white/10" />
            </div>
            <div className="relative flex justify-center text-sm">
              <span className="px-4 bg-[#0A0A0F]/80 text-white/30">{ta('orContinueWith')}</span>
            </div>
          </div>

          <div className={`grid gap-3 ${socialProviders.google && socialProviders.github ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {socialProviders.google && (
              <Button
                variant="outline"
                onClick={() => handleSocialLogin('google')}
                disabled={isLoading}
                className="h-11 bg-white/5 border-white/10 hover:bg-white/10 text-white"
              >
                <GoogleIcon className="w-5 h-5 me-2" />
                Google
              </Button>
            )}
            {socialProviders.github && (
              <Button
                variant="outline"
                onClick={() => handleSocialLogin('github')}
                disabled={isLoading}
                className="h-11 bg-white/5 border-white/10 hover:bg-white/10 text-white"
              >
                <GitHubIcon className="w-5 h-5 me-2" />
                GitHub
              </Button>
            )}
          </div>
        </>
      )}

      <p className="text-center text-sm text-white/50 mt-6">
        {t('alreadyHaveAccount')}{' '}
        <Link href="/login" className="text-emerald-400 hover:text-emerald-300 font-medium transition-colors">
          {t('signIn')}
        </Link>
      </p>
    </AuthLayout>
  );
}
