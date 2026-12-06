'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, RefreshCw, WifiOff } from 'lucide-react';

const RETRY_INTERVAL_MS = 3500;
const RESTORE_BANNER_DURATION_MS = 4000;

export default function NetworkStatusBanner() {
  const [status, setStatus] = useState('online'); // 'online' | 'offline' | 'restored'
  const [isChecking, setIsChecking] = useState(false);
  const statusRef = useRef('online');
  const restoreTimerRef = useRef(null);

  const updateStatus = useCallback((nextStatus) => {
    statusRef.current = nextStatus;
    setStatus(nextStatus);
  }, []);

  const markRestored = useCallback(() => {
    if (restoreTimerRef.current) {
      clearTimeout(restoreTimerRef.current);
    }
    updateStatus('restored');
    restoreTimerRef.current = setTimeout(() => {
      if (statusRef.current === 'restored') {
        updateStatus('online');
      }
    }, RESTORE_BANNER_DURATION_MS);
  }, [updateStatus]);

  const checkConnection = useCallback(async () => {
    if (typeof window === 'undefined') return false;
    if (navigator.onLine === false) {
      if (statusRef.current !== 'offline') {
        updateStatus('offline');
      }
      return false;
    }

    setIsChecking(true);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);

    try {
      const res = await fetch('/api/health', {
        method: 'HEAD',
        cache: 'no-store',
        signal: controller.signal,
      });
      if (res.ok) {
        if (statusRef.current === 'offline') {
          markRestored();
        }
        return true;
      }
    } catch {
      if (statusRef.current !== 'offline') {
        updateStatus('offline');
      }
    } finally {
      clearTimeout(timeoutId);
      setIsChecking(false);
    }
    return false;
  }, [markRestored, updateStatus]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (navigator.onLine === false) {
      updateStatus('offline');
    }

    const handleOffline = () => {
      if (restoreTimerRef.current) {
        clearTimeout(restoreTimerRef.current);
      }
      updateStatus('offline');
    };

    const handleOnline = () => {
      checkConnection();
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      if (restoreTimerRef.current) {
        clearTimeout(restoreTimerRef.current);
      }
    };
  }, [checkConnection, updateStatus]);

  useEffect(() => {
    if (status !== 'offline') return;
    const intervalId = setInterval(() => {
      checkConnection();
    }, RETRY_INTERVAL_MS);
    return () => clearInterval(intervalId);
  }, [status, checkConnection]);

  if (status === 'online') return null;

  const isOffline = status === 'offline';

  return (
    <div
      role="status"
      aria-live="assertive"
      data-testid="network-status-banner"
      data-status={status}
      style={{ top: 'max(0.75rem, env(safe-area-inset-top))' }}
      className={`motion-scale-in fixed left-3 right-3 z-[110] mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-white shadow-xl backdrop-blur-sm ${
        isOffline
          ? 'border-red-400/60 bg-red-600 shadow-red-950/30'
          : 'border-emerald-400/60 bg-emerald-600 shadow-emerald-950/30'
      }`}
    >
      <div className="flex min-w-0 items-center gap-3">
        {isOffline ? (
          <WifiOff className="h-5 w-5 shrink-0 text-white" />
        ) : (
          <CheckCircle2 className="h-5 w-5 shrink-0 text-white" />
        )}
        <div className="min-w-0">
          <p className="text-xs font-bold leading-tight sm:text-sm">
            {isOffline ? 'No network connection' : 'Network restored'}
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 text-[11px] font-medium text-white/90">
            {isOffline ? (
              <>
                <RefreshCw className="h-3 w-3 shrink-0 animate-spin" />
                <span>Retrying...</span>
              </>
            ) : (
              <span>Internet connection is back online.</span>
            )}
          </p>
        </div>
      </div>

      {isOffline && (
        <button
          type="button"
          onClick={checkConnection}
          disabled={isChecking}
          className="shrink-0 rounded-xl bg-white/20 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-white/30 disabled:opacity-70"
        >
          {isChecking ? 'Checking...' : 'Retry'}
        </button>
      )}
    </div>
  );
}
