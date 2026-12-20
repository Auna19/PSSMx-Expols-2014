'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Eye, FileText, X, XCircle } from 'lucide-react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { formatDate, formatNaira } from '@/lib/formatters';
import StatusBadge from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/ToastProvider';

export default function AdminPaymentsPage() {
  const toast = useToast();
  const [submissions, setSubmissions] = useState([]);
  const [filter, setFilter] = useState('all');
  const [selected, setSelected] = useState(null);
  const [receiptUrl, setReceiptUrl] = useState('');
  const [reason, setReason] = useState('');
  const [processing, setProcessing] = useState(false);
  const [feedback, setFeedback] = useState('');

  const load = async () => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    const { data } = await supabase
      .from('payment_submissions')
      .select(`
        *,
        member:profiles!member_id(id, first_name, last_name, email, phone_number),
        reviewer:profiles!reviewed_by(first_name, last_name)
      `)
      .order('created_at', { ascending: false });
    setSubmissions(data || []);
  };

  useEffect(() => {
    load();
  }, []);

  const openReview = async (sub) => {
    setSelected(sub);
    setReason('');
    setReceiptUrl('');
    if (sub.receipt_url && sub.member_id && sub.receipt_url.startsWith(`${sub.member_id}/`)) {
      const supabase = createClient();
      const { data } = await supabase.storage
        .from('receipts')
        .createSignedUrl(sub.receipt_url, 300);
      if (data?.signedUrl) setReceiptUrl(data.signedUrl);
    }
  };

  const handleApprove = async () => {
    if (!selected) return;
    setProcessing(true);
    setFeedback('');
    try {
      const res = await fetch('/api/admin/payments/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'approve',
          submission_id: selected.id,
          notes: reason.trim() || null,
        }),
      });
      const json = await res.json();
      setProcessing(false);
      if (!res.ok) {
        const msg = json.error || 'Approval failed.';
        setFeedback(`Error: ${msg}`);
        toast.error(msg, 'Approval Failed');
      } else {
        toast.success('Payment approved and contribution months cleared.');
        setSelected(null);
        await load();
      }
    } catch (err) {
      setProcessing(false);
      const msg = err.message || 'Approval failed.';
      setFeedback(`Error: ${msg}`);
      toast.error(msg, 'Approval Failed');
    }
  };

  const handleReject = async (requiresResubmission) => {
    if (!selected) return;
    if (!reason.trim()) {
      setFeedback('Please provide a reason for rejection or resubmission.');
      return;
    }
    setProcessing(true);
    setFeedback('');
    try {
      const res = await fetch('/api/admin/payments/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'reject',
          submission_id: selected.id,
          reason: reason.trim(),
          requires_resubmission: requiresResubmission,
        }),
      });
      const json = await res.json();
      setProcessing(false);
      if (!res.ok) {
        const msg = json.error || 'Action failed.';
        setFeedback(`Error: ${msg}`);
        toast.error(msg, 'Action Failed');
      } else {
        toast.info(requiresResubmission ? 'Returned for resubmission.' : 'Payment rejected.');
        setSelected(null);
        await load();
      }
    } catch (err) {
      setProcessing(false);
      const msg = err.message || 'Action failed.';
      setFeedback(`Error: ${msg}`);
      toast.error(msg, 'Action Failed');
    }
  };

  const filtered = filter === 'all' ? submissions : submissions.filter((s) => s.status === filter);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Payment Verification</h1>
        <p className="text-xs text-slate-500">
          Review uploaded receipts, verify amounts, and approve or reject member contributions.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {['all', 'pending', 'approved', 'rejected', 'requires_resubmission'].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setFilter(st)}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold capitalize ${
              filter === st
                ? 'bg-navy-900 text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {st.replace(/_/g, ' ')}
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        {filtered.length === 0 ? (
          <p className="py-10 text-center text-xs text-slate-400">
            No payment submissions in this status.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase">
                  <th className="py-3 pr-4">Member</th>
                  <th className="py-3 px-4">Months</th>
                  <th className="py-3 px-4">Amount</th>
                  <th className="py-3 px-4">Payment Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 pl-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 pr-4">
                      <p className="font-bold text-navy-900">
                        {s.member?.first_name} {s.member?.last_name}
                      </p>
                      <p className="text-[11px] text-slate-500">{s.member?.email}</p>
                    </td>
                    <td className="py-3.5 px-4 max-w-xs">
                      <span className="font-medium text-slate-700">
                        {(s.selected_months || []).map((m) => m.label).join(', ')}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-bold text-navy-900">
                      {formatNaira(s.total_amount)}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">{formatDate(s.payment_date)}</td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={s.status} />
                      {s.reviewer && (
                        <p className="mt-1 text-[10px] text-slate-400">
                          By {s.reviewer.first_name} {s.reviewer.last_name}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 pl-4 text-right">
                      <button
                        type="button"
                        onClick={() => openReview(s)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-navy-900 hover:bg-slate-100"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Review</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Review Modal */}
      {selected && (
        <div className="motion-fade-in fixed inset-0 z-[70] flex items-center justify-center bg-navy-950/75 p-4 backdrop-blur-xs">
          <div className="motion-scale-in max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-navy-900">
                  Review Payment — {selected.member?.first_name} {selected.member?.last_name}
                </h3>
                <p className="text-xs text-slate-500">
                  {selected.month_count} Month(s) • {formatNaira(selected.total_amount)}
                </p>
              </div>
              <button type="button" onClick={() => setSelected(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            {feedback && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                {feedback}
              </div>
            )}

            <div className="grid gap-4 rounded-xl bg-slate-50 p-4 text-xs sm:grid-cols-2">
              <div>
                <span className="text-slate-500">Months Covered:</span>
                <p className="font-semibold text-navy-900">
                  {(selected.selected_months || []).map((m) => m.label).join(', ')}
                </p>
              </div>
              <div>
                <span className="text-slate-500">Payment Reference:</span>
                <p className="font-mono font-semibold text-navy-900">
                  {selected.payment_reference || 'None'}
                </p>
              </div>
              <div>
                <span className="text-slate-500">Payment Date:</span>
                <p className="font-semibold">{formatDate(selected.payment_date)}</p>
              </div>
              <div>
                <span className="text-slate-500">Member Note:</span>
                <p className="font-semibold">{selected.note || 'None'}</p>
              </div>
            </div>

            {/* Receipt Preview */}
            <div className="mt-4">
              <p className="mb-2 text-xs font-bold text-slate-700">Uploaded Receipt</p>
              {receiptUrl ? (
                selected.receipt_name?.toLowerCase().endsWith('.pdf') ? (
                  <a
                    href={receiptUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-navy-900"
                  >
                    <FileText className="h-4 w-4" />
                    <span>Open PDF Receipt ({selected.receipt_name})</span>
                  </a>
                ) : (
                  <img
                    src={receiptUrl}
                    alt="Payment Receipt"
                    className="max-h-72 w-full rounded-xl border border-slate-200 object-contain bg-slate-100"
                  />
                )
              ) : (
                <p className="text-xs text-slate-400">Loading receipt preview...</p>
              )}
            </div>

            {selected.status === 'pending' && (
              <div className="mt-5 space-y-4 border-t border-slate-100 pt-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Approval Note or Rejection Reason
                  </label>
                  <textarea
                    rows={2}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Optional for approval; required for rejection..."
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none"
                  />
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => handleReject(true)}
                    className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-bold text-amber-800 hover:bg-amber-100"
                  >
                    Request Resubmission
                  </button>
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => handleReject(false)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
                  >
                    <XCircle className="h-4 w-4" />
                    <span>Reject</span>
                  </button>
                  <button
                    type="button"
                    disabled={processing}
                    onClick={handleApprove}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Approve &amp; Clear Months</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
