'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import { useProfile } from '@/components/providers/ProfileProvider';
import DashboardShell from '@/components/layout/DashboardShell';

function AdminGuard({ children }) {
  const { user, role, loading, loggingOut } = useProfile();
  const pathname = usePathname() || '';

  if (loading || loggingOut || !user) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-sm text-slate-500">
        {loggingOut ? 'Signing you out...' : 'Verifying administrator permissions...'}
      </div>
    );
  }

  const financeRestricted =
    role === 'finance_officer' &&
    (pathname.startsWith('/admin/members') ||
      pathname.startsWith('/admin/gallery') ||
      pathname.startsWith('/admin/content'));

  const contentRestricted = pathname.startsWith('/admin/content') && role !== 'super_admin';

  if (!['super_admin', 'admin', 'finance_officer'].includes(role) || financeRestricted || contentRestricted) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-sm">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-600" />
        <h2 className="mt-3 text-lg font-bold text-navy-900">Access Restricted</h2>
        <p className="mt-1 text-xs text-slate-600">
          You do not have administrator or finance officer permissions to view this area.
        </p>
        <Link
          href="/dashboard"
          className="mt-5 inline-block rounded-xl bg-navy-900 px-5 py-2.5 text-xs font-semibold text-white"
        >
          Return to Member Dashboard
        </Link>
      </div>
    );
  }

  return children;
}

export default function AdminLayout({ children }) {
  return (
    <DashboardShell>
      <AdminGuard>{children}</AdminGuard>
    </DashboardShell>
  );
}
