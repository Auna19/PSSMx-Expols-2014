'use client';

const STATUS_STYLES = {
  cleared: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  imported: 'bg-blue-50 text-blue-700 border-blue-200',
  platform: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  requires_resubmission: 'bg-orange-50 text-orange-700 border-orange-200',
  partial: 'bg-amber-50 text-amber-700 border-amber-200',
  rejected: 'bg-rose-50 text-rose-700 border-rose-200',
  suspended: 'bg-rose-50 text-rose-700 border-rose-200',
  failed: 'bg-rose-50 text-rose-700 border-rose-200',
  rolled_back: 'bg-slate-100 text-slate-600 border-slate-300',
  unpaid: 'bg-slate-100 text-slate-600 border-slate-200',
  skipped: 'bg-slate-100 text-slate-600 border-slate-200',
};

const LABELS = {
  cleared: 'Cleared',
  approved: 'Approved',
  active: 'Active',
  completed: 'Completed',
  imported: 'Historical Import',
  platform: 'Platform Payment',
  pending: 'Pending',
  requires_resubmission: 'Resubmission Needed',
  partial: 'Partial',
  rejected: 'Rejected',
  suspended: 'Suspended',
  failed: 'Failed',
  rolled_back: 'Rolled Back',
  unpaid: 'Not Paid',
  skipped: 'Skipped',
};

export default function StatusBadge({ status, label }) {
  const normalized = String(status || 'unpaid').toLowerCase();
  const cls = STATUS_STYLES[normalized] || 'bg-slate-100 text-slate-700 border-slate-200';
  const text = label || LABELS[normalized] || status;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cls}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />
      {text}
    </span>
  );
}
