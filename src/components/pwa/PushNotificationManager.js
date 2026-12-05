'use client';

import { useEffect, useState } from 'react';
import { BellRing, CheckCircle2 } from 'lucide-react';
import { useToast } from '@/components/ui/ToastProvider';

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function syncPushSubscription() {
  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!vapidPublicKey || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    return false;
  }
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
    });
  }
  const json = sub.toJSON();
  const res = await fetch('/api/push/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(json),
  });
  return res.ok;
}

export default function PushNotificationManager() {
  const toast = useToast();
  const [supported, setSupported] = useState(false);
  const [permission, setPermission] = useState('default');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!('Notification' in window) || !('serviceWorker' in navigator)) return;
    setSupported(true);
    setPermission(Notification.permission);

    if (Notification.permission === 'granted') {
      syncPushSubscription().catch(() => {});
    }
  }, []);

  const handleEnable = async () => {
    if (!supported) return;
    setBusy(true);
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result === 'granted') {
        await syncPushSubscription();
        toast.success('Android / device notifications enabled!');
      } else {
        toast.info('Notifications were not enabled.');
      }
    } catch {
      toast.error('Could not enable notifications on this device.');
    } finally {
      setBusy(false);
    }
  };

  if (!supported || permission === 'denied') return null;

  if (permission === 'granted') {
    return (
      <div className="flex items-center gap-2 rounded-xl bg-emerald-500/10 px-3 py-2 text-[11px] font-semibold text-emerald-300">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        <span>Device Alerts Active</span>
      </div>
    );
  }

  return (
    <button
      type="button"
      disabled={busy}
      onClick={handleEnable}
      className="motion-btn flex w-full items-center justify-center gap-2 rounded-xl bg-gold-500 px-3 py-2 text-xs font-bold text-navy-950 hover:bg-gold-400 disabled:opacity-60"
    >
      <BellRing className="h-3.5 w-3.5" />
      <span>{busy ? 'Enabling...' : 'Enable Device Alerts'}</span>
    </button>
  );
}
