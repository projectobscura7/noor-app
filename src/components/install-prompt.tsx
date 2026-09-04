'use client';

import { useState, useEffect } from 'react';
import { Download, X, Share, ArrowUpRightFromSquare, Plus } from 'lucide-react';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function InstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showPrompt, setShowPrompt] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [showIOSDialog, setShowIOSDialog] = useState(false);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      // Check if already installed as PWA
      if (window.matchMedia('(display-mode: standalone)').matches) return;
      if (localStorage.getItem('noor-install-dismissed')) return;
      // Show after a short delay so the page loads first
      setTimeout(() => setShowPrompt(true), 2000);
    };

    window.addEventListener('beforeinstallprompt', handler);

    const installed = () => {
      setShowPrompt(false);
      localStorage.setItem('noor-installed', 'true');
    };
    window.addEventListener('appinstalled', installed);

    return () => {
      window.removeEventListener('beforeinstallprompt', handler);
      window.removeEventListener('appinstalled', installed);
    };
  }, []);

  // Also show on iOS (no beforeinstallprompt event)
  useEffect(() => {
    const isIOS = /iphone|ipad|ipod/.test(navigator.userAgent.toLowerCase());
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches;
    if (isIOS && !isStandalone && !localStorage.getItem('noor-install-dismissed')) {
      setTimeout(() => setShowPrompt(true), 3000);
    }
  }, []);

  const handleInstall = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setShowPrompt(false);
      }
    } else {
      // iOS fallback — open instructions dialog
      setShowIOSDialog(true);
    }
    setDismissed(true);
  };

  const handleDismiss = () => {
    setShowPrompt(false);
    setDismissed(true);
    localStorage.setItem('noor-install-dismissed', 'true');
  };

  if (!showPrompt || dismissed) return null;

  const isIOS = typeof navigator !== 'undefined' && /iphone|ipad|ipod/.test(navigator.userAgent.toLowerCase());

  return (
    <>
      <div className="fixed bottom-20 md:bottom-6 left-4 right-4 z-[60] flex items-center justify-center">
        <div className="bg-card border border-border shadow-2xl rounded-2xl px-4 py-3 flex items-center gap-3 max-w-md w-full animate-in slide-in-from-bottom duration-300">
          <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center shrink-0">
            <Download className="w-5 h-5 text-primary-foreground" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold">Install Noor App</p>
            <p className="text-xs text-muted-foreground">
              {isIOS
                ? 'Tap Install for step-by-step instructions'
                : 'Get quick access on your device'}
            </p>
          </div>
          <button
            onClick={handleInstall}
            className="px-3 py-1.5 bg-primary text-primary-foreground rounded-lg text-xs font-semibold hover:bg-primary/90 transition-colors shrink-0"
          >
            Install
          </button>
          <button
            onClick={handleDismiss}
            className="p-1 text-muted-foreground hover:text-foreground shrink-0"
            aria-label="Dismiss"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* iOS Install Instructions Dialog */}
      <Dialog open={showIOSDialog} onOpenChange={setShowIOSDialog}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Download className="w-4 h-4 text-emerald-500" />
              Install on iPhone / iPad
            </DialogTitle>
            <DialogDescription>
              Follow these steps to add Noor to your Home Screen
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            {/* Step 1 */}
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-full bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center shrink-0 mt-0.5">
                <span className="text-sm font-bold text-emerald-700 dark:text-emerald-300">1</span>
              </div>
              <div className="flex-1">
                <p className="text-sm font-medium text-foreground">
                  Tap the <span className="inline-flex items-center gap-1 align-middle">Share <ArrowUpRightFromSquare className="w-3.5 h-3.5" /></span> button
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  It&apos;s at the bottom of Safari (the square with an arrow pointing up)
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
                  Scroll down and tap <span className="inline-flex items-center gap-1 align-middle">&quot;Add to Home Screen&quot; <Plus className="w-3.5 h-3.5" /></span>
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  You may need to scroll the share sheet to find this option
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
                  Tap &quot;Add&quot; to confirm
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  The Noor app icon will appear on your Home Screen
                </p>
              </div>
            </div>
          </div>
          <div className="mt-4">
            <Button
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl"
              onClick={() => {
                setShowIOSDialog(false);
                handleDismiss();
              }}
            >
              Got it
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}