'use client';

import { useState } from 'react';
import { Mail, Loader2, Check, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';

interface NewsletterSignupProps {
  variant?: 'inline' | 'card' | 'footer';
  className?: string;
}

export function NewsletterSignup({ variant = 'card', className }: NewsletterSignupProps) {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const [devConfirmUrl, setDevConfirmUrl] = useState<string | null>(null);

  const validateEmail = (email: string) => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!email || !validateEmail(email)) {
      setStatus('error');
      setMessage('Please enter a valid email address');
      return;
    }

    setStatus('loading');
    setMessage('');
    setDevConfirmUrl(null);

    try {
      const res = await fetch('/api/newsletter/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, source: variant }),
      });

      const data = (await res.json()) as {
        error?: string;
        message?: string;
        devConfirmationUrl?: string;
      };

      if (!res.ok) {
        throw new Error(data.error || 'Failed to subscribe');
      }

      setStatus('success');
      setEmail('');
      if (typeof data.devConfirmationUrl === 'string') {
        setDevConfirmUrl(data.devConfirmationUrl);
        setMessage('Email delivery is not configured in this environment.');
        toast.info('Use the development confirmation link below.');
      } else {
        setMessage(data.message || 'Verification email sent! Check your inbox.');
        toast.success('Check your inbox', {
          description: "We've sent a verification email. Please confirm your subscription.",
        });
      }
    } catch (err) {
      setStatus('error');
      setMessage(err instanceof Error ? err.message : 'Failed to subscribe. Please try again.');
    }
  };

  const baseStyles = {
    inline: '',
    card: '',
    footer: 'max-w-xs',
  };

  const inputStyles = {
    inline: 'flex-1 min-w-[200px]',
    card: 'w-full',
    footer: 'flex-1 min-w-[180px]',
  };

  return (
    <form onSubmit={handleSubmit} className={`${baseStyles[variant]} ${className || ''}`}>
      {variant === 'card' && (
        <Card className="bg-white/5 border-white/10">
          <CardHeader className="text-center">
            <Mail className="w-10 h-10 mx-auto text-emerald-400 mb-3" />
            <CardTitle className="text-xl">Stay Updated</CardTitle>
            <CardDescription>
              Get the latest articles, guides, and app updates delivered to your inbox.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <Input
                  type="email"
                  placeholder="your@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={status === 'loading' || status === 'success'}
                  className="pl-10"
                  required
                  autoComplete="email"
                />
              </div>
              <Button type="submit" className="w-full" disabled={status === 'loading' || status === 'success'}>
                {status === 'loading' && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                {status === 'success' ? (
                  <>
                    <Check className="w-4 h-4 mr-2" />
                    Subscribed!
                  </>
                ) : (
                  'Subscribe'
                )}
              </Button>
              {message && (
                <p className={`text-sm text-center ${status === 'error' ? 'text-red-400' : 'text-emerald-400'}`}>
                  {status === 'error' ? (
                    <>
                      <AlertCircle className="w-4 h-4 inline mr-1" />
                      {message}
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4 inline mr-1" />
                      {message}
                    </>
                  )}
                </p>
              )}
              {devConfirmUrl && (
                <a
                  href={devConfirmUrl}
                  className="block text-center text-sm font-medium text-amber-400 underline underline-offset-2 hover:text-amber-300"
                >
                  Open the development confirmation link
                </a>
              )}
              {status === 'success' && (
                <p className="text-xs text-muted-foreground text-center">
                  No spam. Unsubscribe anytime.{' '}
                  <a href="/privacy" className="underline hover:text-emerald-400">Privacy Policy</a>
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      )}
      
      {variant === 'inline' && (
        <div className="flex gap-2">
          <div className="relative flex-1 min-w-[250px]">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
            <Input
              type="email"
              placeholder="your@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={status === 'loading' || status === 'success'}
              className="pl-10"
              required
              autoComplete="email"
            />
          </div>
          <Button type="submit" disabled={status === 'loading' || status === 'success'}>
            {status === 'loading' ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Subscribe'}
          </Button>
        </div>
      )}
      
      {variant === 'footer' && (
        <div className="flex gap-2">
          <div className="relative flex-1 min-w-[180px]">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              type="email"
              placeholder="your@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={status === 'loading' || status === 'success'}
              className="pl-9 text-sm h-10"
              required
              autoComplete="email"
            />
          </div>
          <Button type="submit" size="sm" className="h-10" disabled={status === 'loading' || status === 'success'}>
            {status === 'loading' ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Subscribe'}
          </Button>
        </div>
      )}

      {variant !== 'card' && (status === 'error' || status === 'success') && (
        <div className={`text-sm ${status === 'error' ? 'text-red-400' : 'text-emerald-400'}`}>
          <p>
            {status === 'error' ? (
              <AlertCircle className="w-4 h-4 inline mr-1" />
            ) : (
              <Check className="w-4 h-4 inline mr-1" />
            )}
            {message}
          </p>
          {devConfirmUrl && (
            <a
              href={devConfirmUrl}
              className="mt-1 inline-block font-medium text-amber-400 underline underline-offset-2 hover:text-amber-300"
            >
              Open the development confirmation link
            </a>
          )}
        </div>
      )}
    </form>
  );
}