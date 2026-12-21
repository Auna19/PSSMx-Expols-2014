'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Copy,
  FileUp,
  History,
  Plus,
  Receipt,
  X,
} from 'lucide-react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { useProfile } from '@/components/providers/ProfileProvider';
import {
  DEFAULT_SITE_CONTENT,
  MONTHLY_DUES_AMOUNT,
  generateContributionMonths,
  validateUploadFile,
} from '@/lib/constants';
import { compressImageIfNeeded } from '@/lib/image-compress';
import UploadInfoHint from '@/components/ui/UploadInfoHint';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { formatDate, formatNaira } from '@/lib/formatters';
import StatusBadge from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/ToastProvider';

export default function MyContributionsPage() {
  const { profile, loading: profileLoading } = useProfile();
  const toast = useToast();
  const [selectedYear, setSelectedYear] = useState(2026);
  const [monthsRecords, setMonthsRecords] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [bankDetails, setBankDetails] = useState(null);
  const [bankLoading, setBankLoading] = useState(true);
  const [copiedAccount, setCopiedAccount] = useState(false);
  const [loading, setLoading] = useState(true);

  // Payment Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState([]);
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [receiptFile, setReceiptFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const allSchedule = useMemo(() => generateContributionMonths(2028, 12), []);

  useEffect(() => {
    let active = true;
    const loadBankDetails = async () => {
      if (!isSupabaseConfigured()) {
        if (active) {
          setBankDetails(DEFAULT_SITE_CONTENT.contact);
          setBankLoading(false);
        }
        return;
      }
      try {
        const supabase = createClient();
        const { data } = await supabase
          .from('site_settings')
          .select('value')
          .eq('key', 'contact')
          .maybeSingle();
        if (active) {
          setBankDetails(
            data?.value
              ? { ...DEFAULT_SITE_CONTENT.contact, ...data.value }
              : DEFAULT_SITE_CONTENT.contact
          );
        }
      } catch {
        if (active) setBankDetails(DEFAULT_SITE_CONTENT.contact);
      } finally {
        if (active) setBankLoading(false);
      }
    };
    loadBankDetails();
    return () => {
      active = false;
    };
  }, []);

  const loadData = async () => {
    if (profileLoading) return;
    if (!profile?.id || !isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    const supabase = createClient();
    const [cmRes, subRes] = await Promise.all([
      supabase
        .from('contribution_months')
        .select('*')
        .eq('member_id', profile.id)
        .order('year', { ascending: true })
        .order('month', { ascending: true }),
      supabase
        .from('payment_submissions')
        .select('*')
        .eq('member_id', profile.id)
        .order('created_at', { ascending: false }),
    ]);
    setMonthsRecords(cmRes.data || []);
    setSubmissions(subRes.data || []);
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, [profile?.id, profileLoading]);

  const recordMap = useMemo(() => {
    const map = new Map();
    for (const r of monthsRecords) {
      map.set(`${r.year}-${String(r.month).padStart(2, '0')}`, r);
    }
    return map;
  }, [monthsRecords]);

  const yearMonths = allSchedule.filter((m) => m.year === selectedYear);

  const availableToPay = useMemo(() => {
    return allSchedule.filter((m) => {
      const rec = recordMap.get(m.key);
      return !rec || rec.status === 'unpaid' || rec.status === 'rejected';
    });
  }, [allSchedule, recordMap]);

  const toggleMonthKey = (key) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const quickSelectCount = (count) => {
    setSelectedKeys(availableToPay.slice(0, count).map((m) => m.key));
  };

  const handleSubmitPayment = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!profile?.id) {
      setError('Your profile is still loading. Please wait a moment and try again.');
      return;
    }
    if (selectedKeys.length === 0) {
      setError('Please select at least one outstanding month.');
      return;
    }
    if (!receiptFile) {
      setError('Please upload your payment receipt (image or PDF).');
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      const ext = receiptFile.name.split('.').pop();
      const filePath = `${profile.id}/${Date.now()}.${ext}`;

      const { error: upErr } = await supabase.storage
        .from('receipts')
        .upload(filePath, receiptFile);

      if (upErr) {
        setError(`Receipt upload failed: ${upErr.message}`);
        setSubmitting(false);
        return;
      }

      const selectedMonthObjects = selectedKeys.map((key) => {
        const found = allSchedule.find((m) => m.key === key);
        return { year: found.year, month: found.month, label: found.label };
      });

      const submitRes = await fetch('/api/contributions/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          selected_months: selectedMonthObjects,
          payment_date: paymentDate,
          payment_reference: reference.trim() || null,
          receipt_url: filePath,
          note: note.trim() || null,
        }),
      });
      const submitJson = await submitRes.json();

      if (!submitRes.ok) {
        setError(submitJson.error || 'Could not submit payment.');
        setSubmitting(false);
        return;
      }

      setSuccess('Payment evidence submitted! An administrator will review and verify it.');
      toast.success('Payment evidence submitted for verification.');
      setSelectedKeys([]);
      setReference('');
      setNote('');
      setReceiptFile(null);
      await loadData();
      setTimeout(() => {
        setModalOpen(false);
        setSuccess('');
      }, 1500);
    } catch (err) {
      setError(err.message || 'Submission failed.');
    }
    setSubmitting(false);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">My Contributions</h1>
          <p className="text-xs text-slate-500">
            Monthly dues are ₦1,000/month starting July 2026. Submit your payment receipt for
            verification.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            quickSelectCount(1);
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-navy-900 px-5 py-3 text-xs font-bold text-white shadow-sm hover:bg-navy-800"
        >
          <Plus className="h-4 w-4" />
          <span>Submit Payment</span>
        </button>
      </div>

      {/* Official Association Bank Account Card */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-gold-400/40 bg-navy-900 p-5 text-white shadow-sm sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-gold-500/20 p-2.5 text-gold-400">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-gold-400">
              Official Association Account
            </p>
            {bankLoading ? (
              <div className="mt-1.5 space-y-1.5" aria-busy="true" aria-label="Loading account details">
                <div className="h-4 w-56 animate-pulse rounded bg-white/15" />
                <div className="h-3 w-44 animate-pulse rounded bg-white/10" />
              </div>
            ) : (
              <>
                <p className="mt-1 text-sm font-bold text-white">
                  {bankDetails?.bank_name || 'Association Bank'} &bull;{' '}
                  <span className="font-mono text-gold-400">
                    {bankDetails?.account_number || 'Contact Secretariat'}
                  </span>
                </p>
                <p className="text-xs text-slate-300">
                  {bankDetails?.account_name || 'PSSMx Expols 2014 Alumni Association'}
                </p>
              </>
            )}
          </div>
        </div>
        {!bankLoading && bankDetails?.account_number && (
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(bankDetails.account_number).catch(() => {});
              setCopiedAccount(true);
              toast.success('Account number copied to clipboard.');
              setTimeout(() => setCopiedAccount(false), 2000);
            }}
            className="motion-btn inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-gold-500 px-4 py-2.5 text-xs font-bold text-navy-950 hover:bg-gold-400"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>{copiedAccount ? 'Copied!' : 'Copy Account Number'}</span>
          </button>
        )}
      </div>

      {/* Year-Based Monthly Contribution Tracker */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-navy-900">Monthly Contribution Tracker</h2>
          <div className="flex gap-2">
            {[2026, 2027, 2028].map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => setSelectedYear(yr)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  selectedYear === yr
                    ? 'bg-navy-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {yr}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 pr-4">Month</th>
                <th className="py-3 px-4">Amount</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Record Type</th>
                <th className="py-3 pl-4">Payment Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {yearMonths.map((m) => {
                const rec = recordMap.get(m.key);
                const status = rec?.status || 'unpaid';
                return (
                  <tr key={m.key} className="hover:bg-slate-50/70">
                    <td className="py-3.5 pr-4 font-semibold text-navy-900">{m.label}</td>
                    <td className="py-3.5 px-4 text-slate-700">
                      {formatNaira(rec?.amount || MONTHLY_DUES_AMOUNT)}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={status} />
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-500">
                      {rec ? (
                        <span>Platform Payment</span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-3.5 pl-4 text-xs text-slate-500">
                      {rec?.payment_date ? formatDate(rec.payment_date) : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payment Submission History */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-2">
          <History className="h-5 w-5 text-navy-900" />
          <h2 className="text-base font-bold text-navy-900">Platform Payment Submissions</h2>
        </div>

        {loading ? (
          <SkeletonRows rows={4} />
        ) : submissions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500">
            No payment submissions yet. Click &ldquo;Submit Payment&rdquo; to pay for one or more
            months.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 pr-4">Submitted</th>
                  <th className="py-3 px-4">Months Covered</th>
                  <th className="py-3 px-4">Amount</th>
                  <th className="py-3 px-4">Reference</th>
                  <th className="py-3 pl-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {submissions.map((sub) => (
                  <tr key={sub.id} className="hover:bg-slate-50/60">
                    <td className="py-3.5 pr-4 text-xs text-slate-600">
                      {formatDate(sub.payment_date)}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-medium text-navy-900">
                      {(sub.selected_months || []).map((x) => x.label).join(', ')}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-navy-900">
                      {formatNaira(sub.total_amount)}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono text-slate-500">
                      {sub.payment_reference || '—'}
                    </td>
                    <td className="py-3.5 pl-4">
                      <StatusBadge status={sub.status} />
                      {sub.rejection_reason && (
                        <p className="mt-1 text-[11px] text-rose-600">{sub.rejection_reason}</p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Submit Payment Modal */}
      {modalOpen && (
        <div className="motion-fade-in fixed inset-0 z-[70] flex items-center justify-center bg-navy-950/70 p-4 backdrop-blur-xs">
          <div className="motion-scale-in max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-8">
            <div className="mb-5 flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <Receipt className="h-5 w-5 text-navy-900" />
                <h3 className="text-lg font-bold text-navy-900">Submit Contribution Payment</h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {error && (
              <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            {success && (
              <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{success}</span>
              </div>
            )}

            <form onSubmit={handleSubmitPayment} className="space-y-5">
              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-700">
                    Select Outstanding Months (₦1,000 each)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {[1, 5, 10, 12].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => quickSelectCount(n)}
                        className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-navy-900 hover:bg-slate-200"
                      >
                        {n} {n === 1 ? 'Month' : 'Months'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid max-h-48 grid-cols-2 gap-2 overflow-y-auto rounded-xl border border-slate-200 p-3 sm:grid-cols-3">
                  {availableToPay.slice(0, 24).map((m) => {
                    const checked = selectedKeys.includes(m.key);
                    return (
                      <label
                        key={m.key}
                        className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                          checked
                            ? 'border-navy-900 bg-navy-900/5 text-navy-900 font-semibold'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleMonthKey(m.key)}
                          className="rounded text-navy-900"
                        />
                        <span>{m.shortLabel}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl bg-navy-900 p-4 text-white">
                <div>
                  <p className="text-xs text-slate-300">Selected Months</p>
                  <p className="text-base font-bold">{selectedKeys.length} Month(s)</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-gold-400">Total Amount</p>
                  <p className="text-xl font-extrabold">
                    {formatNaira(selectedKeys.length * MONTHLY_DUES_AMOUNT)}
                  </p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Payment Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-navy-700"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Payment Reference
                  </label>
                  <input
                    type="text"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="Bank transfer ref / narration"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-navy-700"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center gap-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Upload Payment Receipt (Image or PDF) *
                  </label>
                  <UploadInfoHint text="Images are automatically compressed under 300 KB. Accepted formats: JPG, PNG, or PDF (max 300 KB)." />
                </div>
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-5 text-center hover:border-navy-700">
                  <FileUp className="h-6 w-6 text-slate-500" />
                  <span className="mt-2 text-xs font-semibold text-navy-900">
                    {receiptFile ? receiptFile.name : 'Click to select receipt image or PDF'}
                  </span>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    onChange={async (e) => {
                      const raw = e.target.files?.[0];
                      if (!raw) return;
                      const f = await compressImageIfNeeded(raw, 285);
                      const check = validateUploadFile(f, 'Payment receipt');
                      if (!check.valid) {
                        setError(check.error);
                        e.target.value = '';
                        return;
                      }
                      setError('');
                      setReceiptFile(f);
                    }}
                    className="hidden"
                  />
                </label>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Additional Note
                </label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Any helpful context for the finance officer..."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-navy-700"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || profileLoading || !profile?.id}
                  className="rounded-xl bg-navy-900 px-6 py-2.5 text-xs font-bold text-white hover:bg-navy-800 disabled:opacity-60"
                >
                  {submitting ? 'Submitting...' : 'Submit Payment Evidence'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
