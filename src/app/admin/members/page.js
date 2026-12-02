'use client';

import { useEffect, useMemo, useState } from 'react';
import { History, Link2, Search, Shield, UserCheck, UserX, X } from 'lucide-react';
import Link from 'next/link';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { formatDate, formatNaira } from '@/lib/formatters';
import StatusBadge from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/ToastProvider';

export default function AdminMembersPage() {
  const toast = useToast();
  const [members, setMembers] = useState([]);
  const [rolesMap, setRolesMap] = useState({});
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [historyMember, setHistoryMember] = useState(null);
  const [memberHistory, setMemberHistory] = useState([]);

  const load = async () => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    const [profRes, roleRes] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('user_roles').select('profile_id, role'),
    ]);
    setMembers(profRes.data || []);
    const map = {};
    for (const r of roleRes.data || []) map[r.profile_id] = r.role;
    setRolesMap(map);
  };

  useEffect(() => {
    load();
  }, []);

  const updateStatus = async (memberId, status) => {
    const supabase = createClient();
    await supabase.from('profiles').update({ account_status: status }).eq('id', memberId);
    toast.success(`Member status updated to ${status}.`);
    await load();
  };

  const updateRole = async (memberId, role) => {
    const supabase = createClient();
    await supabase.from('user_roles').upsert({ profile_id: memberId, role }, { onConflict: 'profile_id' });
    toast.success(`Member role updated to ${role.replace('_', ' ')}.`);
    await load();
  };

  const openContributionHistory = async (member) => {
    setHistoryMember(member);
    const supabase = createClient();
    const { data } = await supabase
      .from('contribution_months')
      .select('*')
      .eq('member_id', member.id)
      .order('year', { ascending: true })
      .order('month', { ascending: true });
    setMemberHistory(data || []);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter((m) => {
      if (statusFilter !== 'all' && m.account_status !== statusFilter) return false;
      if (!q) return true;
      const full = `${m.first_name} ${m.last_name} ${m.email || ''} ${m.phone_number || ''}`.toLowerCase();
      return full.includes(q);
    });
  }, [members, search, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Member Management</h1>
          <p className="text-xs text-slate-500">
            Approve new registrations, assign administrative roles, and inspect member contribution records.
          </p>
        </div>
        <Link
          href="/claim-account"
          className="inline-flex items-center gap-2 rounded-xl border border-gold-400/50 bg-gold-100 px-4 py-2.5 text-xs font-bold text-navy-900 hover:bg-gold-400/30"
        >
          <Link2 className="h-4 w-4 text-gold-600" />
          <span>Claim Imported Account</span>
        </Link>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, or phone..."
            className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-xs outline-none"
          />
        </div>
        <div className="flex gap-2">
          {['all', 'active', 'pending', 'suspended'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold capitalize ${
                statusFilter === st
                  ? 'bg-navy-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500 uppercase">
              <th className="py-3 pr-4">Member</th>
              <th className="py-3 px-4">Contact</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4">Role</th>
              <th className="py-3 pl-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((m) => (
              <tr key={m.id}>
                <td className="py-3.5 pr-4">
                  <p className="font-bold text-navy-900">
                    {m.first_name} {m.last_name}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {m.is_imported ? (m.is_claimed ? 'Imported (Claimed)' : 'Imported (Unclaimed)') : 'Direct Registration'}
                  </p>
                </td>
                <td className="py-3.5 px-4 text-slate-600">
                  <p>{m.email || '—'}</p>
                  <p className="text-[11px] text-slate-400">{m.phone_number || '—'}</p>
                </td>
                <td className="py-3.5 px-4">
                  <StatusBadge status={m.account_status} />
                </td>
                <td className="py-3.5 px-4">
                  <select
                    value={rolesMap[m.id] || 'member'}
                    onChange={(e) => updateRole(m.id, e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium"
                  >
                    <option value="member">Member</option>
                    <option value="finance_officer">Finance Officer</option>
                    <option value="admin">Admin</option>
                    <option value="super_admin">Super Admin</option>
                  </select>
                </td>
                <td className="py-3.5 pl-4 text-right">
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openContributionHistory(m)}
                      className="rounded-lg border border-slate-200 p-1.5 text-navy-900 hover:bg-slate-100"
                      title="Contribution History"
                    >
                      <History className="h-3.5 w-3.5" />
                    </button>
                    {m.account_status !== 'active' ? (
                      <button
                        type="button"
                        onClick={() => updateStatus(m.id, 'active')}
                        className="rounded-lg border border-emerald-200 bg-emerald-50 p-1.5 text-emerald-700 hover:bg-emerald-100"
                        title="Activate / Approve"
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => updateStatus(m.id, 'suspended')}
                        className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                        title="Suspend Account"
                      >
                        <UserX className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {historyMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/70 p-4">
          <div className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-navy-900">
                  {historyMember.first_name} {historyMember.last_name} — Contributions
                </h3>
                <p className="text-xs text-slate-500">{historyMember.email}</p>
              </div>
              <button type="button" onClick={() => setHistoryMember(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            {memberHistory.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                No contribution records found for this member.
              </p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase">
                    <th className="py-2">Year / Month</th>
                    <th className="py-2">Amount</th>
                    <th className="py-2">Source</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {memberHistory.map((h) => (
                    <tr key={h.id}>
                      <td className="py-2.5 font-semibold text-navy-900">
                        {h.year}-{String(h.month).padStart(2, '0')}
                      </td>
                      <td className="py-2.5">{formatNaira(h.amount)}</td>
                      <td className="py-2.5 capitalize">{h.source}</td>
                      <td className="py-2.5">
                        <StatusBadge status={h.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
