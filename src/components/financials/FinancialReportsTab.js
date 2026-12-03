'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  Loader2,
  RotateCcw,
  Search,
  Users,
  Wallet,
} from 'lucide-react';
import {
  buildContributionReportFilename,
  exportContributionExcelReport,
  exportContributionPDFReport,
  exportToCSV,
  formatDate,
  formatNaira,
  formatReportPeriodLabel,
} from '@/lib/formatters';
import { useToast } from '@/components/ui/ToastProvider';

const PAGE_SIZE = 15;

export default function FinancialReportsTab({ canExport }) {
  const toast = useToast();

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [monthPicker, setMonthPicker] = useState('');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState('detailed'); // 'detailed' | 'summary'
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const [report, setReport] = useState({
    appliedStartDate: null,
    appliedEndDate: null,
    summary: { total_members: 0, total_months: 0, grand_total: 0 },
    memberSummary: [],
    detailedTransactions: [],
  });

  const fetchReport = useCallback(
    async ({ start = '', end = '', q = '', defaultLatest = false } = {}) => {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams();
        if (start) params.set('startDate', start);
        if (end) params.set('endDate', end);
        if (q.trim()) params.set('search', q.trim());
        if (defaultLatest) params.set('defaultLatest', 'true');

        const res = await fetch(`/api/admin/financial-reports?${params.toString()}`);
        const json = await res.json();
        if (!res.ok) {
          setError(json.error || 'Unable to load financial report.');
          toast.error(json.error || 'Unable to load financial report.');
        } else {
          setReport(json);
          if (defaultLatest && json.appliedStartDate && json.appliedEndDate) {
            setStartDate(json.appliedStartDate);
            setEndDate(json.appliedEndDate);
            setMonthPicker(json.appliedStartDate.slice(0, 7));
          }
          setPage(1);
        }
      } catch (err) {
        setError(err.message || 'Failed to retrieve financial report.');
        toast.error(err.message || 'Failed to retrieve financial report.');
      } finally {
        setLoading(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    fetchReport({ defaultLatest: true });
  }, [fetchReport]);

  const handleMonthChange = (val) => {
    setMonthPicker(val);
    if (!val) return;
    const [yStr, mStr] = val.split('-');
    const y = Number(yStr);
    const m = Number(mStr);
    if (y && m) {
      const start = `${yStr}-${mStr}-01`;
      const lastDay = new Date(y, m, 0).getDate();
      const end = `${yStr}-${mStr}-${String(lastDay).padStart(2, '0')}`;
      setStartDate(start);
      setEndDate(end);
      fetchReport({ start, end, q: search });
    }
  };

  const handleApplyFilter = (e) => {
    if (e) e.preventDefault();
    if (startDate && endDate && startDate > endDate) {
      toast.error('Start Date cannot be after End Date.');
      return;
    }
    setMonthPicker('');
    fetchReport({ start: startDate, end: endDate, q: search });
  };

  const handleReset = () => {
    setSearch('');
    setStartDate('');
    setEndDate('');
    setMonthPicker('');
    fetchReport({ defaultLatest: true });
  };

  const periodLabel = formatReportPeriodLabel(report.appliedStartDate, report.appliedEndDate);

  const handleExport = async (kind) => {
    if (!canExport) {
      toast.error('You do not have permission to export financial reports.');
      return;
    }
    if (report.detailedTransactions.length === 0) {
      toast.error('No approved contribution records to export for this period.');
      return;
    }

    setExporting(true);
    try {
      if (kind === 'csv-detailed') {
        const rows = report.detailedTransactions.map((t, idx) => ({
          'S/N': idx + 1,
          'Member Name': t.member_name,
          'Payment Date': t.payment_date ? formatDate(t.payment_date) : 'Unspecified',
          'Contribution Month(s)': t.months_label,
          Category: t.category,
          Source: t.source,
          'Amount Paid (NGN)': t.amount,
        }));
        const filename = buildContributionReportFilename(
          report.appliedStartDate,
          report.appliedEndDate,
          'csv'
        );
        exportToCSV(rows, filename);
        toast.success('Detailed CSV contribution report exported.');
      } else if (kind === 'csv-summary') {
        const rows = report.memberSummary.map((m, idx) => ({
          'S/N': idx + 1,
          'Member Name': m.member_name,
          'Months Covered': m.months_label,
          'Number of Months Paid': m.month_count,
          'Monthly Rate (NGN)': m.monthly_rate,
          'Total Amount Paid (NGN)': m.total_paid,
        }));
        const filename = buildContributionReportFilename(
          report.appliedStartDate,
          report.appliedEndDate,
          'csv',
          'Summary'
        );
        exportToCSV(rows, filename);
        toast.success('Member Summary CSV exported.');
      } else if (kind === 'xlsx') {
        const filename = buildContributionReportFilename(
          report.appliedStartDate,
          report.appliedEndDate,
          'xlsx'
        );
        exportContributionExcelReport({
          periodLabel,
          memberSummary: report.memberSummary,
          detailedTransactions: report.detailedTransactions,
          summary: report.summary,
          filename,
        });
        toast.success('Excel workbook (Summary + Detailed Transactions) exported.');
      } else if (kind === 'pdf') {
        const filename = buildContributionReportFilename(
          report.appliedStartDate,
          report.appliedEndDate,
          'pdf'
        );
        await exportContributionPDFReport({
          periodLabel,
          memberSummary: report.memberSummary,
          detailedTransactions: report.detailedTransactions,
          summary: report.summary,
          filename,
        });
        toast.success('PDF Member Contribution Report exported.');
      }
    } catch (err) {
      toast.error(err.message || 'Export failed.');
    } finally {
      setExporting(false);
    }
  };

  const activeRows = viewMode === 'summary' ? report.memberSummary : report.detailedTransactions;
  const totalPages = Math.max(1, Math.ceil(activeRows.length / PAGE_SIZE));
  const pagedRows = activeRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="space-y-6">
      {/* Filter & Export Controls */}
      <form
        onSubmit={handleApplyFilter}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-bold text-navy-900">
              Approved Member Contribution Reports
            </h2>
            <p className="text-xs text-slate-500">
              Reporting Period: <span className="font-semibold text-navy-900">{periodLabel}</span> •
              Filtered by actual payment date; pending &amp; rejected payments excluded.
            </p>
          </div>

          {canExport && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={exporting || loading}
                onClick={() => handleExport('csv-detailed')}
                className="motion-btn inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-100 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>CSV (Detailed)</span>
              </button>
              <button
                type="button"
                disabled={exporting || loading}
                onClick={() => handleExport('csv-summary')}
                className="motion-btn inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-100 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>CSV (Summary)</span>
              </button>
              <button
                type="button"
                disabled={exporting || loading}
                onClick={() => handleExport('xlsx')}
                className="motion-btn inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>Export Excel</span>
              </button>
              <button
                type="button"
                disabled={exporting || loading}
                onClick={() => handleExport('pdf')}
                className="motion-btn inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-50"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>Export PDF</span>
              </button>
            </div>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              Quick Month
            </label>
            <input
              type="month"
              value={monthPicker}
              onChange={(e) => handleMonthChange(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-navy-900"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              Start Date (Payment Date)
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-navy-900"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              End Date (Payment Date)
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-navy-900"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              Search Member
            </label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Member name..."
                className="w-full rounded-xl border border-slate-200 py-2 pl-8 pr-3 text-xs outline-none focus:border-navy-900"
              />
            </div>
          </div>
          <div className="flex items-end gap-2">
            <button
              type="submit"
              disabled={loading}
              className="motion-btn inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-navy-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-navy-800 disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Filter className="h-3.5 w-3.5" />
              )}
              <span>Apply Filter</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={handleReset}
              title="Reset Filter"
              className="motion-btn inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </form>

      {/* Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="motion-card rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Total Members Who Paid</span>
            <Users className="h-4 w-4 text-navy-900" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-navy-900">
            {loading ? '—' : report.summary.total_members}
          </p>
        </div>
        <div className="motion-card rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Total Contribution Months</span>
            <CalendarRange className="h-4 w-4 text-gold-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-navy-900">
            {loading ? '—' : report.summary.total_months}
          </p>
        </div>
        <div className="motion-card rounded-2xl bg-navy-900 p-5 text-white shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300">
              Total Approved Contributions
            </span>
            <Wallet className="h-4 w-4 text-gold-400" />
          </div>
          <p className="mt-2 text-2xl font-extrabold">
            {loading ? '—' : formatNaira(report.summary.grand_total)}
          </p>
        </div>
      </div>

      {/* View Switcher + Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setViewMode('detailed');
                setPage(1);
              }}
              className={`rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                viewMode === 'detailed'
                  ? 'bg-navy-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Detailed Transactions ({report.detailedTransactions.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('summary');
                setPage(1);
              }}
              className={`rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                viewMode === 'summary'
                  ? 'bg-navy-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Member Summary ({report.memberSummary.length})
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-navy-900" />
            <span>Retrieving approved contribution records...</span>
          </div>
        ) : activeRows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 py-12 text-center">
            <p className="text-sm font-semibold text-navy-900">
              No approved contributions found for this period
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Try widening your date range or clearing the member search filter.
            </p>
          </div>
        ) : viewMode === 'detailed' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 uppercase text-slate-500">
                  <th className="py-3 pr-3">S/N</th>
                  <th className="py-3 px-3">Member Name</th>
                  <th className="py-3 px-3">Payment Date</th>
                  <th className="py-3 px-3">Contribution Month(s)</th>
                  <th className="py-3 px-3">Category</th>
                  <th className="py-3 px-3">Source</th>
                  <th className="py-3 pl-3 text-right">Amount Paid</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagedRows.map((t, idx) => (
                  <tr key={t.id}>
                    <td className="py-3 pr-3 text-slate-400">
                      {(page - 1) * PAGE_SIZE + idx + 1}
                    </td>
                    <td className="py-3 px-3 font-semibold text-navy-900">
                      {t.member_name}
                      {t.data_incomplete && (
                        <span
                          title="Historical record has incomplete month or date metadata"
                          className="ml-2 inline-flex items-center rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700"
                        >
                          Incomplete metadata
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-slate-600">
                      {t.payment_date ? formatDate(t.payment_date) : 'Unspecified'}
                    </td>
                    <td className="py-3 px-3 text-slate-700">{t.months_label}</td>
                    <td className="py-3 px-3 text-slate-600">{t.category}</td>
                    <td className="py-3 px-3 text-slate-600">{t.source}</td>
                    <td className="py-3 pl-3 text-right font-bold text-emerald-700">
                      {formatNaira(t.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200 bg-slate-50 font-bold text-navy-900">
                  <td colSpan={3} className="py-3 pr-3">
                    Total ({report.summary.total_members} Members • {report.summary.total_months} Months)
                  </td>
                  <td colSpan={3} className="py-3 px-3 text-right text-slate-500">
                    Period Grand Total:
                  </td>
                  <td className="py-3 pl-3 text-right text-emerald-700">
                    {formatNaira(report.summary.grand_total)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 uppercase text-slate-500">
                  <th className="py-3 pr-3">S/N</th>
                  <th className="py-3 px-3">Member Name</th>
                  <th className="py-3 px-3">Months Covered</th>
                  <th className="py-3 px-3 text-right">Months Paid</th>
                  <th className="py-3 px-3 text-right">Monthly Rate</th>
                  <th className="py-3 px-3">Payment Date(s)</th>
                  <th className="py-3 pl-3 text-right">Total Paid</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagedRows.map((m, idx) => (
                  <tr key={m.member_id}>
                    <td className="py-3 pr-3 text-slate-400">
                      {(page - 1) * PAGE_SIZE + idx + 1}
                    </td>
                    <td className="py-3 px-3 font-semibold text-navy-900">
                      {m.member_name}
                      {m.transaction_count > 1 && (
                        <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                          {m.transaction_count} payments
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-slate-700">{m.months_label}</td>
                    <td className="py-3 px-3 text-right font-semibold text-navy-900">
                      {m.month_count}
                    </td>
                    <td className="py-3 px-3 text-right text-slate-600">
                      {formatNaira(m.monthly_rate)}
                    </td>
                    <td className="py-3 px-3 text-slate-600">
                      {m.payment_dates.length > 0
                        ? m.payment_dates.map((d) => formatDate(d)).join(', ')
                        : 'Unspecified'}
                    </td>
                    <td className="py-3 pl-3 text-right font-bold text-emerald-700">
                      {formatNaira(m.total_paid)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200 bg-slate-50 font-bold text-navy-900">
                  <td colSpan={3} className="py-3 pr-3">
                    Total Contributors: {report.summary.total_members}
                  </td>
                  <td className="py-3 px-3 text-right">{report.summary.total_months}</td>
                  <td colSpan={2} className="py-3 px-3 text-right text-slate-500">
                    Grand Total Approved:
                  </td>
                  <td className="py-3 pl-3 text-right text-emerald-700">
                    {formatNaira(report.summary.grand_total)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        {/* Pagination */}
        {!loading && totalPages > 1 && (
          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-600">
            <span>
              Page {page} of {totalPages} ({activeRows.length} records)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 font-semibold hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Previous</span>
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 font-semibold hover:bg-slate-50 disabled:opacity-40"
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
