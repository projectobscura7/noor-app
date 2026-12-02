'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Mail, Loader2, MoonStar, ArrowLeft } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/request';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast, Toaster } from 'sonner';

export default function ForgotPasswordForm() {
  const t = useTranslations('auth.forgotPassword');
  const ta = useTranslations('auth');
  const tc = useTranslations('common');
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [devResetUrl, setDevResetUrl] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });

      const data = (await res.json()) as {
        error?: string;
        devResetUrl?: string;
      };

      if (res.ok) {
        setSent(true);
        setCooldown(60);
        if (typeof data.devResetUrl === 'string') {
          setDevResetUrl(data.devResetUrl);
          toast.info(t('devResetToast'));
        } else {
          toast.success(t('linkSent'));
        }
      } else {
        toast.error(data.error || t('failedToSend'));
      }
    } catch (err) {
      toast.error(ta('genericError'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0) return;
    setIsLoading(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      if (res.ok) {
        const data = (await res.json().catch(() => ({}))) as { devResetUrl?: string };
        if (typeof data.devResetUrl === 'string') {
          setDevResetUrl(data.devResetUrl);
          toast.info(t('devResetToast'));
        } else {
          toast.success(t('sentAgain'));
        }
        setCooldown(60);
      } else {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        toast.error(data.error || t('failedToSend'));
      }
    } catch (err) {
      toast.error(t('failedToSend'));
    } finally {
      setIsLoading(false);
    }
  };

  // Count the cooldown down so the resend button becomes usable again.
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((value) => (value <= 1 ? 0 : value - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="space-y-6"
    >
      <Link
        href="/login"
        className="inline-flex items-center gap-1.5 text-white/50 hover:text-white/80 transition-colors mb-4"
      >
        <ArrowLeft className="w-4 h-4" />
        {tc('back')}
      </Link>

      <div className="text-center mb-8">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-500 to-amber-700 mb-6">
          <MoonStar className="w-8 h-8 text-white" />
        </div>
        <h1 className="text-3xl font-bold bg-gradient-to-r from-[#D4A574] to-[#F5DEB3] bg-clip-text text-transparent">
          {sent ? t('checkYourEmail') : t('forgotPassword')}
        </h1>
        <p className="text-white/50 mt-2">
          {sent ? t('sentToEmail', { email }) : t('enterEmail')}
        </p>
      </div>

      {!sent && (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="email" className="text-sm font-medium text-white/80">
              {t('email')}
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
                disabled={isLoading}
              />
            </div>
          </div>

          <Button
            type="submit"
            disabled={isLoading}
            className="w-full h-12 text-base font-medium bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-700 hover:to-emerald-800 disabled:opacity-50"
          >
            {isLoading ? (
              <span className="flex items-center justify-center gap-2">
                <Loader2 className="w-5 h-5 animate-spin" />
                {t('sending')}
              </span>
            ) : (
              t('sendLink')
            )}
          </Button>
        </form>
      )}

      {sent && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-4"
        >
          <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-center">
            <p className="text-white/80">
              {t('sentToEmail', { email })}
            </p>
            <p className="text-white/50 text-sm mt-2">{t('linkExpires')}</p>
          </div>

          {devResetUrl && (
            <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-3 text-sm text-amber-200 space-y-2">
              <p>{ta('devEmailNotConfigured')}</p>
              <a
                href={devResetUrl}
                className="inline-flex font-medium text-amber-100 underline underline-offset-2 hover:text-white"
              >
                {t('devOpenResetLink')}
              </a>
            </div>
          )}

          <div className="text-center text-sm text-white/50">
            {t('didNotReceive')}{' '}
            <Button
              variant="ghost"
              size="sm"
              onClick={handleResend}
              disabled={cooldown > 0 || isLoading}
              className="text-emerald-400 hover:text-emerald-300 p-0 h-auto"
            >
              {cooldown > 0 ? ta('resendIn', { seconds: cooldown }) : t('resendEmail')}
            </Button>
          </div>

          <p className="text-center text-sm text-white/40">
            <Link href="/login" className="text-emerald-400 hover:underline">{t('backToLogin')}</Link>
          </p>
        </motion.div>
      )}

      <Toaster position="top-center" richColors />
    </motion.div>
  );
}