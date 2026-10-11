'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Lock, Loader2, Eye, EyeOff, MoonStar, AlertCircle, CheckCircle } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast, Toaster } from 'sonner';

export default function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tokenFromUrl = searchParams.get('token');

  const [token, setToken] = useState(tokenFromUrl || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [step, setStep] = useState<'validating' | 'input' | 'success' | 'error'>('validating');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (tokenFromUrl) {
      validateToken(tokenFromUrl);
    } else {
      setStep('input');
    }
  }, [tokenFromUrl]);

  const validateToken = async (tokenToValidate: string) => {
    try {
      // Use a separate validation endpoint that doesn't reset the password
      const res = await fetch('/api/auth/reset-password/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: tokenToValidate }),
      });

      if (res.status === 400) {
        const data = await res.json();
        if (data.error?.includes('expired') || data.error?.includes('Invalid')) {
          setStep('error');
          setError(data.error);
          return;
        }
      }
      setStep('input');
    } catch (err) {
      setStep('input');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!token.trim()) {
      setError('Invalid or missing reset token');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }

    setIsLoading(true);

    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: token.trim(), password }),
      });

      const data = await res.json();

      if (res.ok) {
        setStep('success');
        toast.success('Password reset successfully!');
      } else {
        setError(data.error || 'Failed to reset password');
      }
    } catch (err) {
      setError('Something went wrong. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  if (step === 'validating') {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="min-h-screen bg-[#030208] text-white relative overflow-hidden flex items-center justify-center px-4"
      >
        <div className="relative z-10 text-center">
          <div className="w-16 h-16 rounded-full border-4 border-emerald-500 border-t-transparent animate-spin mx-auto mb-4" />
          <p className="text-white/60">Validating reset link...</p>
        </div>
      </motion.div>
    );
  }

  if (step === 'error') {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="min-h-screen bg-[#030208] text-white relative overflow-hidden flex items-center justify-center px-4"
      >
        <div className="relative z-10 max-w-md text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-red-500 to-red-700 mb-6">
            <AlertCircle className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-3xl font-bold text-red-400 mb-2">Invalid Reset Link</h1>
          <p className="text-white/50 mb-6">{error || 'This reset link is invalid or has expired.'}</p>
          <div className="flex flex-col gap-2">
            <Link href="/forgot-password" className="text-center text-emerald-400 hover:underline">Request a new reset link</Link>
            <Link href="/login" className="text-center text-white/50 hover:text-white">Back to sign in</Link>
          </div>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="min-h-screen bg-[#030208] text-white relative overflow-hidden flex items-center justify-center px-4"
    >
      <div className="relative z-10 w-full max-w-md space-y-6">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl mb-6"
            style={{
              background: step === 'success'
                ? 'linear-gradient(135deg, #059669, #047857)'
                : 'linear-gradient(135deg, #059669, #047857)'
            }}
          >
            {step === 'success' && <CheckCircle className="w-8 h-8 text-white" />}
            {step === 'input' && <Lock className="w-8 h-8 text-white" />}
          </div>
          <h1 className="text-3xl font-bold bg-gradient-to-r from-[#D4A574] to-[#F5DEB3] bg-clip-text text-transparent">
            {step === 'success' ? 'Password Reset!' : 'New Password'}
          </h1>
          <p className="text-white/50 mt-2">
            {step === 'success'
              ? 'Your password has been updated. You can now sign in.'
              : 'Enter your new password below'}
          </p>
        </div>

        {step === 'input' && (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <input type="hidden" name="token" value={token} />

            <div>
              <Label htmlFor="password" className="text-sm font-medium text-white/80">
                New Password
              </Label>
              <div className="relative mt-1.5">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-white/30" />
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className="pl-10 pr-10 bg-white/5 border-white/10 text-white placeholder-white/30 focus:border-emerald-500/50"
                  autoComplete="new-password"
                  required
                  disabled={isLoading}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-white/30 hover:text-white/60 transition-colors"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            <div>
              <Label htmlFor="confirmPassword" className="text-sm font-medium text-white/80">
                Confirm New Password
              </Label>
              <div className="relative mt-1.5">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-white/30" />
                <Input
                  id="confirmPassword"
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm your password"
                  className="pl-10 bg-white/5 border-white/10 text-white placeholder-white/30 focus:border-emerald-500/50"
                  autoComplete="new-password"
                  required
                  disabled={isLoading}
                />
              </div>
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

            <Button
              type="submit"
              disabled={isLoading}
              className="w-full h-12 text-base font-medium bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-700 hover:to-emerald-800 disabled:opacity-50"
            >
              {isLoading ? (
                <span className="flex items-center justify-center gap-2">
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Resetting...
                </span>
              ) : (
                'Reset Password'
              )}
            </Button>
          </form>
        )}

        {step === 'success' && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.2 }}
            className="space-y-4 text-center"
          >
            <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-xl">
              <p className="text-white/80">Your password has been successfully updated.</p>
            </div>
            <Button
              onClick={() => router.push('/login')}
              className="w-full h-12 text-base font-medium bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-700 hover:to-emerald-800"
            >
              Sign In
            </Button>
            <p className="text-sm text-white/40">
              <Link href="/login" className="text-emerald-400 hover:underline">Or go back to login</Link>
            </p>
          </motion.div>
        )}
      </div>

      <Toaster position="top-center" richColors />
    </motion.div>
  );
}