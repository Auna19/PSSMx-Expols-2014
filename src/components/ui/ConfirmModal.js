'use client';

import { useEffect, useId, useRef } from 'react';
import { AlertTriangle } from 'lucide-react';

export default function ConfirmModal({
  open,
  title = 'Confirm Deletion',
  message = 'Are you sure you want to delete this item? This action cannot be undone.',
  confirmLabel = 'Yes, Delete',
  cancelLabel = 'Cancel',
  variant = 'danger',
  loading = false,
  onConfirm,
  onCancel,
}) {
  const titleId = useId();
  const descId = useId();
  const cancelRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    cancelRef.current?.focus();

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (loading) return;
        e.preventDefault();
        onCancel?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, loading, onCancel]);

  if (!open) return null;

  const isPrimary = variant === 'primary';

  return (
    <div
      onClick={() => {
        if (!loading) onCancel?.();
      }}
      role="presentation"
      className="motion-fade-in fixed inset-0 z-[90] flex items-center justify-center bg-navy-950/70 p-4 backdrop-blur-xs"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        onClick={(e) => e.stopPropagation()}
        className="motion-scale-in w-full max-w-sm overflow-hidden rounded-2xl bg-white p-6 shadow-2xl"
      >
        <div className="flex items-start gap-3">
          <div
            className={`shrink-0 rounded-xl p-2.5 ${
              isPrimary ? 'bg-navy-900/10 text-navy-900' : 'bg-rose-50 text-rose-600'
            }`}
          >
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <h3
              id={titleId}
              className="break-words [overflow-wrap:anywhere] text-base font-bold text-navy-900"
            >
              {title}
            </h3>
            <p
              id={descId}
              className="mt-1 break-words [overflow-wrap:anywhere] text-xs leading-relaxed text-slate-600"
            >
              {message}
            </p>
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-2.5">
          <button
            ref={cancelRef}
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="motion-btn rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`motion-btn rounded-xl px-4 py-2 text-xs font-bold text-white disabled:opacity-60 ${
              isPrimary ? 'bg-navy-900 hover:bg-navy-800' : 'bg-rose-600 hover:bg-rose-700'
            }`}
          >
            {loading ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
