'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  CalendarCheck,
  Clock,
  Megaphone,
  PieChart,
  Wallet,
  AlertTriangle,
} from 'lucide-react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { useProfile } from '@/components/providers/ProfileProvider';
import { formatDate, formatNaira } from '@/lib/formatters';
import { generateContributionMonths } from '@/lib/constants';
import StatusBadge from '@/components/ui/StatusBadge';

export default function MemberOverviewPage() {
  const { profile, loading: profileLoading } = useProfile();
  const [monthsData, setMonthsData] = useState([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [finSummary, setFinSummary] = useState(null);
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!profile?.id || !isSupabaseConfigured()) {
      setLoading(false);
      return;
    }

    const load = async () => {
      const supabase = createClient();
      const [cmRes, subRes, finRes, annRes] = await Promise.all([
        supabase
          .from('contribution_months')
          .select('*')
          .eq('member_id', profile.id),
        supabase
          .from('payment_submissions')
          .select('id')
          .eq('member_id', profile.id)
          .eq('status', 'pending'),
        fetch('/api/financial-summary', { cache: 'no-store' })
          .then((r) => (r.ok ? r.json() : { summary: null }))
          .then((d) => ({ data: d.summary || null }))
          .catch(() => ({ data: null })),
        supabase
          .from('announcements')
          .select('*')
          .order('is_pinned', { ascending: false })
          .order('created_at', { ascending: false })
          .limit(4),
      ]);

      setMonthsData(cmRes.data || []);
      setPendingCount(subRes.data?.length || 0);
      setFinSummary(finRes.data || null);
      setAnnouncements(annRes.data || []);
      setLoading(false);
    };

    load();
  }, [profile?.id]);

  const now = new Date();
  const schedule = generateContributionMonths(now.getFullYear(), now.getMonth() + 1);
  const monthMap = new Map(monthsData.map((m) => [`${m.year}-${m.month}`, m]));

  const clearedMonths = monthsData.filter((m) => m.status === 'cleared');
  const totalPaid = clearedMonths.reduce((sum, m) => sum + Number(m.amount || 1000), 0);
  const outstandingCount = schedule.filter((s) => {
    const rec = monthMap.get(`${s.year}-${s.month}`);
    return !rec || rec.status === 'unpaid' || rec.status === 'rejected';
  }).length;

  const cards = [
    {
      label: 'Total Months Cleared',
      value: clearedMonths.length,
      sub: 'Verified monthly contributions',
      icon: CalendarCheck,
      color: 'text-emerald-700 bg-emerald-50',
    },
    {
      label: 'Total Amount Paid',
      value: formatNaira(totalPaid),
      sub: '₦1,000 per monthly due',
      icon: Wallet,
      color: 'text-navy-900 bg-navy-900/5',
    },
    {
      label: 'Outstanding Months',
      value: outstandingCount,
      sub: `${formatNaira(outstandingCount * 1000)} due up to this month`,
      icon: AlertTriangle,
      color: 'text-amber-700 bg-amber-50',
    },
    {
      label: 'Pending Verifications',
      value: pendingCount,
      sub: 'Awaiting finance approval',
      icon: Clock,
      color: 'text-blue-700 bg-blue-50',
    },
  ];

  return (
    <div className="space-y-8">
      {/* Welcome Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl bg-navy-900 p-6 text-white shadow-sm sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-gold-400">
            PSSMx Expols • 2014 Set
          </p>
          <h1 className="mt-1 text-2xl font-bold">
            Welcome back, {profileLoading ? '...' : profile?.first_name || 'Alumnus'}
          </h1>
          <p className="mt-1 text-xs text-slate-300">
            Track your monthly contributions from July 2026, view association finances, and stay connected.
          </p>
        </div>
        <Link
          href="/dashboard/contributions"
          className="inline-flex items-center gap-2 rounded-xl bg-gold-500 px-5 py-3 text-xs font-bold text-navy-950 hover:bg-gold-400"
        >
          <span>Pay Monthly Dues</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {/* Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div
              key={c.label}
              className="motion-card rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:shadow-md"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">{c.label}</span>
                <div className={`rounded-xl p-2 ${c.color}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-extrabold text-navy-900">
                {loading ? '—' : c.value}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">{c.sub}</p>
            </div>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Association Financial Overview */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="rounded-lg bg-navy-900/5 p-2 text-navy-900">
                <PieChart className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-navy-900">Association Financial Position</h2>
                <p className="text-xs text-slate-500">Live transparent ledger summary</p>
              </div>
            </div>
            <Link
              href="/dashboard/financials"
              className="text-xs font-semibold text-navy-700 hover:underline"
            >
              Full Report →
            </Link>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl bg-slate-50 p-4 border border-slate-100">
              <p className="text-xs text-slate-500">Current Available Balance</p>
              <p className="mt-1 text-xl font-extrabold text-navy-900">
                {formatNaira(finSummary?.current_balance)}
              </p>
            </div>
            <div className="rounded-xl bg-emerald-50/70 p-4 border border-emerald-100">
              <p className="text-xs text-emerald-700">Total Approved Income</p>
              <p className="mt-1 text-xl font-extrabold text-emerald-800">
                {formatNaira(finSummary?.total_approved_income)}
              </p>
            </div>
            <div className="rounded-xl bg-rose-50/70 p-4 border border-rose-100">
              <p className="text-xs text-rose-700">Total Expenses</p>
              <p className="mt-1 text-xl font-extrabold text-rose-800">
                {formatNaira(finSummary?.total_expenses)}
              </p>
            </div>
            <div className="rounded-xl bg-gold-100/60 p-4 border border-gold-400/30">
              <p className="text-xs text-gold-600">Opening Balance</p>
              <p className="mt-1 text-xl font-extrabold text-navy-900">
                {formatNaira(finSummary?.opening_balance)}
              </p>
            </div>
          </div>
        </div>

        {/* Latest Announcements */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Megaphone className="h-5 w-5 text-gold-600" />
              <h2 className="text-base font-bold text-navy-900">Latest Announcements</h2>
            </div>
            <Link
              href="/dashboard/announcements"
              className="text-xs font-semibold text-navy-700 hover:underline"
            >
              View All
            </Link>
          </div>

          {announcements.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500">
              No announcements posted yet.
            </div>
          ) : (
            <div className="space-y-3">
              {announcements.map((ann) => (
                <div
                  key={ann.id}
                  className="rounded-xl border border-slate-100 bg-slate-50 p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-navy-900 line-clamp-1">{ann.title}</h3>
                    <StatusBadge
                      status={ann.priority === 'urgent' ? 'rejected' : ann.priority === 'important' ? 'pending' : 'cleared'}
                      label={ann.priority}
                    />
                  </div>
                  <p className="mt-1 text-xs text-slate-600 line-clamp-2">{ann.content}</p>
                  <p className="mt-1.5 text-[10px] text-slate-400">{formatDate(ann.created_at)}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
