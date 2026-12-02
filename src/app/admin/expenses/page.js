'use client';

import { useEffect, useMemo, useState } from 'react';
import { Download, FileSpreadsheet, FileText, Plus, X } from 'lucide-react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { useProfile } from '@/components/providers/ProfileProvider';
import { EXPENSE_CATEGORIES, validateUploadFile } from '@/lib/constants';
import UploadInfoHint from '@/components/ui/UploadInfoHint';
import { useToast } from '@/components/ui/ToastProvider';
import {
  exportToCSV,
  exportToExcel,
  exportToPDF,
  formatDate,
  formatNaira,
} from '@/lib/formatters';

export default function AdminExpensesPage() {
  const { profile } = useProfile();
  const toast = useToast();
  const [expenses, setExpenses] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    title: '',
    category: EXPENSE_CATEGORIES[0],
    description: '',
    amount: '',
    expense_date: new Date().toISOString().slice(0, 10),
    payment_method: 'Bank Transfer',
    vendor: '',
    notes: '',
  });
  const [receiptFile, setReceiptFile] = useState(null);
  const [receiptError, setReceiptError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    const [expRes, txRes] = await Promise.all([
      supabase.from('expenses').select('*').order('expense_date', { ascending: false }),
      supabase.from('financial_transactions').select('*').order('transaction_date', { ascending: false }),
    ]);
    setExpenses(expRes.data || []);
    setTransactions(txRes.data || []);
  };

  useEffect(() => {
    load();
  }, []);

  const filteredTx = useMemo(() => {
    return transactions.filter((t) => {
      if (startDate && t.transaction_date && t.transaction_date < startDate) return false;
      if (endDate && t.transaction_date && t.transaction_date > endDate) return false;
      return true;
    });
  }, [transactions, startDate, endDate]);

  const handleAddExpense = async (e) => {
    e.preventDefault();
    if (!form.title || !form.amount) return;
    setSaving(true);
    const supabase = createClient();

    let receiptUrl = null;
    if (receiptFile) {
      const path = `expenses/${Date.now()}-${receiptFile.name}`;
      const { error } = await supabase.storage.from('documents').upload(path, receiptFile);
      if (!error) receiptUrl = path;
    }

    const { data: exp, error: expErr } = await supabase
      .from('expenses')
      .insert({
        title: form.title.trim(),
        category: form.category,
        description: form.description.trim() || null,
        amount: Number(form.amount),
        expense_date: form.expense_date,
        payment_method: form.payment_method,
        vendor: form.vendor.trim() || null,
        receipt_url: receiptUrl,
        notes: form.notes.trim() || null,
        source: 'platform',
        created_by: profile?.id,
      })
      .select('id')
      .single();

    if (!expErr && exp) {
      await supabase.from('financial_transactions').insert({
        transaction_type: 'expense',
        category: form.category,
        title: form.title.trim(),
        description: form.description.trim() || null,
        amount: Number(form.amount),
        transaction_date: form.expense_date,
        source: 'expense',
        reference_id: exp.id,
        created_by: profile?.id,
      });

      await supabase.from('audit_logs').insert({
        actor_id: profile?.id,
        action: 'create_expense',
        entity_type: 'expense',
        entity_id: exp.id,
        details: { amount: Number(form.amount), category: form.category },
      });
    }

    setSaving(false);
    setModalOpen(false);
    toast.success('Expense recorded in financial ledger.');
    setForm({
      title: '',
      category: EXPENSE_CATEGORIES[0],
      description: '',
      amount: '',
      expense_date: new Date().toISOString().slice(0, 10),
      payment_method: 'Bank Transfer',
      vendor: '',
      notes: '',
    });
    setReceiptFile(null);
    await load();
  };

  const handleExport = (type) => {
    const rows = filteredTx.map((t) => ({
      Date: t.transaction_date || 'Historical',
      Type: t.transaction_type.toUpperCase(),
      Category: t.category,
      Title: t.title,
      Source: t.source,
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
        subtitle: `Period: ${startDate || 'Start'} to ${endDate || 'Present'}`,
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
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Expenses &amp; Financial Reports</h1>
          <p className="text-xs text-slate-500">
            Record association expenses and export audited CSV, Excel, or PDF financial statements.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-navy-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-navy-800"
        >
          <Plus className="h-4 w-4" />
          <span>Add Expense</span>
        </button>
      </div>

      {/* Export Controls */}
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
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => handleExport('csv')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-100"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => handleExport('xlsx')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Export Excel</span>
          </button>
          <button
            type="button"
            onClick={() => handleExport('pdf')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      {/* Expenses Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-base font-bold text-navy-900">Recorded Expenses</h2>
        {expenses.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-400">No expenses recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase">
                  <th className="py-3 pr-4">Date</th>
                  <th className="py-3 px-4">Title</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Vendor / Recipient</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 pl-4 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {expenses.map((e) => (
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

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/70 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-navy-900">Record New Expense</h3>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleAddExpense} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Expense Title *</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. Reunion Hall Deposit"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Category *</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none"
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Amount (₦) *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                    placeholder="e.g. 15000"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Date *</label>
                  <input
                    type="date"
                    required
                    value={form.expense_date}
                    onChange={(e) => setForm({ ...form, expense_date: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Payment Method</label>
                  <input
                    type="text"
                    value={form.payment_method}
                    onChange={(e) => setForm({ ...form, payment_method: e.target.value })}
                    placeholder="e.g. Bank Transfer, Cash"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Recipient / Vendor</label>
                <input
                  type="text"
                  value={form.vendor}
                  onChange={(e) => setForm({ ...form, vendor: e.target.value })}
                  placeholder="e.g. Minna Catering Services"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Description</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Brief expense details..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
                />
              </div>
              <div>
                <div className="mb-1.5 flex items-center gap-2">
                  <label className="block text-xs font-semibold text-slate-700">Supporting Receipt</label>
                  <UploadInfoHint text="Required size: 250 KB – 300 KB (max 300 KB). Accepted formats: Image or PDF." />
                </div>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const check = validateUploadFile(f, 'Supporting receipt');
                    if (!check.valid) {
                      setReceiptError(check.error);
                      e.target.value = '';
                      return;
                    }
                    setReceiptError('');
                    setReceiptFile(f);
                  }}
                  className="text-xs"
                />
                {receiptError && (
                  <p className="mt-1 text-xs font-semibold text-rose-600">{receiptError}</p>
                )}
              </div>
              <button
                type="submit"
                disabled={saving}
                className="w-full rounded-xl bg-navy-900 py-2.5 text-xs font-bold text-white hover:bg-navy-800 disabled:opacity-60"
              >
                {saving ? 'Recording Expense...' : 'Save Expense'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
