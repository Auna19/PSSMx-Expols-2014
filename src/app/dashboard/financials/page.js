'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Landmark,
  Loader2,
  Plus,
  ShieldCheck,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { useProfile } from '@/components/providers/ProfileProvider';
import { canUserPerform } from '@/lib/constants';
import { formatDate, formatNaira } from '@/lib/formatters';

const MONTH_OPTIONS = [
  { value: 1, label: 'January' },
  { value: 2, label: 'February' },
  { value: 3, label: 'March' },
  { value: 4, label: 'April' },
  { value: 5, label: 'May' },
  { value: 6, label: 'June' },
  { value: 7, label: 'July' },
  { value: 8, label: 'August' },
  { value: 9, label: 'September' },
  { value: 10, label: 'October' },
  { value: 11, label: 'November' },
  { value: 12, label: 'December' },
];
import StatusBadge from '@/components/ui/StatusBadge';
import { SkeletonRows } from '@/components/ui/Skeleton';
import {
  AddFinancialEntryModal,
  OpeningBalanceModal,
} from '@/components/financials/FinancialActionModals';

export default function MemberFinancialsPage() {
  const { role, permissions } = useProfile();
  const [summary, setSummary] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);

  const [filterMonth, setFilterMonth] = useState('');
  const [filterYear, setFilterYear] = useState('');
  const [filterType, setFilterType] = useState('all');

  const [openingModalOpen, setOpeningModalOpen] = useState(false);
  const [entryModalOpen, setEntryModalOpen] = useState(false);

  const load = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setLoading(false);
      return;
    }

    const supabase = createClient();
    const [sumRes, txRes, expRes] = await Promise.all([
      fetch('/api/financial-summary', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : { summary: null }))
        .then((d) => ({ data: d.summary || null }))
        .catch(() => ({ data: null })),
      supabase
        .from('financial_transactions')
        .select('id, transaction_type, category, title, description, amount, transaction_date, source, included_in_opening_balance')
        .order('transaction_date', { ascending: false, nullsFirst: false })
        .limit(250),
      supabase
        .from('expenses')
        .select('id, title, category, description, amount, expense_date, vendor, source')
        .order('expense_date', { ascending: false })
        .limit(200),
    ]);

    setSummary(sumRes.data || null);
    setTransactions(txRes.data || []);
    setExpenses(expRes.data || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const availableYears = useMemo(() => {
    const years = new Set();
    for (const tx of transactions) {
      if (tx.transaction_date) {
        years.add(tx.transaction_date.slice(0, 4));
      }
    }
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [transactions]);

  const filteredTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      if (filterType !== 'all' && tx.transaction_type !== filterType) return false;
      if (filterYear && (!tx.transaction_date || !tx.transaction_date.startsWith(filterYear))) {
        return false;
      }
      if (filterMonth) {
        if (!tx.transaction_date) return false;
        const m = Number(tx.transaction_date.slice(5, 7));
        if (m !== Number(filterMonth)) return false;
      }
      return true;
    });
  }, [transactions, filterMonth, filterYear, filterType]);

  const filteredExpenses = useMemo(() => {
    if (filterType === 'income') return [];
    return expenses.filter((exp) => {
      if (filterYear && (!exp.expense_date || !exp.expense_date.startsWith(filterYear))) {
        return false;
      }
      if (filterMonth) {
        if (!exp.expense_date) return false;
        const m = Number(exp.expense_date.slice(5, 7));
        if (m !== Number(filterMonth)) return false;
      }
      return true;
    });
  }, [expenses, filterMonth, filterYear, filterType]);

  const chartData = useMemo(() => {
    const byMonth = new Map();
    for (const tx of filteredTransactions) {
      if (tx.included_in_opening_balance || tx.source === 'opening_balance') continue;
      const key = tx.transaction_date ? tx.transaction_date.slice(0, 7) : 'Undated';
      if (!byMonth.has(key)) byMonth.set(key, { period: key, Income: 0, Expenses: 0 });
      const entry = byMonth.get(key);
      if (tx.transaction_type === 'income') entry.Income += Number(tx.amount || 0);
      else entry.Expenses += Number(tx.amount || 0);
    }
    return Array.from(byMonth.values()).sort((a, b) => a.period.localeCompare(b.period));
  }, [filteredTransactions]);

  const incomeTx = filteredTransactions.filter((t) => t.transaction_type === 'income');

  const canSetOpening = canUserPerform(role, permissions, 'set_opening_balance');
  const hasOpening = Number(summary?.opening_balance || 0) > 0;
  const canAddIncome = canUserPerform(role, permissions, 'add_income');
  const canAddExpense = canUserPerform(role, permissions, 'add_expense');
  const canAddEntry = canAddIncome || canAddExpense;

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Financial Overview &amp; Transparency</h1>
          <p className="text-xs text-slate-500">
            Open association ledger for all verified PSSMx Expols (2014 Set) members. Private
            receipts and personal details are protected.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(canSetOpening && (!hasOpening || role === 'super_admin')) && (
            <button
              type="button"
              onClick={() => setOpeningModalOpen(true)}
              className="motion-btn inline-flex items-center gap-1.5 rounded-xl border border-navy-900 bg-white px-3.5 py-2 text-xs font-bold text-navy-900 hover:bg-slate-50"
            >
              <Landmark className="h-4 w-4 text-gold-600" />
              <span>{hasOpening ? 'Correct Opening Balance' : 'Set Opening Balance'}</span>
            </button>
          )}
          {canAddEntry && (
            <button
              type="button"
              onClick={() => setEntryModalOpen(true)}
              className="motion-btn inline-flex items-center gap-1.5 rounded-xl bg-navy-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-navy-800"
            >
              <Plus className="h-4 w-4 text-gold-400" />
              <span>Add Financial Entry</span>
            </button>
          )}
          {loading ? (
            <span
              role="status"
              aria-live="polite"
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 shadow-2xs"
            >
              <Loader2 className="h-3.5 w-3.5 animate-spin text-gold-600" />
              <span>Loading financial data...</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
              <ShieldCheck className="h-4 w-4" />
              <span>Ledger-Verified</span>
            </span>
          )}
        </div>
      </div>

      {/* 5 Required Financial Summary Figures */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5" aria-busy={loading}>
        <div className="motion-card rounded-2xl bg-navy-900 p-5 text-white shadow-sm hover:shadow-md sm:col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300">Current Available Balance</span>
            <Wallet className="h-5 w-5 text-gold-400" />
          </div>
          {loading ? (
            <div className="mt-3 h-8 w-32 animate-pulse rounded-lg bg-white/15" />
          ) : (
            <p className="mt-3 text-2xl font-extrabold">
              {formatNaira(summary?.current_balance)}
            </p>
          )}
          <p className="mt-1.5 text-[11px] text-slate-300">
            Opening + Contributions + Other Income − Expenses
          </p>
        </div>

        <div className="motion-card rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-gold-400/60 hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Opening Balance</span>
            <Landmark className="h-5 w-5 text-navy-900" />
          </div>
          {loading ? (
            <>
              <div className="mt-3 h-7 w-28 rounded-lg motion-skeleton" />
              <div className="mt-2 h-3 w-24 rounded motion-skeleton" />
            </>
          ) : (
            <>
              <p className="mt-3 text-xl font-extrabold text-navy-900">
                {formatNaira(summary?.opening_balance)}
              </p>
              <p className="mt-1.5 text-[11px] text-slate-500">
                {summary?.opening_date ? `Verified ${formatDate(summary.opening_date)}` : 'Not set yet'}
              </p>
            </>
          )}
        </div>

        <div className="motion-card rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-gold-400/60 hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Approved Contributions</span>
            <ArrowDownLeft className="h-5 w-5 text-emerald-600" />
          </div>
          {loading ? (
            <div className="mt-3 h-7 w-28 rounded-lg motion-skeleton" />
          ) : (
            <p className="mt-3 text-xl font-extrabold text-emerald-700">
              {formatNaira(summary?.monthly_contribution_income)}
            </p>
          )}
          <p className="mt-1.5 text-[11px] text-slate-500">Verified member payments</p>
        </div>

        <div className="motion-card rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-gold-400/60 hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Other Income</span>
            <Sparkles className="h-5 w-5 text-gold-600" />
          </div>
          {loading ? (
            <div className="mt-3 h-7 w-28 rounded-lg motion-skeleton" />
          ) : (
            <p className="mt-3 text-xl font-extrabold text-navy-900">
              {formatNaira(summary?.other_income)}
            </p>
          )}
          <p className="mt-1.5 text-[11px] text-slate-500">Donations &amp; special funds</p>
        </div>

        <div className="motion-card rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-gold-400/60 hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Total Expenses</span>
            <ArrowUpRight className="h-5 w-5 text-rose-600" />
          </div>
          {loading ? (
            <div className="mt-3 h-7 w-28 rounded-lg motion-skeleton" />
          ) : (
            <p className="mt-3 text-xl font-extrabold text-rose-700">
              {formatNaira(summary?.total_expenses)}
            </p>
          )}
          <p className="mt-1.5 text-[11px] text-slate-500">Recorded association spending</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-600">Month</label>
          <select
            value={filterMonth}
            onChange={(e) => setFilterMonth(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-navy-900"
          >
            <option value="">All Months</option>
            {MONTH_OPTIONS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-600">Year</label>
          <select
            value={filterYear}
            onChange={(e) => setFilterYear(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-navy-900"
          >
            <option value="">All Years</option>
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-600">Transaction Type</label>
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-navy-900"
          >
            <option value="all">All Transactions</option>
            <option value="income">Income Only</option>
            <option value="expense">Expenses Only</option>
          </select>
        </div>

        {(filterMonth || filterYear || filterType !== 'all') && (
          <button
            type="button"
            onClick={() => {
              setFilterMonth('');
              setFilterYear('');
              setFilterType('all');
            }}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            Clear Filters
          </button>
        )}
      </div>

      {/* Recharts Bar Chart */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-2">
          <Banknote className="h-5 w-5 text-navy-900" />
          <h2 className="text-base font-bold text-navy-900">Income vs. Expenses by Period</h2>
        </div>
        {loading ? (
          <div className="flex h-56 flex-col items-center justify-center gap-2.5 rounded-xl border border-slate-100 bg-slate-50/70 text-xs text-slate-500">
            <Loader2 className="h-6 w-6 animate-spin text-navy-900" />
            <span>Loading financial chart...</span>
          </div>
        ) : chartData.length === 0 ? (
          <div className="flex h-56 items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400">
            No financial transactions match the selected filters.
          </div>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="period" tick={{ fontSize: 12 }} />
                <YAxis
                  tick={{ fontSize: 12 }}
                  tickFormatter={(v) =>
                    v >= 1_000_000
                      ? `₦${(v / 1_000_000).toFixed(1)}M`
                      : v >= 1_000
                        ? `₦${Math.round(v / 1_000)}k`
                        : `₦${v}`
                  }
                />
                <Tooltip formatter={(val) => formatNaira(val)} />
                <Legend />
                <Bar dataKey="Income" fill="#0F2342" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Expenses" fill="#D49B28" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Approved Income & Expense Tables */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h3 className="mb-4 text-base font-bold text-navy-900">Approved Income Ledger</h3>
          {loading ? (
            <SkeletonRows rows={5} />
          ) : incomeTx.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">No approved income entries match filters.</p>
          ) : (
            <div className="max-h-96 overflow-x-auto overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 uppercase text-slate-500">
                    <th className="py-2.5 pr-3">Date</th>
                    <th className="py-2.5 px-3">Title / Source</th>
                    <th className="py-2.5 pl-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {incomeTx.map((tx) => (
                    <tr key={tx.id}>
                      <td className="py-3 pr-3 text-slate-500">
                        {tx.transaction_date ? formatDate(tx.transaction_date) : '—'}
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-semibold text-navy-900">{tx.title}</p>
                        <StatusBadge
                          status="platform"
                          label={(tx.source || 'platform').replace(/_/g, ' ')}
                        />
                      </td>
                      <td className="py-3 pl-3 text-right font-bold text-emerald-700">
                        {formatNaira(tx.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h3 className="mb-4 text-base font-bold text-navy-900">Association Expenses</h3>
          {loading ? (
            <SkeletonRows rows={5} />
          ) : filteredExpenses.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">No expenses match filters.</p>
          ) : (
            <div className="max-h-96 overflow-x-auto overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 uppercase text-slate-500">
                    <th className="py-2.5 pr-3">Date</th>
                    <th className="py-2.5 px-3">Expense &amp; Category</th>
                    <th className="py-2.5 pl-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredExpenses.map((exp) => (
                    <tr key={exp.id}>
                      <td className="py-3 pr-3 text-slate-500">{formatDate(exp.expense_date)}</td>
                      <td className="py-3 px-3">
                        <p className="font-semibold text-navy-900">{exp.title}</p>
                        <span className="text-[11px] text-slate-500">{exp.category}</span>
                      </td>
                      <td className="py-3 pl-3 text-right font-bold text-rose-700">
                        {formatNaira(exp.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <OpeningBalanceModal
        open={openingModalOpen}
        onClose={() => setOpeningModalOpen(false)}
        existingSummary={summary}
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
