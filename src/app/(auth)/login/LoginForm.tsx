'use client';

import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Mail, Lock, Eye, EyeOff, ShieldCheck } from 'lucide-react';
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

export default function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const t = useTranslations('auth.login');
  const ta = useTranslations('auth');
  const callbackUrl = safeCallbackUrl(searchParams.get('callbackUrl'), '/account');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [socialProviders, setSocialProviders] = useState({ google: false, github: false });
  const [step, setStep] = useState<'credentials' | 'twoFactor'>('credentials');
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const codeInputRef = useRef<HTMLInputElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const prevStep = useRef(step);

  // Move focus between steps and restore it after a failed code submission
  // (the input was disabled/read-only while the request was in flight).
  useEffect(() => {
    if (prevStep.current !== step) {
      if (step === 'twoFactor') codeInputRef.current?.focus();
      else emailInputRef.current?.focus();
      prevStep.current = step;
    }
  }, [step]);

  useEffect(() => {
    if (!isLoading && step === 'twoFactor' && error) codeInputRef.current?.focus();
  }, [isLoading, step, error]);

  // NextAuth redirects failed OAuth attempts back to /login?error=….
  const oauthError = searchParams.get('error');
  useEffect(() => {
    if (!oauthError) return;
    setError(
      oauthError === 'AccessDenied'
        ? t('oauthEmailUnverified')
        : oauthError === 'TwoFactorRequired'
          ? t('oauthTwoFactorRequired')
          : ta('genericError')
    );
  }, [oauthError, t, ta]);

  // Only render OAuth buttons the server actually has credentials for.
  useEffect(() => {
    getProviders()
      .then((providers) => {
        const ids = providers ? Object.keys(providers) : [];
        setSocialProviders({ google: ids.includes('google'), github: ids.includes('github') });
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step === 'twoFactor' && !twoFactorCode.trim()) {
      setError(t('twoFactorCodeRequired'));
      return;
    }
    setError(null);
    setIsLoading(true);

    try {
      const res = await signIn('credentials', {
        email,
        password,
        rememberMe: rememberMe.toString(),
        redirect: false,
        ...(step === 'twoFactor' ? { twoFactorCode } : {}),
      });

      if (res?.error) {
        if (res.error === 'TWO_FACTOR_REQUIRED') {
          // Password was accepted; ask for the second factor without treating
          // this as a failed sign-in.
          setStep('twoFactor');
          setError(null);
          setIsLoading(false);
          return;
        }
        if (res.error === 'INVALID_TWO_FACTOR_CODE') {
          setStep('twoFactor');
          setError(t('invalidTwoFactorCode'));
        } else if (res.error === 'RATE_LIMIT') {
          setError(t('tooManyRequests'));
        } else if (res.error === 'EMAIL_NOT_VERIFIED') {
          setError(t('emailNotVerified'));
        } else {
          setError(t('invalidCredentials'));
        }
        trackFormSubmit('login', false);
      } else if (res?.ok) {
        trackFormSubmit('login', true);
        trackAuthEvent('login', 'email');
        toast.success(t('welcomeBack'));
        // The callback is an internal path from the query string; next-intl
        // localises known pathnames and leaves already-localised URLs alone.
        router.push(callbackUrl as Parameters<typeof router.push>[0]);
        router.refresh();
      }
    } catch (err) {
      trackFormSubmit('login', false);
      setError(ta('genericError'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleSocialLogin = (provider: 'google' | 'github') => {
    trackAuthEvent('login', provider);
    signIn(provider, { callbackUrl });
  };

  const handleBackToCredentials = () => {
    setStep('credentials');
    setTwoFactorCode('');
    setError(null);
  };

  return (
    <AuthLayout
      title={step === 'twoFactor' ? t('twoFactorTitle') : t('welcomeBack')}
      subtitle={step === 'twoFactor' ? t('twoFactorDescription') : t('signInToContinue')}
      variant="login"
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {step === 'twoFactor' ? (
          <div className="space-y-2">
            <Label htmlFor="twoFactorCode" className="text-sm font-medium text-white/80">
              {t('twoFactorCode')}
            </Label>
            <div className="relative">
              <ShieldCheck className="absolute start-3 top-1/2 -translate-y-1/2 w-5 h-5 text-white/30" />
              <Input
                ref={codeInputRef}
                id="twoFactorCode"
                type="text"
                value={twoFactorCode}
                onChange={(e) => setTwoFactorCode(e.target.value)}
                placeholder={t('twoFactorCodePlaceholder')}
                className="ph-no-capture ps-10 bg-white/5 border-white/10 text-white placeholder-white/50 focus:ring-emerald-500/50 focus:border-emerald-500/50 h-11 font-mono tracking-wider"
                autoComplete="one-time-code"
                aria-describedby="twoFactorHint"
                aria-invalid={error ? true : undefined}
                readOnly={isLoading}
                required
              />
            </div>
            <p id="twoFactorHint" className="text-xs text-white/60">{t('twoFactorHint')}</p>
          </div>
        ) : (
          <>
        <div className="space-y-2">
          <Label htmlFor="email" className="text-sm font-medium text-white/80">
            {t('email')}
          </Label>
          <div className="relative">
            <Mail className="absolute start-3 top-1/2 -translate-y-1/2 w-5 h-5 text-white/30" />
            <Input
              ref={emailInputRef}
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
          <div className="flex items-center justify-between">
            <Label htmlFor="password" className="text-sm font-medium text-white/80">
              {t('password')}
            </Label>
            <Link
              href="/forgot-password"
              className="text-xs text-emerald-400 hover:text-emerald-300 transition-colors"
            >
              {t('forgotPassword')}
            </Link>
          </div>
          <div className="relative">
            <Lock className="absolute start-3 top-1/2 -translate-y-1/2 w-5 h-5 text-white/30" />
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="ps-10 pe-10 bg-white/5 border-white/10 text-white placeholder-white/30 focus:ring-emerald-500/50 focus:border-emerald-500/50 h-11"
              autoComplete="current-password"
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
        </div>

        <div className="flex items-center justify-between">
          <Label className="flex items-center gap-2 cursor-pointer">
            <Checkbox
              checked={rememberMe}
              onCheckedChange={(checked) => setRememberMe(checked === true)}
              className="data-[state=checked]:bg-emerald-500 data-[state=checked]:border-emerald-500"
            />
            <span className="text-sm text-white/70">{t('rememberMe')}</span>
          </Label>
        </div>
          </>
        )}

        {error && (
          <motion.p
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg p-3 flex items-center gap-2"
            role="alert"
          >
            {error}
          </motion.p>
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
              {t('signingIn')}
            </span>
          ) : step === 'twoFactor' ? (
            t('verifyCode')
          ) : (
            t('signIn')
          )}
        </Button>

        {step === 'twoFactor' && (
          <button
            type="button"
            onClick={handleBackToCredentials}
            disabled={isLoading}
            className="w-full text-center text-sm text-white/50 hover:text-white/80 transition-colors disabled:opacity-50"
          >
            {t('backToLogin')}
          </button>
        )}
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
        {t('noAccount')}{' '}
        <Link href="/register" className="text-emerald-400 hover:text-emerald-300 font-medium transition-colors">
          {t('createAccount')}
        </Link>
      </p>
    </AuthLayout>
  );
}
