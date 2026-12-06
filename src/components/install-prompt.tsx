'use client';

import { useState, useEffect } from 'react';
import { Download, X, Share, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import {
  captureInstallPrompt,
  clearInstallPrompt,
  installPwa,
  isIOS,
  isStandalone,
  type InstallPromptEvent,
} from '@/lib/pwa-install';

export function InstallPrompt() {
  const t = useTranslations('pwa');
  const [showPrompt, setShowPrompt] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [showInstallDialog, setShowInstallDialog] = useState(false);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      // Store the prompt where the hero/CTA "Install App" buttons can reach it
      captureInstallPrompt(e as InstallPromptEvent);
      // Check if already installed as PWA
      if (isStandalone()) return;
      if (localStorage.getItem('noor-install-dismissed')) return;
      // Show after a short delay so the page loads first
      setTimeout(() => setShowPrompt(true), 2000);
    };

    window.addEventListener('beforeinstallprompt', handler);

    // The event may already have been captured by public/install-capture.js
    // before this component hydrated — adopt it and show the banner.
    const adoptCaptured = () => {
      const captured = window.__noorInstallPrompt;
      if (captured) {
        captureInstallPrompt(captured);
        if (!isStandalone() && !localStorage.getItem('noor-install-dismissed')) {
          setTimeout(() => setShowPrompt(true), 2000);
        }
      }
    };
    adoptCaptured();
    window.addEventListener('noor:installprompt', adoptCaptured);

    const installed = () => {
      setShowPrompt(false);
      clearInstallPrompt();
      localStorage.setItem('noor-installed', 'true');
    };
    window.addEventListener('appinstalled', installed);
    window.addEventListener('noor:appinstalled', installed);

    // The hero/CTA install buttons dispatch this when no native prompt exists
    // (iOS, Firefox, Safari desktop, non-secure origins, already-installed).
    const showInstructions = () => setShowInstallDialog(true);
    window.addEventListener('noor:show-install-instructions', showInstructions);

    return () => {
      window.removeEventListener('beforeinstallprompt', handler);
      window.removeEventListener('noor:installprompt', adoptCaptured);
      window.removeEventListener('appinstalled', installed);
      window.removeEventListener('noor:appinstalled', installed);
      window.removeEventListener('noor:show-install-instructions', showInstructions);
    };
  }, []);

  // Also show on iOS (no beforeinstallprompt event)
  useEffect(() => {
    const onIOS = isIOS();
    if (onIOS && !isStandalone() && !localStorage.getItem('noor-install-dismissed')) {
      setTimeout(() => setShowPrompt(true), 3000);
    }
  }, []);

  const handleInstall = async () => {
    const outcome = await installPwa();
    if (outcome === 'installed') {
      setShowPrompt(false);
    } else if (outcome === 'unavailable') {
      // No native prompt (iOS, Firefox/Safari desktop, insecure origin or
      // already installed) — always show manual instructions so the button
      // never appears to do nothing.
      setShowInstallDialog(true);
    }
    setDismissed(true);
  };

  const handleDismiss = () => {
    setShowPrompt(false);
    setDismissed(true);
    localStorage.setItem('noor-install-dismissed', 'true');
  };

  const onIOS = isIOS();

  return (
    <>
      {showPrompt && !dismissed && (
        <div className="install-banner fixed z-[60] flex items-center justify-center">
          <div className="bg-card border border-border shadow-2xl rounded-2xl px-4 py-3 flex items-center gap-3 max-w-md w-full animate-in slide-in-from-bottom duration-300">
            <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center shrink-0">
              <Download className="w-5 h-5 text-primary-foreground" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold">{t('installPrompt')}</p>
              <p className="text-xs text-muted-foreground">
                {onIOS ? t('installIosHint') : t('installDescription')}
              </p>
            </div>
            <button
              onClick={handleInstall}
              className="px-3 py-1.5 bg-primary text-primary-foreground rounded-lg text-xs font-semibold hover:bg-primary/90 transition-colors shrink-0"
            >
              {t('install')}
            </button>
            <button
              onClick={handleDismiss}
              className="p-1 text-muted-foreground hover:text-foreground shrink-0"
              aria-label={t('dismiss')}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Install Instructions Dialog — rendered independently of the banner so
          it still opens after the banner is dismissed. */}
      <Dialog open={showInstallDialog} onOpenChange={setShowInstallDialog}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Download className="w-4 h-4 text-emerald-500" />
              {onIOS ? t('iosTitle') : t('installPrompt')}
            </DialogTitle>
            <DialogDescription>
              {onIOS ? t('iosDescription') : t('desktopDescription')}
            </DialogDescription>
          </DialogHeader>

          {onIOS ? (
            <div className="space-y-4 pt-2">
              {/* Step 1 */}
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center shrink-0 mt-0.5">
                  <span className="text-sm font-bold text-emerald-700 dark:text-emerald-300">1</span>
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium text-foreground">
                    {t('iosStep1Title')} <Share className="inline-block w-3.5 h-3.5 align-middle" />
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t('iosStep1Body')}
                  </p>
                </div>
              </div>

              {/* Step 2 */}
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center shrink-0 mt-0.5">
                  <span className="text-sm font-bold text-emerald-700 dark:text-emerald-300">2</span>
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium text-foreground">
                    {t('iosStep2Title')} <Plus className="inline-block w-3.5 h-3.5 align-middle" />
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t('iosStep2Body')}
                  </p>
                </div>
              </div>

              {/* Step 3 */}
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center shrink-0 mt-0.5">
                  <span className="text-sm font-bold text-emerald-700 dark:text-emerald-300">3</span>
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium text-foreground">
                    {t('iosStep3Title')}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t('iosStep3Body')}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4 pt-2">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center shrink-0 mt-0.5">
                  <span className="text-sm font-bold text-emerald-700 dark:text-emerald-300">1</span>
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium text-foreground">{t('desktopStep1Title')}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t('desktopStep1Body')}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center shrink-0 mt-0.5">
                  <span className="text-sm font-bold text-emerald-700 dark:text-emerald-300">2</span>
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium text-foreground">{t('desktopStep2Title')}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t('desktopStep2Body')}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-amber-100 dark:bg-amber-900/40 flex items-center justify-center shrink-0 mt-0.5">
                  <span className="text-sm font-bold text-amber-700 dark:text-amber-300">!</span>
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium text-foreground">{t('desktopStep3Title')}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t('desktopStep3Body')}
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="mt-4">
            <Button
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl"
              onClick={() => {
                setShowInstallDialog(false);
                handleDismiss();
              }}
            >
              {t('gotIt')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}