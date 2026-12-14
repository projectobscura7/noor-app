'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import {
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

type Mode = 'idle' | 'setup' | 'recovery' | 'disable' | 'regenerate';

type ApiFailure = { ok: false; status: number; code?: string };
type ApiResult<T> = { ok: true; data: T } | ApiFailure;

async function postJson<T>(url: string, body: unknown): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => null)) as
      | (Record<string, unknown> & { code?: string })
      | null;
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        code: typeof data?.code === 'string' ? data.code : undefined,
      };
    }
    return { ok: true, data: data as T };
  } catch {
    return { ok: false, status: 0 };
  }
}

function isSixDigits(code: string): boolean {
  return /^\d{6}$/.test(code.replace(/\s+/g, ''));
}

export default function TwoFactorCard() {
  const t = useTranslations('account');
  const tc = useTranslations('common');

  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [mode, setMode] = useState<Mode>('idle');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<'secret' | 'codes' | null>(null);

  // Setup state
  const [setupPassword, setSetupPassword] = useState('');
  const [setupSecret, setSetupSecret] = useState<string | null>(null);
  const [otpauthUri, setOtpauthUri] = useState<string | null>(null);
  const [setupCode, setSetupCode] = useState('');
  // Shown once after enabling or regenerating
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  // Disable / regenerate state
  const [disablePassword, setDisablePassword] = useState('');
  const [disableCode, setDisableCode] = useState('');
  const [regenerateCode, setRegenerateCode] = useState('');

  // Focus targets for the state machine so keyboard/screen-reader users are
  // never dropped onto <body> when a control unmounts.
  const enableBtnRef = useRef<HTMLButtonElement>(null);
  const regenerateBtnRef = useRef<HTMLButtonElement>(null);
  const setupPasswordRef = useRef<HTMLInputElement>(null);
  const setupCodeRef = useRef<HTMLInputElement>(null);
  const regenerateInputRef = useRef<HTMLInputElement>(null);
  const disablePasswordRef = useRef<HTMLInputElement>(null);
  const recoverySavedRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef(false);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const res = await fetch('/api/auth/2fa');
      if (!res.ok) throw new Error('status failed');
      const data = (await res.json()) as { enabled?: boolean };
      setEnabled(Boolean(data.enabled));
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    if (mode === 'recovery') {
      recoverySavedRef.current?.focus();
    } else if (mode === 'setup') {
      if (setupSecret) setupCodeRef.current?.focus();
      else setupPasswordRef.current?.focus();
    } else if (mode === 'regenerate') {
      regenerateInputRef.current?.focus();
    } else if (mode === 'disable') {
      disablePasswordRef.current?.focus();
    } else if (mode === 'idle' && returnFocusRef.current) {
      returnFocusRef.current = false;
      (enabled ? regenerateBtnRef : enableBtnRef).current?.focus();
    }
  }, [mode, setupSecret, enabled]);

  const mapFailure = (failure: ApiFailure): string => {
    if (failure.status === 429) return t('twoFactorTooManyAttempts');
    switch (failure.code) {
      case 'INVALID_CODE':
        return t('twoFactorInvalidCode');
      case 'INCORRECT_PASSWORD':
        return t('twoFactorIncorrectPassword');
      default:
        return t('twoFactorUpdateFailed');
    }
  };

  const copyText = async (text: string, what: 'secret' | 'codes') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      toast.success(tc('copied'));
      setTimeout(() => setCopied(null), 2000);
    } catch {
      toast.error(t('twoFactorUpdateFailed'));
    }
  };

  const cancelForms = () => {
    returnFocusRef.current = true;
    setMode('idle');
    setError(null);
    setSetupPassword('');
    setSetupSecret(null);
    setOtpauthUri(null);
    setSetupCode('');
    setDisablePassword('');
    setDisableCode('');
    setRegenerateCode('');
  };

  const handleStartSetup = async () => {
    setError(null);
    if (!setupPassword) {
      setError(t('twoFactorPasswordRequired'));
      return;
    }
    setBusy(true);
    const result = await postJson<{ secret: string; otpauthUri: string }>(
      '/api/auth/2fa/setup',
      { password: setupPassword }
    );
    setBusy(false);
    if (!result.ok) {
      setError(mapFailure(result));
      return;
    }
    setSetupSecret(result.data.secret);
    setOtpauthUri(result.data.otpauthUri);
    setSetupPassword('');
  };

  const handleEnable = async () => {
    setError(null);
    if (!isSixDigits(setupCode)) {
      setError(t('twoFactorInvalidCode'));
      return;
    }
    setBusy(true);
    const result = await postJson<{ recoveryCodes: string[] }>('/api/auth/2fa/enable', {
      code: setupCode.replace(/\s+/g, ''),
    });
    setBusy(false);
    if (!result.ok) {
      setError(mapFailure(result));
      return;
    }
    setEnabled(true);
    setRecoveryCodes(result.data.recoveryCodes);
    setSetupSecret(null);
    setOtpauthUri(null);
    setSetupCode('');
    setMode('recovery');
    toast.success(t('twoFactorEnabledToast'));
  };

  const handleDisable = async () => {
    setError(null);
    if (!disablePassword) {
      setError(t('twoFactorPasswordRequired'));
      return;
    }
    if (!disableCode.trim()) {
      setError(t('twoFactorCodeRequired'));
      return;
    }
    setBusy(true);
    const result = await postJson<{ enabled: boolean }>('/api/auth/2fa/disable', {
      password: disablePassword,
      code: disableCode.trim(),
    });
    setBusy(false);
    if (!result.ok) {
      setError(mapFailure(result));
      return;
    }
    setEnabled(false);
    cancelForms();
    toast.success(t('twoFactorDisabledToast'));
  };

  const handleRegenerate = async () => {
    setError(null);
    if (!isSixDigits(regenerateCode)) {
      setError(t('twoFactorInvalidCode'));
      return;
    }
    setBusy(true);
    const result = await postJson<{ recoveryCodes: string[] }>(
      '/api/auth/2fa/recovery-codes',
      { code: regenerateCode.replace(/\s+/g, '') }
    );
    setBusy(false);
    if (!result.ok) {
      setError(mapFailure(result));
      return;
    }
    setRecoveryCodes(result.data.recoveryCodes);
    setRegenerateCode('');
    setMode('recovery');
    toast.success(t('twoFactorCodesRegeneratedToast'));
  };

  const handleRecoverySaved = () => {
    returnFocusRef.current = true;
    setRecoveryCodes([]);
    setMode('idle');
    setError(null);
  };

  const errorBox = error ? (
    <p
      role="alert"
      className="text-sm text-red-600 dark:text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg p-3"
    >
      {error}
    </p>
  ) : null;

  return (
    <Card className="ph-no-capture ph-mask bg-card/70 border-border backdrop-blur-sm">
      <CardHeader>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <CardTitle className="text-lg flex items-center gap-2">
            <ShieldCheck className="w-5 h-5" />
            {t('twoFactor')}
          </CardTitle>
          {!loading && !loadFailed && (
            <Badge
              variant={enabled ? 'default' : 'secondary'}
              className={enabled ? 'bg-emerald-600 text-white' : undefined}
            >
              {enabled ? t('twoFactorEnabledStatus') : t('twoFactorDisabledStatus')}
            </Badge>
          )}
        </div>
        <CardDescription>{t('twoFactorDescription')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading ? (
          <div className="space-y-2 animate-pulse" aria-hidden="true">
            <div className="h-4 w-2/3 bg-muted rounded" />
            <div className="h-9 w-40 bg-muted rounded" />
          </div>
        ) : loadFailed ? (
          <div className="space-y-3">
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {t('twoFactorLoadFailed')}
            </p>
            <Button variant="outline" size="sm" onClick={() => void loadStatus()}>
              {tc('retry')}
            </Button>
          </div>
        ) : mode === 'recovery' ? (
          <section className="space-y-3" aria-labelledby="twoFactorRecoveryHeading">
            <h3 id="twoFactorRecoveryHeading" className="font-medium">
              {t('twoFactorRecoveryTitle')}
            </h3>
            <p role="status" className="text-sm text-muted-foreground">
              {t('twoFactorRecoveryInstructions')}
            </p>
            <ul
              data-testid="recovery-codes"
              className="ph-no-capture ph-mask grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono text-sm"
            >
              {recoveryCodes.map((code) => (
                <li key={code} className="rounded-md bg-muted/50 px-3 py-2 text-center">
                  <bdi dir="ltr">{code}</bdi>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => void copyText(recoveryCodes.join('\n'), 'codes')}
                disabled={busy}
              >
                {copied === 'codes' ? (
                  <Check className="w-4 h-4" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
                {t('twoFactorCopyCodes')}
              </Button>
              <Button type="button" ref={recoverySavedRef} onClick={handleRecoverySaved}>
                {t('twoFactorRecoverySaved')}
              </Button>
            </div>
          </section>
        ) : enabled ? (
          <div className="space-y-4">
            {mode === 'regenerate' ? (
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleRegenerate();
                }}
              >
                <h3 className="font-medium flex items-center gap-2">
                  <RefreshCw className="w-4 h-4" />
                  {t('twoFactorRegenerateLabel')}
                </h3>
                <p className="text-sm text-muted-foreground">{t('twoFactorRegenerateHint')}</p>
                <div className="space-y-2">
                  <Label htmlFor="twoFactorRegenerateCode">{t('twoFactorCodeLabel')}</Label>
                  <Input
                    ref={regenerateInputRef}
                    id="twoFactorRegenerateCode"
                    type="text"
                    value={regenerateCode}
                    onChange={(e) => setRegenerateCode(e.target.value)}
                    placeholder={t('twoFactorCodePlaceholder')}
                    className="bg-muted/40 border-border font-mono tracking-wider sm:max-w-xs"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    readOnly={busy}
                  />
                </div>
                {errorBox}
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" disabled={busy}>
                    {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                    {t('twoFactorRegenerateAction')}
                  </Button>
                  <Button type="button" variant="outline" onClick={cancelForms} disabled={busy}>
                    {tc('cancel')}
                  </Button>
                </div>
              </form>
            ) : (
              <Button
                type="button"
                ref={regenerateBtnRef}
                variant="outline"
                onClick={() => {
                  setError(null);
                  setMode('regenerate');
                }}
                disabled={busy}
              >
                <RefreshCw className="w-4 h-4" />
                {t('twoFactorRegenerateLabel')}
              </Button>
            )}

            <Separator />

            {mode === 'disable' ? (
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleDisable();
                }}
              >
                <h3 className="font-medium flex items-center gap-2">
                  <KeyRound className="w-4 h-4" />
                  {t('disable2FA')}
                </h3>
                <p className="text-sm text-muted-foreground">{t('twoFactorDisableHint')}</p>
                <div className="space-y-2">
                  <Label htmlFor="twoFactorDisablePassword">{t('twoFactorPasswordLabel')}</Label>
                  <Input
                    ref={disablePasswordRef}
                    id="twoFactorDisablePassword"
                    type="password"
                    value={disablePassword}
                    onChange={(e) => setDisablePassword(e.target.value)}
                    autoComplete="current-password"
                    className="bg-muted/40 border-border sm:max-w-xs"
                    readOnly={busy}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="twoFactorDisableCode">{t('twoFactorAuthCodeLabel')}</Label>
                  <Input
                    id="twoFactorDisableCode"
                    type="text"
                    value={disableCode}
                    onChange={(e) => setDisableCode(e.target.value)}
                    className="bg-muted/40 border-border font-mono sm:max-w-xs"
                    autoComplete="one-time-code"
                    readOnly={busy}
                  />
                </div>
                {errorBox}
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" variant="destructive" disabled={busy}>
                    {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                    {t('disable2FA')}
                  </Button>
                  <Button type="button" variant="outline" onClick={cancelForms} disabled={busy}>
                    {tc('cancel')}
                  </Button>
                </div>
              </form>
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setError(null);
                  setMode('disable');
                }}
                disabled={busy}
                className="text-red-600 dark:text-red-400 border-red-500/30"
              >
                <KeyRound className="w-4 h-4" />
                {t('disable2FA')}
              </Button>
            )}
          </div>
        ) : mode === 'setup' && setupSecret ? (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void handleEnable();
            }}
          >
            <p className="text-sm text-muted-foreground">{t('twoFactorSetupInstructions')}</p>
            <div className="space-y-2">
              <Label htmlFor="twoFactorSetupSecret">{t('twoFactorSecretLabel')}</Label>
              <div className="flex flex-wrap items-center gap-2">
                <code
                  id="twoFactorSetupSecret"
                  data-testid="two-factor-secret"
                  dir="ltr"
                  className="ph-no-capture ph-mask max-w-full break-all rounded-md bg-muted/50 px-3 py-2 font-mono text-sm tracking-wider select-all"
                >
                  {setupSecret}
                </code>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void copyText(setupSecret, 'secret')}
                  disabled={busy}
                >
                  {copied === 'secret' ? (
                    <Check className="w-4 h-4" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                  {t('twoFactorCopySecret')}
                </Button>
              </div>
              {otpauthUri && (
                <a
                  href={otpauthUri}
                  className="ph-no-capture inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400 hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  {t('twoFactorOpenInApp')}
                </a>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="twoFactorSetupCode">{t('twoFactorCodeLabel')}</Label>
              <Input
                ref={setupCodeRef}
                id="twoFactorSetupCode"
                type="text"
                value={setupCode}
                onChange={(e) => setSetupCode(e.target.value)}
                placeholder={t('twoFactorCodePlaceholder')}
                className="bg-muted/40 border-border font-mono tracking-wider sm:max-w-xs"
                inputMode="numeric"
                autoComplete="one-time-code"
                readOnly={busy}
              />
            </div>
            {errorBox}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={busy}>
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                {t('twoFactorVerifyEnable')}
              </Button>
              <Button type="button" variant="outline" onClick={cancelForms} disabled={busy}>
                {tc('cancel')}
              </Button>
            </div>
          </form>
        ) : mode === 'setup' ? (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void handleStartSetup();
            }}
          >
            <p className="text-sm text-muted-foreground">{t('twoFactorSetupPasswordPrompt')}</p>
            <div className="space-y-2">
              <Label htmlFor="twoFactorSetupPassword">{t('currentPassword')}</Label>
              <Input
                ref={setupPasswordRef}
                id="twoFactorSetupPassword"
                type="password"
                value={setupPassword}
                onChange={(e) => setSetupPassword(e.target.value)}
                placeholder={t('enterCurrentPassword')}
                className="bg-muted/40 border-border sm:max-w-xs"
                autoComplete="current-password"
                readOnly={busy}
              />
            </div>
            {errorBox}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={busy}>
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                {t('twoFactorContinue')}
              </Button>
              <Button type="button" variant="outline" onClick={cancelForms} disabled={busy}>
                {tc('cancel')}
              </Button>
            </div>
          </form>
        ) : (
          <Button
            type="button"
            ref={enableBtnRef}
            onClick={() => {
              setError(null);
              setSetupPassword('');
              setMode('setup');
            }}
            disabled={busy}
          >
            <ShieldCheck className="w-4 h-4" />
            {t('enable2FA')}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
