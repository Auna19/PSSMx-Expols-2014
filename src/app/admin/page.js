'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Calendar,
  CheckSquare,
  Image as ImageIcon,
  Landmark,
  MailPlus,
  Plus,
  Receipt,
  Shield,
  Sparkles,
  UserPlus,
  Users,
  UserX,
  Wallet,
} from 'lucide-react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { useProfile } from '@/components/providers/ProfileProvider';
import { canUserPerform } from '@/lib/constants';
import { formatDateTime, formatNaira } from '@/lib/formatters';
import {
  AddFinancialEntryModal,
  OpeningBalanceModal,
} from '@/components/financials/FinancialActionModals';

export default function AdminOverviewPage() {
  const { role, permissions } = useProfile();
  const [stats, setStats] = useState({
    totalMembers: 0,
    activeMembers: 0,
    suspendedMembers: 0,
    pendingSubmissions: 0,
    upcomingEvents: 0,
    fin: null,
  });
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [openingModalOpen, setOpeningModalOpen] = useState(false);
  const [entryModalOpen, setEntryModalOpen] = useState(false);

  const load = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setLoading(false);
      return;
    }

    const supabase = createClient();
    const todayIso = new Date().toISOString().slice(0, 10);

    const [memRes, subRes, evRes, finRes, auditRes] = await Promise.all([
      supabase.from('profiles').select('id, account_status').eq('is_deleted', false),
      supabase.from('payment_submissions').select('id').eq('status', 'pending'),
      supabase.from('events').select('id').gte('event_date', todayIso),
      fetch('/api/financial-summary', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : { summary: null }))
        .then((d) => ({ data: d.summary || null }))
        .catch(() => ({ data: null })),
      supabase
        .from('audit_logs')
        .select('*, actor:profiles!actor_id(first_name, last_name)')
        .order('created_at', { ascending: false })
        .limit(10),
    ]);

    const members = memRes.data || [];
    setStats({
      totalMembers: members.length,
      activeMembers: members.filter((m) => m.account_status === 'active').length,
      suspendedMembers: members.filter((m) => m.account_status === 'suspended').length,
      pendingSubmissions: subRes.data?.length || 0,
      upcomingEvents: evRes.data?.length || 0,
      fin: finRes.data || null,
    });
    setAuditLogs(auditRes.data || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const canSetOpening = canUserPerform(role, permissions, 'set_opening_balance');
  const hasOpening = Number(stats.fin?.opening_balance || 0) > 0;
  const canAddIncome = canUserPerform(role, permissions, 'add_income');
  const canAddExpense = canUserPerform(role, permissions, 'add_expense');
  const canAddEntry = canAddIncome || canAddExpense;
  const canInvite = canUserPerform(role, permissions, 'invite_members');
  const canCreateMember = canUserPerform(role, permissions, 'create_member_account');
  const canVerifyPayments = canUserPerform(role, permissions, 'verify_payments');
  const canViewReports = canUserPerform(role, permissions, 'view_financial_reports');

  const cards = [
    { label: 'Total Registered Members', value: stats.totalMembers, icon: Users },
    { label: 'Active Members', value: stats.activeMembers, icon: Shield },
    { label: 'Suspended Members', value: stats.suspendedMembers, icon: UserX },
    {
      label: 'Opening Balance',
      value: formatNaira(stats.fin?.opening_balance),
      icon: Landmark,
    },
    {
      label: 'Total Approved Contributions',
      value: formatNaira(stats.fin?.monthly_contribution_income),
      icon: Wallet,
    },
    {
      label: 'Total Other Income',
      value: formatNaira(stats.fin?.other_income),
      icon: Sparkles,
    },
    { label: 'Total Expenses', value: formatNaira(stats.fin?.total_expenses), icon: Receipt },
    {
      label: 'Current Available Balance',
      value: formatNaira(stats.fin?.current_balance),
      icon: Landmark,
    },
    { label: 'Pending Submissions', value: stats.pendingSubmissions, icon: CheckSquare },
    { label: 'Upcoming Events', value: stats.upcomingEvents, icon: Calendar },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-navy-900">Administrator Overview</h1>
          <p className="text-xs text-slate-500">
            Manage members, invitations, payment verifications, and association finances.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-1.5 sm:flex sm:shrink-0 sm:flex-nowrap sm:items-center sm:gap-2">
          {canVerifyPayments && (
            <Link
              href="/admin/payments"
              className="motion-btn inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-navy-900 px-2.5 py-2 text-[11px] font-bold text-white hover:bg-navy-800 sm:px-3 sm:py-2.5 sm:text-xs"
            >
              <CheckSquare className="h-3.5 w-3.5 shrink-0 text-gold-400 sm:h-4 sm:w-4" />
              <span className="truncate">
                <span className="hidden sm:inline">Review </span>Payments ({stats.pendingSubmissions})
              </span>
            </Link>
          )}
          {canSetOpening && (!hasOpening || role === 'super_admin') && (
            <button
              type="button"
              onClick={() => setOpeningModalOpen(true)}
              title={hasOpening ? 'Correct Opening Balance' : 'Set Opening Balance'}
              className="motion-btn inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-navy-900 bg-white px-2.5 py-2 text-[11px] font-bold text-navy-900 hover:bg-slate-50 sm:px-3 sm:py-2.5 sm:text-xs"
            >
              <Landmark className="h-3.5 w-3.5 shrink-0 text-gold-600 sm:h-4 sm:w-4" />
              <span className="truncate">
                {hasOpening ? 'Opening Balance' : 'Set Opening'}
              </span>
            </button>
          )}
          {canAddEntry && (
            <button
              type="button"
              onClick={() => setEntryModalOpen(true)}
              className="motion-btn inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-gold-500 px-2.5 py-2 text-[11px] font-bold text-navy-950 hover:bg-gold-400 sm:px-3 sm:py-2.5 sm:text-xs"
            >
              <Plus className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
              <span className="truncate">
                <span className="hidden sm:inline">Add Financial </span>
                <span className="sm:hidden">Add </span>Entry
              </span>
            </button>
          )}
        </div>
      </div>

      {/* 10 Overview Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div
              key={c.label}
              className="motion-card rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-gold-400/60 hover:shadow-md"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">{c.label}</span>
                <Icon className="h-4 w-4 text-navy-900" />
              </div>
              <p className="mt-3 text-2xl font-extrabold text-navy-900">
                {loading ? '—' : c.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* Quick Actions */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-base font-bold text-navy-900">Quick Actions</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {canInvite && (
            <Link
              href="/admin/members"
              className="motion-card flex items-center gap-3 rounded-xl border border-slate-200 p-3.5 text-xs font-semibold text-navy-900 transition-colors hover:border-gold-400 hover:bg-slate-50"
            >
              <MailPlus className="h-4 w-4 text-gold-600" />
              <span>Invite Member</span>
            </Link>
          )}
          {canCreateMember && (
            <Link
              href="/admin/members"
              className="motion-card flex items-center gap-3 rounded-xl border border-slate-200 p-3.5 text-xs font-semibold text-navy-900 transition-colors hover:border-gold-400 hover:bg-slate-50"
            >
              <UserPlus className="h-4 w-4 text-navy-900" />
              <span>Create Member Account</span>
            </Link>
          )}
          <Link
            href="/admin/members"
            className="motion-card flex items-center gap-3 rounded-xl border border-slate-200 p-3.5 text-xs font-semibold text-navy-900 transition-colors hover:border-gold-400 hover:bg-slate-50"
          >
            <Users className="h-4 w-4 text-navy-900" />
            <span>View Members</span>
          </Link>
          <Link
            href="/admin/expenses"
            className="motion-card flex items-center gap-3 rounded-xl border border-slate-200 p-3.5 text-xs font-semibold text-navy-900 transition-colors hover:border-gold-400 hover:bg-slate-50"
          >
            <Receipt className="h-4 w-4 text-rose-600" />
            <span>Manage Expenses</span>
          </Link>
          {canViewReports && (
            <Link
              href="/admin/expenses?tab=reports"
              className="motion-card flex items-center gap-3 rounded-xl border border-slate-200 p-3.5 text-xs font-semibold text-navy-900 transition-colors hover:border-gold-400 hover:bg-slate-50"
            >
              <Landmark className="h-4 w-4 text-emerald-600" />
              <span>Financial Reports</span>
            </Link>
          )}
          <Link
            href="/admin/gallery"
            className="motion-card flex items-center gap-3 rounded-xl border border-slate-200 p-3.5 text-xs font-semibold text-navy-900 transition-colors hover:border-gold-400 hover:bg-slate-50"
          >
            <ImageIcon className="h-4 w-4 text-gold-600" />
            <span>Manage Gallery</span>
          </Link>
        </div>
      </div>

      {/* Audit Trail */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-base font-bold text-navy-900">Recent Audit Logs</h2>
        {auditLogs.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">No audit entries recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 uppercase text-slate-500">
                  <th className="py-2.5 pr-4">Timestamp</th>
                  <th className="py-2.5 px-4">Actor</th>
                  <th className="py-2.5 px-4">Action</th>
                  <th className="py-2.5 pl-4">Entity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-3 pr-4 text-slate-500">{formatDateTime(log.created_at)}</td>
                    <td className="py-3 px-4 font-semibold text-navy-900">
                      {log.actor ? `${log.actor.first_name} ${log.actor.last_name}` : 'System'}
                    </td>
                    <td className="py-3 px-4 font-mono text-navy-700">{log.action}</td>
                    <td className="py-3 pl-4 text-slate-500">{log.entity_type}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <OpeningBalanceModal
        open={openingModalOpen}
        onClose={() => setOpeningModalOpen(false)}
        existingSummary={stats.fin}
        role={role}
        onSuccess={load}
      />

      <AddFinancialEntryModal
        open={entryModalOpen}
        onClose={() => setEntryModalOpen(false)}
        canAddIncome={canAddIncome}
        canAddExpense={canAddExpense}
        onSuccess={load}
      />
    </div>
  );
}
