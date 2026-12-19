'use client';

import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';

const DISMISS_KEY = 'pssmx_pwa_dismissed_until';

export default function PwaInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    const isStandalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      window.navigator.standalone === true ||
      document.referrer.startsWith('android-app://');
    if (isStandalone) return;

    const dismissedUntil = Number(window.localStorage.getItem(DISMISS_KEY) || 0);
    if (dismissedUntil > Date.now()) return;

    const handler = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setVisible(true);
    };

    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice.catch(() => null);
    setDeferredPrompt(null);
    setVisible(false);
    if (choice?.outcome !== 'accepted') {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now() + 7 * 24 * 60 * 60 * 1000));
    }
  };

  const handleDismiss = () => {
    setVisible(false);
    window.localStorage.setItem(DISMISS_KEY, String(Date.now() + 7 * 24 * 60 * 60 * 1000));
  };

  if (!visible) return null;

  return (
    <div
      style={{ bottom: 'max(4.75rem, calc(env(safe-area-inset-bottom) + 4rem))' }}
      className="motion-scale-in fixed left-4 right-4 z-40 mx-auto max-w-md rounded-2xl border border-gold-400/50 bg-navy-900 p-3.5 text-white shadow-2xl lg:!bottom-4"
    >
      <div className="flex items-center gap-3">
        <img
          src="/icons/icon-192x192.png"
          alt="PSSMx Expols"
          className="motion-logo-breathe h-10 w-10 shrink-0 rounded-xl border border-white/15 object-contain"
        />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold text-white">Install PSSMx Expols App</p>
          <p className="text-[11px] text-slate-300">
            Add to your home screen for instant access.
          </p>
        </div>
        <button
          type="button"
          onClick={handleInstall}
          className="motion-btn inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-gold-500 px-3 py-2 text-xs font-bold text-navy-950 hover:bg-gold-400"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Install</span>
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss install prompt"
          className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
