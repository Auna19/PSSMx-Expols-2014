'use client';

import { useEffect, useState } from 'react';

const SPLASH_KEY = 'pssmx_splash_shown';

export default function AppSplashScreen() {
  const [phase, setPhase] = useState('idle'); // 'idle' | 'visible' | 'fading' | 'done'

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isStandalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;

    if (!isStandalone || window.sessionStorage.getItem(SPLASH_KEY)) {
      setPhase('done');
      return;
    }

    window.sessionStorage.setItem(SPLASH_KEY, '1');
    setPhase('visible');

    const fadeTimer = setTimeout(() => setPhase('fading'), 650);
    const doneTimer = setTimeout(() => setPhase('done'), 950);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(doneTimer);
    };
  }, []);

  if (phase === 'idle' || phase === 'done') return null;

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-navy-950 text-white transition-opacity duration-400 pointer-events-none ${
        phase === 'fading' ? 'opacity-0' : 'opacity-100'
      }`}
    >
      <div className="relative flex items-center justify-center">
        <div className="motion-logo-ring absolute h-28 w-28 rounded-full border-2 border-gold-400/50 bg-gold-500/10" />
        <img
          src="/icons/icon-192x192.png"
          alt="PSSMx Expols"
          className="motion-logo-breathe relative h-20 w-20 rounded-2xl border border-gold-400/40 bg-navy-900 p-1.5 shadow-2xl object-contain"
        />
      </div>
      <p className="mt-5 text-base font-extrabold tracking-wide text-white">PSSMx Expols</p>
      <p className="mt-1 text-xs font-medium text-gold-400">
        Police Secondary School, Minna &bull; 2014 Set
      </p>
      <div className="mt-5 flex items-center gap-1.5">
        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-gold-400 [animation-delay:0ms]" />
        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-gold-400 [animation-delay:150ms]" />
        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-gold-400 [animation-delay:300ms]" />
      </div>
    </div>
  );
}
