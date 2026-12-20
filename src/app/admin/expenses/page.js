'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  FileText,
  Landmark,
  Plus,
} from 'lucide-react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { useProfile } from '@/components/providers/ProfileProvider';
import { canUserPerform } from '@/lib/constants';
import { useToast } from '@/components/ui/ToastProvider';
import {
  exportToCSV,
  exportToExcel,
  exportToPDF,
  formatDate,
  formatNaira,
} from '@/lib/formatters';
import {
  AddFinancialEntryModal,
  OpeningBalanceModal,
} from '@/components/financials/FinancialActionModals';
import FinancialReportsTab from '@/components/financials/FinancialReportsTab';

export default function AdminExpensesPage() {
  const { role, permissions } = useProfile();
  const toast = useToast();
  const [activeTab, setActiveTab] = useState('expenses');
  const [summary, setSummary] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [filterType, setFilterType] = useState('all');

  const [openingModalOpen, setOpeningModalOpen] = useState(false);
  const [entryModalOpen, setEntryModalOpen] = useState(false);

  const load = useCallback(async () => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    const [sumRes, expRes, txRes] = await Promise.all([
      fetch('/api/financial-summary', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : { summary: null }))
        .then((d) => ({ data: d.summary || null }))
        .catch(() => ({ data: null })),
      supabase.from('expenses').select('*').order('expense_date', { ascending: false }),
      supabase.from('financial_transactions').select('*').order('transaction_date', { ascending: false }),
    ]);
    setSummary(sumRes.data || null);
    setExpenses(expRes.data || []);
    setTransactions(txRes.data || []);
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('tab') === 'reports') {
        setActiveTab('reports');
      }
    }
    load();
  }, [load]);

  const filteredTx = useMemo(() => {
    return transactions.filter((t) => {
      if (filterType !== 'all' && t.transaction_type !== filterType) return false;
      if (startDate && t.transaction_date && t.transaction_date < startDate) return false;
      if (endDate && t.transaction_date && t.transaction_date > endDate) return false;
      return true;
    });
  }, [transactions, startDate, endDate, filterType]);

  const canSetOpening = canUserPerform(role, permissions, 'set_opening_balance');
  const hasOpening = Number(summary?.opening_balance || 0) > 0;
  const canAddIncome = canUserPerform(role, permissions, 'add_income');
  const canAddExpense = canUserPerform(role, permissions, 'add_expense');
  const canAddEntry = canAddIncome || canAddExpense;
  const canExport = canUserPerform(role, permissions, 'export_reports');
  const canViewReports = canUserPerform(role, permissions, 'view_financial_reports');

  const filteredExpenses = useMemo(() => {
    return expenses.filter((e) => {
      if (startDate && e.expense_date && e.expense_date < startDate) return false;
      if (endDate && e.expense_date && e.expense_date > endDate) return false;
      return true;
    });
  }, [expenses, startDate, endDate]);

  const handleExport = (type) => {
    if (!canExport) {
      toast.error('You do not have permission to export financial reports.');
      return;
    }

    const rows = filteredTx.map((t) => ({
      Date: t.transaction_date || '—',
      Type: t.transaction_type.toUpperCase(),
      Category: t.category,
      Title: t.title,
      Source: (t.source || 'platform').replace(/_/g, ' '),
      Amount_NGN: Number(t.amount),
    }));

    if (type === 'csv') {
      exportToCSV(rows, 'pssmx-expols-financial-report.csv');
      toast.success('CSV financial report exported.');
    }
    if (type === 'xlsx') {
      exportToExcel(rows, 'pssmx-expols-financial-report.xlsx', 'Ledger');
      toast.success('Excel financial report exported.');
    }
    if (type === 'pdf') {
      exportToPDF({
        title: 'Financial Ledger Report',
        subtitle: `Period: ${startDate || 'Start'} to ${endDate || 'Present'} | Available Balance: ${formatNaira(summary?.current_balance)}`,
        columns: ['Date', 'Type', 'Category', 'Title', 'Source', 'Amount (NGN)'],
        rows: rows.map((r) => [
          r.Date,
          r.Type,
          r.Category,
          r.Title,
          r.Source,
          Number(r.Amount_NGN).toLocaleString(),
        ]),
        filename: 'pssmx-expols-financial-report.pdf',
      });
      toast.success('PDF financial report exported.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-navy-900">Financial Management &amp; Reports</h1>
          <p className="text-xs text-slate-500">
            Manage opening balance, record association income or expenses, and export audited statements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap shrink-0">
          {(canSetOpening && (!hasOpening || role === 'super_admin')) && (
            <button
              type="button"
              onClick={() => setOpeningModalOpen(true)}
              className="motion-btn inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-navy-900 bg-white px-3 py-2 text-xs font-bold text-navy-900 hover:bg-slate-50"
            >
              <Landmark className="h-3.5 w-3.5 shrink-0 text-gold-600" />
              <span>{hasOpening ? 'Correct Opening Balance' : 'Set Opening Balance'}</span>
            </button>
          )}
          {canAddEntry && (
            <button
              type="button"
              onClick={() => setEntryModalOpen(true)}
              className="motion-btn inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-navy-900 px-3 py-2 text-xs font-bold text-white hover:bg-navy-800"
            >
              <Plus className="h-3.5 w-3.5 shrink-0 text-gold-400" />
              <span>Add Financial Entry</span>
            </button>
          )}
        </div>
      </div>

      {/* Live Ledger Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="motion-card rounded-2xl bg-navy-900 p-4 text-white shadow-sm">
          <p className="text-[11px] font-semibold text-slate-300">Current Available Balance</p>
          <p className="mt-1.5 text-xl font-extrabold">{formatNaira(summary?.current_balance)}</p>
        </div>
        <div className="motion-card rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-semibold text-slate-500">Opening Balance</p>
          <p className="mt-1.5 text-lg font-extrabold text-navy-900">{formatNaira(summary?.opening_balance)}</p>
        </div>
        <div className="motion-card rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-semibold text-slate-500">Approved Contributions</p>
          <p className="mt-1.5 text-lg font-extrabold text-emerald-700">{formatNaira(summary?.monthly_contribution_income)}</p>
        </div>
        <div className="motion-card rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-semibold text-slate-500">Other Income</p>
          <p className="mt-1.5 text-lg font-extrabold text-navy-900">{formatNaira(summary?.other_income)}</p>
        </div>
        <div className="motion-card rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-semibold text-slate-500">Total Expenses</p>
          <p className="mt-1.5 text-lg font-extrabold text-rose-700">{formatNaira(summary?.total_expenses)}</p>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab('expenses')}
          className={`border-b-2 px-4 py-2.5 text-xs font-bold transition-colors ${
            activeTab === 'expenses'
              ? 'border-navy-900 text-navy-900'
              : 'border-transparent text-slate-500 hover:text-navy-900'
          }`}
        >
          Expenses ({filteredExpenses.length})
        </button>
        {canViewReports && (
          <button
            type="button"
            onClick={() => setActiveTab('reports')}
            className={`border-b-2 px-4 py-2.5 text-xs font-bold transition-colors ${
              activeTab === 'reports'
                ? 'border-navy-900 text-navy-900'
                : 'border-transparent text-slate-500 hover:text-navy-900'
            }`}
          >
            Financial Reports
          </button>
        )}
      </div>

      {activeTab === 'expenses' && (
        <>

      {/* Filter & Export Controls */}
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap gap-3">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">From Date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">To Date</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">Export Ledger Type</label>
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none"
            >
              <option value="all">All</option>
              <option value="income">Income</option>
              <option value="expense">Expense</option>
            </select>
          </div>
        </div>

        {canExport && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleExport('csv')}
              className="motion-btn inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-100"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => handleExport('xlsx')}
              className="motion-btn inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Export Excel</span>
            </button>
            <button
              type="button"
              onClick={() => handleExport('pdf')}
              className="motion-btn inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Export PDF</span>
            </button>
          </div>
        )}
      </div>

      {/* Expenses Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-base font-bold text-navy-900">Recorded Expenses</h2>
        {filteredExpenses.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-400">No expenses recorded for this period.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 uppercase text-slate-500">
                  <th className="py-3 pr-4">Date</th>
                  <th className="py-3 px-4">Title</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Vendor / Recipient</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 pl-4 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredExpenses.map((e) => (
                  <tr key={e.id}>
                    <td className="py-3 pr-4 text-slate-500">{formatDate(e.expense_date)}</td>
                    <td className="py-3 px-4 font-semibold text-navy-900">{e.title}</td>
                    <td className="py-3 px-4">{e.category}</td>
                    <td className="py-3 px-4 text-slate-600">{e.vendor || '—'}</td>
                    <td className="py-3 px-4 text-slate-600">{e.payment_method || '—'}</td>
                    <td className="py-3 pl-4 text-right font-bold text-rose-700">
                      {formatNaira(e.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
        </>
      )}

      {activeTab === 'reports' && canViewReports && (
        <FinancialReportsTab canExport={canExport} />
      )}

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
        defaultType="expense"
        onSuccess={load}
      />
    </div>
  );
}
