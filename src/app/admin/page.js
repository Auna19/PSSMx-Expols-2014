'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  CheckSquare,
  DatabaseBackup,
  Receipt,
  Shield,
  Users,
  Wallet,
} from 'lucide-react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { formatDateTime, formatNaira } from '@/lib/formatters';

export default function AdminOverviewPage() {
  const [stats, setStats] = useState({
    totalMembers: 0,
    activeMembers: 0,
    pendingSubmissions: 0,
    fin: null,
  });
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isSupabaseConfigured()) {
      setLoading(false);
      return;
    }

    const load = async () => {
      const supabase = createClient();
      const [memRes, subRes, finRes, auditRes] = await Promise.all([
        supabase.from('profiles').select('id, account_status'),
        supabase.from('payment_submissions').select('id').eq('status', 'pending'),
        supabase.rpc('get_financial_summary'),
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
        pendingSubmissions: subRes.data?.length || 0,
        fin: finRes.data || null,
      });
      setAuditLogs(auditRes.data || []);
      setLoading(false);
    };

    load();
  }, []);

  const cards = [
    { label: 'Total Members', value: stats.totalMembers, icon: Users },
    { label: 'Active Members', value: stats.activeMembers, icon: Shield },
    { label: 'Total Approved Income', value: formatNaira(stats.fin?.total_approved_income), icon: Wallet },
    { label: 'Total Expenses', value: formatNaira(stats.fin?.total_expenses), icon: Receipt },
    { label: 'Current Balance', value: formatNaira(stats.fin?.current_balance), icon: Wallet },
    { label: 'Pending Submissions', value: stats.pendingSubmissions, icon: CheckSquare },
    {
      label: 'Outstanding Contributions',
      value: formatNaira(stats.fin?.outstanding_contributions_amount),
      icon: AlertCircle,
    },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Administrator Overview</h1>
          <p className="text-xs text-slate-500">
            Manage members, verify payments, record expenses, and migrate historical records.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/payments"
            className="motion-btn inline-flex items-center gap-2 rounded-xl bg-navy-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-navy-800"
          >
            <CheckSquare className="h-4 w-4" />
            <span>Verify Payments ({stats.pendingSubmissions})</span>
          </Link>
          <Link
            href="/admin/import"
            className="motion-btn inline-flex items-center gap-2 rounded-xl bg-gold-500 px-4 py-2.5 text-xs font-bold text-navy-950 hover:bg-gold-400"
          >
            <DatabaseBackup className="h-4 w-4" />
            <span>Data Import &amp; Migration</span>
          </Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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

      {/* Audit Trail */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-base font-bold text-navy-900">Recent Audit Logs</h2>
        {auditLogs.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">No audit entries recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase">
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
    </div>
  );
}
