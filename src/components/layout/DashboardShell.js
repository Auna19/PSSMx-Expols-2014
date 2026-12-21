'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  Calendar,
  CheckSquare,
  FileText,
  Globe,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  PieChart,
  Receipt,
  Settings,
  Shield,
  User,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { useProfile } from '@/components/providers/ProfileProvider';
import BackButton from '@/components/ui/BackButton';
import ConfirmModal from '@/components/ui/ConfirmModal';
import { useToast } from '@/components/ui/ToastProvider';
import PushNotificationManager from '@/components/pwa/PushNotificationManager';
import { shouldDeliverNotification } from '@/lib/preferences';

const MEMBER_NAV = [
  { href: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { href: '/dashboard/contributions', label: 'My Contributions', icon: Wallet },
  { href: '/dashboard/financials', label: 'Financial Overview', icon: PieChart },
  { href: '/dashboard/directory', label: 'Alumni Directory', icon: Users },
  { href: '/dashboard/gallery', label: 'Gallery', icon: ImageIcon },
  { href: '/dashboard/chat', label: 'Community Chat', icon: MessageSquare },
  { href: '/dashboard/documents', label: 'Documents', icon: FileText },
  { href: '/dashboard/announcements', label: 'Announcements', icon: Megaphone },
  { href: '/dashboard/events', label: 'Events', icon: Calendar },
  { href: '/dashboard/profile', label: 'My Profile', icon: User },
  { href: '/dashboard/settings', label: 'Settings', icon: Settings },
];

const ADMIN_NAV = [
  { href: '/admin', label: 'Admin Overview', icon: Shield, roles: ['super_admin', 'admin', 'finance_officer'] },
  { href: '/admin/payments', label: 'Payment Verification', icon: CheckSquare, roles: ['super_admin', 'admin', 'finance_officer'] },
  { href: '/admin/expenses', label: 'Expenses & Reports', icon: Receipt, roles: ['super_admin', 'admin', 'finance_officer'] },
  { href: '/admin/members', label: 'Member Management', icon: Users, roles: ['super_admin', 'admin'] },
  { href: '/admin/gallery', label: 'Gallery Management', icon: ImageIcon, roles: ['super_admin', 'admin'] },
  { href: '/admin/content', label: 'Website Content', icon: Globe, roles: ['super_admin', 'admin'] },
];

export default function DashboardShell({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const { profile, role, loading, loggingOut, setLoggingOut } = useProfile();
  const toast = useToast();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);

  const isAdminArea = pathname.startsWith('/admin');
  const canAccessAdmin = ['super_admin', 'admin', 'finance_officer'].includes(role);

  useEffect(() => {
    if (!profile?.id || !isSupabaseConfigured()) return;
    const supabase = createClient();

    const fetchNotifs = async () => {
      const { data } = await supabase
        .from('notifications')
        .select('*')
        .eq('recipient_id', profile.id)
        .order('created_at', { ascending: false })
        .limit(12);
      setNotifications(data || []);
    };

    fetchNotifs();

    const channel = supabase
      .channel(`notifs-${profile.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `recipient_id=eq.${profile.id}`,
        },
        (payload) => {
          setNotifications((prev) => [payload.new, ...prev.slice(0, 11)]);
          if (!shouldDeliverNotification(profile?.notification_preferences, payload.new?.type)) {
            return;
          }
          toast.info(payload.new.message, payload.new.title);
          if (
            typeof window !== 'undefined' &&
            'Notification' in window &&
            Notification.permission === 'granted' &&
            'serviceWorker' in navigator &&
            document.visibilityState !== 'visible'
          ) {
            navigator.serviceWorker.ready
              .then((reg) =>
                reg.showNotification(payload.new.title || 'PSSMx Expols', {
                  body: payload.new.message || 'You have a new update.',
                  icon: '/icons/icon-192x192.png',
                  badge: '/icons/icon-192x192.png',
                  data: { url: payload.new.link || '/dashboard' },
                })
              )
              .catch(() => {});
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile?.id]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const markAllRead = async () => {
    if (!profile?.id || !isSupabaseConfigured()) return;
    const supabase = createClient();
    await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('recipient_id', profile.id)
      .eq('is_read', false);
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  };

  const safeInternalPath = (rawLink) => {
    const s = String(rawLink || '').trim();
    return /^\/(?!\/|\\)/.test(s) ? s : '/dashboard';
  };

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    setLogoutConfirmOpen(false);
    setNotifications([]);

    const withTimeout = (promise, ms = 1500) =>
      Promise.race([promise, new Promise((resolve) => setTimeout(resolve, ms))]);

    try {
      // Revoke Web Push subscription BEFORE signing out, bounded by a short timeout so logout never hangs
      const tasks = [];
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        tasks.push(
          (async () => {
            const reg = await navigator.serviceWorker.getRegistration();
            const sub = await reg?.pushManager?.getSubscription();
            if (sub?.endpoint) {
              await fetch('/api/push/subscribe', {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ endpoint: sub.endpoint }),
              }).catch(() => {});
              await sub.unsubscribe().catch(() => {});
            }
          })().catch(() => {})
        );
      }

      if (tasks.length > 0) {
        await withTimeout(Promise.all(tasks), 1200);
      }

      if (isSupabaseConfigured()) {
        const supabase = createClient();
        await withTimeout(supabase.auth.signOut(), 2000);
      }
    } finally {
      toast.info('You have been logged out.');
      // Replace history entry immediately & clear Next.js in-memory Router/RSC cache
      window.location.replace('/login');
    }
  };

  const navContent = (
    <div className="flex h-full flex-col bg-navy-950 text-slate-300">
      <div className="flex items-center justify-between border-b border-navy-800 px-5 py-4">
        <Link href="/" className="flex items-center gap-3">
          <img
            src="/images/logo-expols.png"
            alt="PSSMx Expols"
            className="h-9 w-9 rounded-lg bg-white p-0.5 object-contain"
          />
          <div>
            <span className="block text-sm font-bold text-white">PSSMx Expols</span>
            <span className="block text-[10px] font-medium text-gold-400">2014 Set Portal</span>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close navigation menu"
          className="rounded-lg p-2 text-slate-300 hover:bg-navy-800 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <div>
          <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Member Portal
          </p>
          <nav aria-label="Member navigation" className="space-y-1">
            {MEMBER_NAV.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === '/dashboard'
                  ? pathname === '/dashboard'
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setSidebarOpen(false)}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                    active
                      ? 'bg-navy-800 text-white shadow-sm'
                      : 'text-slate-300 hover:bg-navy-900 hover:text-white'
                  }`}
                >
                  <Icon className={`h-4 w-4 ${active ? 'text-gold-400' : 'text-slate-400'}`} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {canAccessAdmin && (
          <div>
            <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-wider text-gold-400">
              Administration
            </p>
            <nav aria-label="Administration navigation" className="space-y-1">
              {ADMIN_NAV.filter((item) => item.roles.includes(role)).map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === '/admin'
                    ? pathname === '/admin'
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setSidebarOpen(false)}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                      active
                        ? 'bg-gold-500 text-navy-950 font-semibold shadow-sm'
                        : 'text-slate-300 hover:bg-navy-900 hover:text-white'
                    }`}
                  >
                    <Icon className={`h-4 w-4 ${active ? 'text-navy-950' : 'text-gold-400'}`} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        )}
      </div>

      <div className="space-y-2 border-t border-navy-800 p-3">
        <PushNotificationManager />
        <button
          type="button"
          onClick={() => setLogoutConfirmOpen(true)}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-rose-300 transition-colors hover:bg-rose-950/50 hover:text-rose-200"
        >
          <LogOut className="h-4 w-4" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  if (loggingOut) {
    return (
      <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-surface px-4 text-center">
        <div className="h-9 w-9 animate-spin rounded-full border-4 border-navy-900/20 border-t-navy-900" />
        <p className="mt-4 text-sm font-semibold text-navy-900">Signing you out...</p>
        <p className="mt-1 text-xs text-slate-500">Redirecting safely to the login page.</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-surface">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">{navContent}</aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            onClick={() => setSidebarOpen(false)}
            className="motion-fade-in fixed inset-0 bg-navy-950/60 backdrop-blur-xs"
          />
          <aside className="motion-fade-in relative z-10 w-72 max-w-[85vw]">{navContent}</aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h2 className="text-sm font-bold text-navy-900 sm:text-base">
                {isAdminArea ? 'Administrator Portal' : 'Member Dashboard'}
              </h2>
              <p className="hidden text-xs text-slate-500 sm:block">
                PSSMx Expols • Police Secondary School, Minna (2014 Set)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen(!notifOpen)}
                aria-expanded={notifOpen}
                aria-haspopup="menu"
                className="relative rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
                aria-label="Notifications"
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-600 text-[10px] font-bold text-white">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    aria-hidden="true"
                    onClick={() => setNotifOpen(false)}
                  />
                  <div
                    role="menu"
                    className="motion-scale-in absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 bg-white p-3 shadow-xl z-50"
                  >
                    <div className="mb-2 flex items-center justify-between px-2">
                      <span className="text-xs font-bold text-navy-900">Notifications</span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={markAllRead}
                          className="text-[11px] font-semibold text-navy-700 hover:underline"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-72 space-y-1.5 overflow-y-auto">
                      {notifications.length === 0 ? (
                        <p className="py-6 text-center text-xs text-slate-500">
                          No notifications yet.
                        </p>
                      ) : (
                        notifications.map((n) => (
                          <Link
                            key={n.id}
                            href={safeInternalPath(n.link)}
                            onClick={() => setNotifOpen(false)}
                            className={`block rounded-xl p-2.5 text-xs transition-colors ${
                              n.is_read ? 'bg-white hover:bg-slate-50' : 'bg-gold-100/60 hover:bg-gold-100'
                            }`}
                          >
                            <p className="font-semibold text-navy-900">{n.title}</p>
                            <p className="mt-0.5 text-slate-600 line-clamp-2">{n.message}</p>
                          </Link>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Profile Pill */}
            <Link
              href="/dashboard/profile"
              className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 hover:bg-slate-50"
            >
              {profile?.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt={profile.first_name}
                  className="h-7 w-7 rounded-full object-cover"
                />
              ) : (
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-navy-900 text-xs font-bold text-white">
                  {loading ? '•' : (profile?.first_name?.[0] || 'E')}
                </div>
              )}
              <div className="hidden text-left sm:block">
                <p className="text-xs font-semibold text-navy-900">
                  {profile ? `${profile.first_name} ${profile.last_name}` : 'Member'}
                </p>
                <p className="text-[10px] capitalize text-slate-500">
                  {role.replace('_', ' ')}
                </p>
              </div>
            </Link>
          </div>
        </header>

        <main
          id="main-content"
          className={
            pathname === '/dashboard/chat'
              ? 'flex-1 p-2 pb-20 sm:p-3 lg:p-3 lg:pb-3'
              : 'flex-1 p-4 pb-24 sm:p-6 lg:p-8 lg:pb-8'
          }
        >
          {pathname !== '/dashboard' && pathname !== '/dashboard/chat' && (
            <div className="mb-4">
              <BackButton
                href={
                  pathname === '/admin'
                    ? '/dashboard'
                    : pathname.startsWith('/admin/')
                      ? '/admin'
                      : '/dashboard'
                }
                label={
                  pathname === '/admin'
                    ? 'Back to Member Dashboard'
                    : pathname.startsWith('/admin/')
                      ? 'Back to Admin Overview'
                      : 'Back to Overview'
                }
              />
            </div>
          )}
          {children}
        </main>

        {/* Sticky Mobile Bottom Tab Bar */}
        <nav
          aria-label="Mobile quick navigation"
          style={{ paddingBottom: 'max(0.35rem, env(safe-area-inset-bottom))' }}
          className="fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around border-t border-slate-200 bg-white/95 px-2 pt-1.5 backdrop-blur-md lg:hidden"
        >
          {[
            { href: '/dashboard', label: 'Home', icon: LayoutDashboard },
            { href: '/dashboard/contributions', label: 'Dues', icon: Wallet },
            { href: '/dashboard/financials', label: 'Ledger', icon: PieChart },
            { href: '/dashboard/chat', label: 'Chat', icon: MessageSquare },
          ].map((tab) => {
            const Icon = tab.icon;
            const active =
              tab.href === '/dashboard' ? pathname === '/dashboard' : pathname.startsWith(tab.href);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[44px] min-w-[56px] flex-col items-center justify-center rounded-xl px-2 py-1 text-[10px] font-semibold ${
                  active ? 'text-navy-900' : 'text-slate-500'
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? 'text-gold-600' : 'text-slate-500'}`} />
                <span className="mt-0.5">{tab.label}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open full navigation menu"
            className="flex min-h-[44px] min-w-[56px] flex-col items-center justify-center rounded-xl px-2 py-1 text-[10px] font-semibold text-slate-500"
          >
            <Menu className="h-5 w-5 text-slate-500" />
            <span className="mt-0.5">Menu</span>
          </button>
        </nav>
      </div>

      <ConfirmModal
        open={logoutConfirmOpen}
        title="Confirm Logout"
        message="Are you sure you want to log out of your PSSMx Expols session?"
        confirmLabel="Yes, Logout"
        loading={loggingOut}
        onConfirm={handleLogout}
        onCancel={() => setLogoutConfirmOpen(false)}
      />
    </div>
  );
}
