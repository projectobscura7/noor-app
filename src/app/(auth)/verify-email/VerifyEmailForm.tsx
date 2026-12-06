'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Mail, Loader2, CheckCircle, AlertCircle, MoonStar } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Link, useRouter } from '@/i18n/request';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast, Toaster } from 'sonner';

export default function VerifyEmailForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const t = useTranslations('auth.verifyEmail');
  const ta = useTranslations('auth');
  const tc = useTranslations('common');
  const tokenFromUrl = searchParams.get('token');

  const [token, setToken] = useState(tokenFromUrl || '');
  const [isLoading, setIsLoading] = useState(false);
  const [step, setStep] = useState<'checking' | 'input' | 'success' | 'error'>('checking');
  const [error, setError] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [email, setEmail] = useState('');
  const [devVerificationUrl, setDevVerificationUrl] = useState<string | null>(null);

  useEffect(() => {
    if (tokenFromUrl) {
      verifyToken(tokenFromUrl);
    } else {
      setStep('input');
    }
  }, [tokenFromUrl]);

  const verifyToken = async (tokenToVerify: string) => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/auth/verify-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: tokenToVerify }),
      });

      const data = await res.json();

      if (res.ok) {
        setStep('success');
        toast.success(t('emailVerified'));
      } else {
        setError(data.error || t('verificationFailed'));
        setStep('error');
      }
    } catch (err) {
      setError(ta('genericError'));
      setStep('error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleManualVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token.trim()) return;
    await verifyToken(token.trim());
  };

  const handleResend = async () => {
    if (resendCooldown > 0 || (!email && !token)) return;

    setIsLoading(true);
    try {
      const res = await fetch('/api/auth/send-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email || undefined, token: token || undefined }),
      });

      if (res.ok) {
        const data = (await res.json().catch(() => ({}))) as {
          devVerificationUrl?: string;
        };
        if (typeof data.devVerificationUrl === 'string') {
          setDevVerificationUrl(data.devVerificationUrl);
          toast.info(ta('devEmailNotConfigured'));
        } else {
          toast.success(t('emailSent'));
        }
        setResendCooldown(60);
      } else {
        const data = await res.json();
        toast.error(data.error || t('sendFailed'));
      }
    } catch (err) {
      toast.error(ta('genericError'));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (resendCooldown > 0) {
      const timer = setInterval(() => {
        setResendCooldown((c) => {
          if (c <= 1) {
            clearInterval(timer);
            return 0;
          }
          return c - 1;
        });
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [resendCooldown]);

  return (
    <div className="min-h-screen safe-area-page safe-area-page-pad-4 w-full flex items-center justify-center">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-md mx-auto rounded-2xl border border-white/10 bg-white/[0.04] backdrop-blur-xl p-6 sm:p-8 space-y-6 shadow-2xl shadow-black/40"
      >
      <div className="text-center mb-8">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl mb-6"
          style={{
            background: step === 'success'
              ? 'linear-gradient(135deg, #059669, #047857)'
              : step === 'error'
              ? 'linear-gradient(135deg, #dc2626, #b91c1c)'
              : 'linear-gradient(135deg, #059669, #047857)'
          }}
        >
          {step === 'success' && <CheckCircle className="w-8 h-8 text-white" />}
          {step === 'error' && <AlertCircle className="w-8 h-8 text-white" />}
          {(step === 'checking' || step === 'input') && <Mail className="w-8 h-8 text-white" />}
        </div>
        <h1 className="text-3xl font-bold bg-gradient-to-r from-[#D4A574] to-[#F5DEB3] bg-clip-text text-transparent">
          {step === 'success' ? t('verifiedTitle') : t('verifyTitle')}
        </h1>
        <p className="text-white/50 mt-2">
          {step === 'success'
            ? t('accountReady')
            : step === 'error'
            ? t('invalidLink')
            : t('checkInbox')}
        </p>
      </div>

      {step === 'input' && (
        <div className="space-y-4">
          <div>
            <Label htmlFor="email" className="text-sm font-medium text-white/80">
              {tc('email')}
            </Label>
            <div className="relative mt-1.5">
              <Mail className="absolute start-3 top-1/2 -translate-y-1/2 w-5 h-5 text-white/30" />
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="ps-10 bg-white/5 border-white/10 text-white placeholder-white/30 focus:border-emerald-500/50"
                autoComplete="email"
                required
              />
            </div>
          </div>

          <div>
            <Label htmlFor="token" className="text-sm font-medium text-white/80">
              {t('enterManually')}
            </Label>
            <div className="relative mt-1.5">
              <Mail className="absolute start-3 top-1/2 -translate-y-1/2 w-5 h-5 text-white/30" />
              <Input
                id="token"
                type="text"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder={t('codePlaceholder')}
                className="ps-10 bg-white/5 border-white/10 text-white placeholder-white/30 focus:border-emerald-500/50 font-mono"
                autoComplete="one-time-code"
              />
            </div>
          </div>

          <Button
            onClick={handleManualVerify}
            disabled={isLoading || !token.trim()}
            className="w-full h-12 text-base font-medium bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-700 hover:to-emerald-800 disabled:opacity-50"
          >
            {isLoading ? (
              <span className="flex items-center justify-center gap-2">
                <Loader2 className="w-5 h-5 animate-spin" />
                {t('verifying')}
              </span>
            ) : (
              t('verify')
            )}
          </Button>

          <div className="text-center text-sm text-white/50">
            {t('didNotReceive')}{' '}
            <Button
              variant="ghost"
              size="sm"
              onClick={handleResend}
              disabled={resendCooldown > 0 || !email || isLoading}
              className="text-emerald-400 hover:text-emerald-300 p-0 h-auto"
            >
              {resendCooldown > 0
                ? ta('resendIn', { seconds: resendCooldown })
                : t('resendEmail')}
            </Button>
          </div>

          {devVerificationUrl && (
            <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-3 text-sm text-amber-200 space-y-2">
              <p>{ta('devEmailNotConfigured')}</p>
              <a
                href={devVerificationUrl}
                className="inline-flex font-medium text-amber-100 underline underline-offset-2 hover:text-white"
              >
                {t('devOpenVerificationLink')}
              </a>
            </div>
          )}
        </div>
      )}

      {step === 'success' && (
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.2 }}
          className="space-y-4"
        >
          <div className="text-center">
            <p className="text-white/60 mb-6">{t('canSignIn')}</p>
            <Button
              onClick={() => router.push('/login')}
              className="w-full h-12 text-base font-medium bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-700 hover:to-emerald-800"
            >
              {tc('signIn')}
            </Button>
          </div>
        </motion.div>
      )}

      {step === 'error' && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-4 p-4 bg-red-500/10 border border-red-500/20 rounded-xl"
        >
          <p className="text-red-300 text-sm">{error}</p>
          <div className="flex flex-col gap-2">
            <Link href="/login" className="text-center text-emerald-400 hover:underline text-sm">
              {tc('signIn')}
            </Link>
            <Link href="/register" className="text-center text-white/50 hover:text-white text-sm">
              {tc('register')}
            </Link>
          </div>
        </motion.div>
      )}

      <Toaster position="top-center" richColors />
      </motion.div>
    </div>
  );
}