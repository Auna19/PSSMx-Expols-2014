'use client';

import { useEffect, useMemo, useState } from 'react';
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
import { ArrowDownLeft, ArrowUpRight, Landmark, ShieldCheck, Wallet } from 'lucide-react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { formatDate, formatNaira } from '@/lib/formatters';
import StatusBadge from '@/components/ui/StatusBadge';

export default function MemberFinancialsPage() {
  const [summary, setSummary] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isSupabaseConfigured()) {
      setLoading(false);
      return;
    }

    const load = async () => {
      const supabase = createClient();
      const [sumRes, txRes, expRes] = await Promise.all([
        supabase.rpc('get_financial_summary'),
        supabase
          .from('financial_transactions')
          .select('id, transaction_type, category, title, description, amount, transaction_date, source, included_in_opening_balance')
          .order('transaction_date', { ascending: false, nullsFirst: false })
          .limit(100),
        supabase
          .from('expenses')
          .select('id, title, category, description, amount, expense_date, vendor, source')
          .order('expense_date', { ascending: false })
          .limit(100),
      ]);

      setSummary(sumRes.data || null);
      setTransactions(txRes.data || []);
      setExpenses(expRes.data || []);
      setLoading(false);
    };

    load();
  }, []);

  const chartData = useMemo(() => {
    const byMonth = new Map();
    for (const tx of transactions) {
      if (tx.included_in_opening_balance) continue;
      const key = tx.transaction_date ? tx.transaction_date.slice(0, 7) : 'Historical';
      if (!byMonth.has(key)) byMonth.set(key, { period: key, Income: 0, Expenses: 0 });
      const entry = byMonth.get(key);
      if (tx.transaction_type === 'income') entry.Income += Number(tx.amount || 0);
      else entry.Expenses += Number(tx.amount || 0);
    }
    return Array.from(byMonth.values()).sort((a, b) => a.period.localeCompare(b.period));
  }, [transactions]);

  const incomeTx = transactions.filter((t) => t.transaction_type === 'income');

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Financial Overview &amp; Transparency</h1>
          <p className="text-xs text-slate-500">
            Open association ledger for all verified PSSMx Expols (2014 Set) members. Private
            receipts and personal details are protected.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 border border-emerald-200">
          <ShieldCheck className="h-4 w-4" />
          <span>Ledger-Verified Balance</span>
        </span>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="motion-card rounded-2xl bg-navy-900 p-6 text-white shadow-sm hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300">Current Available Balance</span>
            <Wallet className="h-5 w-5 text-gold-400" />
          </div>
          <p className="mt-3 text-3xl font-extrabold">
            {loading ? '—' : formatNaira(summary?.current_balance)}
          </p>
          <p className="mt-2 text-[11px] text-slate-300">
            Opening Balance + Income After Opening − Expenses After Opening
          </p>
        </div>

        <div className="motion-card rounded-2xl border border-slate-200 bg-white p-6 shadow-sm hover:border-gold-400/60 hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Total Approved Income</span>
            <ArrowDownLeft className="h-5 w-5 text-emerald-600" />
          </div>
          <p className="mt-3 text-2xl font-extrabold text-emerald-700">
            {loading ? '—' : formatNaira(summary?.total_approved_income)}
          </p>
          <p className="mt-2 text-[11px] text-slate-500">
            Monthly Dues Income: {formatNaira(summary?.monthly_contribution_income)}
          </p>
        </div>

        <div className="motion-card rounded-2xl border border-slate-200 bg-white p-6 shadow-sm hover:border-gold-400/60 hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Total Expenses</span>
            <ArrowUpRight className="h-5 w-5 text-rose-600" />
          </div>
          <p className="mt-3 text-2xl font-extrabold text-rose-700">
            {loading ? '—' : formatNaira(summary?.total_expenses)}
          </p>
          <p className="mt-2 text-[11px] text-slate-500">
            Opening Balance: {formatNaira(summary?.opening_balance)}
            {summary?.opening_date ? ` (as of ${formatDate(summary.opening_date)})` : ''}
          </p>
        </div>
      </div>

      {/* Recharts Bar Chart */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-2">
          <Landmark className="h-5 w-5 text-navy-900" />
          <h2 className="text-base font-bold text-navy-900">Income vs. Expenses by Period</h2>
        </div>
        {chartData.length === 0 ? (
          <div className="flex h-56 items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400">
            No financial transactions recorded yet.
          </div>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="period" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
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
          {incomeTx.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">No approved income entries yet.</p>
          ) : (
            <div className="max-h-96 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase">
                    <th className="py-2.5 pr-3">Date</th>
                    <th className="py-2.5 px-3">Title / Source</th>
                    <th className="py-2.5 pl-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {incomeTx.map((tx) => (
                    <tr key={tx.id}>
                      <td className="py-3 pr-3 text-slate-500">
                        {tx.transaction_date ? formatDate(tx.transaction_date) : 'Historical'}
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-semibold text-navy-900">{tx.title}</p>
                        <StatusBadge
                          status={tx.source.includes('imported') ? 'imported' : 'platform'}
                          label={tx.source.replace(/_/g, ' ')}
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
          {expenses.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">No expenses recorded yet.</p>
          ) : (
            <div className="max-h-96 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase">
                    <th className="py-2.5 pr-3">Date</th>
                    <th className="py-2.5 px-3">Expense &amp; Category</th>
                    <th className="py-2.5 pl-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {expenses.map((exp) => (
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
    </div>
  );
}
