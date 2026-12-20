'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, FileUp, Landmark, PlusCircle, X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { EXPENSE_CATEGORIES, validateUploadFile } from '@/lib/constants';
import { compressImageIfNeeded } from '@/lib/image-compress';
import { formatDate, formatNaira } from '@/lib/formatters';
import UploadInfoHint from '@/components/ui/UploadInfoHint';
import { useToast } from '@/components/ui/ToastProvider';

export function OpeningBalanceModal({ open, onClose, existingSummary, role, onSuccess }) {
  const toast = useToast();
  const isCorrection = Boolean(existingSummary?.opening_balance_id);
  const [amount, setAmount] = useState('');
  const [correctionMode, setCorrectionMode] = useState('add');
  const [effectiveDate, setEffectiveDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [description, setDescription] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');
  const [receiptFile, setReceiptFile] = useState(null);
  const [confirmStep, setConfirmStep] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setConfirmStep(false);
    setCorrectionReason('');
    setReceiptFile(null);
    setCorrectionMode('add');
    if (isCorrection) {
      setAmount('');
      setEffectiveDate(existingSummary?.opening_date || new Date().toISOString().slice(0, 10));
      setDescription(existingSummary?.opening_description || '');
    } else {
      setAmount('');
      setEffectiveDate(new Date().toISOString().slice(0, 10));
      setDescription('');
    }
  }, [open, isCorrection, existingSummary]);

  if (!open) return null;

  const previousAmount = Number(existingSummary?.opening_balance || 0);
  const enteredAmount = Number(amount || 0);
  const computedNewBalance = isCorrection
    ? correctionMode === 'add'
      ? previousAmount + enteredAmount
      : enteredAmount
    : enteredAmount;

  const handleReview = (e) => {
    e.preventDefault();
    setError('');
    if (amount === '' || Number(amount) < 0) {
      setError('Please enter a valid opening balance amount.');
      return;
    }
    if (!effectiveDate) {
      setError('Please select the effective date.');
      return;
    }
    if (isCorrection && !correctionReason.trim()) {
      setError('Please provide a reason for correcting the opening balance.');
      return;
    }
    setConfirmStep(true);
  };

  const handleSave = async () => {
    setSaving(true);
    setError('');
    try {
      let receiptUrl = null;
      if (receiptFile) {
        const supabase = createClient();
        const path = `opening-balance/${Date.now()}-${receiptFile.name}`;
        const { error: upErr } = await supabase.storage.from('documents').upload(path, receiptFile);
        if (!upErr) receiptUrl = path;
      }

      const res = await fetch('/api/admin/opening-balance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: Number(amount),
          effective_date: effectiveDate,
          description,
          supporting_document_url: receiptUrl,
          correction_reason: isCorrection ? correctionReason : undefined,
          correction_mode: isCorrection ? correctionMode : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Could not save opening balance.');
        toast.error(json.error || 'Could not save opening balance.');
        setSaving(false);
        setConfirmStep(false);
        return;
      }

      toast.success(
        json.corrected
          ? 'Opening balance corrected and logged.'
          : 'Opening balance saved and added to ledger.'
      );
      setConfirmStep(false);
      onSuccess?.();
      onClose();
    } catch (err) {
      setError(err.message || 'Save failed.');
    }
    setSaving(false);
  };

  return (
    <div
      onClick={onClose}
      className="motion-fade-in fixed inset-0 z-[70] flex items-center justify-center bg-navy-950/70 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="motion-scale-in max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-6"
      >
        <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Landmark className="h-5 w-5 text-navy-900" />
            <h3 className="text-base font-bold text-navy-900">
              {isCorrection ? 'Correct Opening Balance' : 'Set Opening Balance'}
            </h3>
          </div>
          <button type="button" onClick={onClose}>
            <X className="h-5 w-5 text-slate-400" />
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        {isCorrection && role !== 'super_admin' ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
            An opening balance of <strong>{formatNaira(existingSummary?.opening_balance)}</strong> is
            already recorded. Only the <strong>Super Admin</strong> can perform an authorised
            correction.
          </div>
        ) : confirmStep ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 p-4 text-xs space-y-2 border border-slate-200">
              <p className="font-bold text-navy-900">Please confirm this Opening Balance:</p>
              {isCorrection && (
                <>
                  <p>
                    Previous Opening Balance: <strong>{formatNaira(previousAmount)}</strong>
                  </p>
                  <p>
                    {correctionMode === 'add' ? 'Amount Added:' : 'Replacement Amount:'}{' '}
                    <strong>{formatNaira(enteredAmount)}</strong>
                  </p>
                </>
              )}
              <p>
                {isCorrection ? 'New Opening Balance:' : 'Opening Balance:'}{' '}
                <strong className="text-navy-900">{formatNaira(computedNewBalance)}</strong>
              </p>
              <p>
                Effective Date: <strong>{formatDate(effectiveDate)}</strong>
              </p>
              {description && (
                <p>
                  Description: <strong>{description}</strong>
                </p>
              )}
              {isCorrection && (
                <p>
                  Reason for Correction: <strong>{correctionReason}</strong>
                </p>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmStep(false)}
                className="motion-btn rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Back to Edit
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="motion-btn rounded-xl bg-navy-900 px-5 py-2 text-xs font-bold text-white hover:bg-navy-800 disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Confirm & Save Opening Balance'}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleReview} className="space-y-4">
            {isCorrection && (
              <div className="space-y-3">
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  Current Opening Balance:{' '}
                  <strong>{formatNaira(previousAmount)}</strong>. Choose whether to add to this
                  balance or replace it. To record new donations or other income, use{' '}
                  <strong>Add Financial Entry → Additional Funds / Income</strong>.
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setCorrectionMode('add')}
                    className={`motion-btn rounded-xl border px-3 py-2 text-xs font-bold ${
                      correctionMode === 'add'
                        ? 'border-navy-900 bg-navy-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Add to Balance (+)
                  </button>
                  <button
                    type="button"
                    onClick={() => setCorrectionMode('replace')}
                    className={`motion-btn rounded-xl border px-3 py-2 text-xs font-bold ${
                      correctionMode === 'replace'
                        ? 'border-navy-900 bg-navy-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Replace Balance (=)
                  </button>
                </div>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                {isCorrection && correctionMode === 'add'
                  ? 'Amount to Add to Opening Balance (₦) *'
                  : 'Opening Balance Amount (₦) *'}
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g. 100000"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-navy-700"
              />
              {isCorrection && amount !== '' && (
                <p className="mt-1 text-[11px] font-semibold text-emerald-700">
                  New Opening Balance will be: {formatNaira(computedNewBalance)}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Effective Date *
              </label>
              <input
                type="date"
                required
                value={effectiveDate}
                onChange={(e) => setEffectiveDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-navy-700"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Description or Note
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Existing association funds collected before the platform was introduced."
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-navy-700"
              />
            </div>

            {isCorrection && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Reason for Correction *
                </label>
                <input
                  type="text"
                  required
                  value={correctionReason}
                  onChange={(e) => setCorrectionReason(e.target.value)}
                  placeholder="Explain why the opening balance is being corrected..."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-navy-700"
                />
              </div>
            )}

            <div>
              <div className="mb-1.5 flex items-center gap-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Supporting Document or Receipt
                </label>
                <UploadInfoHint text="Images are automatically resized to 250 KB – 300 KB (max 300 KB). Accepted: Image or PDF." />
              </div>
              <label className="flex cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-3.5 text-xs font-semibold text-navy-900 hover:border-navy-700">
                <FileUp className="h-4 w-4 shrink-0 text-slate-400" />
                <span className="truncate">{receiptFile ? receiptFile.name : 'Select supporting image or PDF'}</span>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={async (e) => {
                    const raw = e.target.files?.[0];
                    if (!raw) return;
                    const f = await compressImageIfNeeded(raw, 285);
                    const check = validateUploadFile(f, 'Supporting document');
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

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="motion-btn rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="motion-btn rounded-xl bg-navy-900 px-5 py-2 text-xs font-bold text-white hover:bg-navy-800"
              >
                Save Opening Balance
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export function AddFinancialEntryModal({
  open,
  onClose,
  canAddIncome,
  canAddExpense,
  defaultType = 'income',
  onSuccess,
}) {
  const toast = useToast();
  const initialType =
    defaultType === 'income' && canAddIncome
      ? 'income'
      : canAddExpense
        ? 'expense'
        : 'income';

  const [entryType, setEntryType] = useState(initialType);

  useEffect(() => {
    if (!open) return;
    setEntryType(
      defaultType === 'income' && canAddIncome
        ? 'income'
        : canAddExpense
          ? 'expense'
          : 'income'
    );
  }, [open, defaultType, canAddIncome, canAddExpense]);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [entryDate, setEntryDate] = useState(new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [sourceOrVendor, setSourceOrVendor] = useState('');
  const [reference, setReference] = useState('');
  const [receiptFile, setReceiptFile] = useState(null);
  const [confirmStep, setConfirmStep] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleReview = (e) => {
    e.preventDefault();
    setError('');
    if (!amount || Number(amount) <= 0) {
      setError('Please enter an amount greater than zero.');
      return;
    }
    if (!entryDate) {
      setError('Please select a date.');
      return;
    }
    setConfirmStep(true);
  };

  const handleSave = async () => {
    setSaving(true);
    setError('');
    try {
      let receiptUrl = null;
      if (receiptFile) {
        const supabase = createClient();
        const path = `financial-entries/${Date.now()}-${receiptFile.name}`;
        const { error: upErr } = await supabase.storage.from('documents').upload(path, receiptFile);
        if (!upErr) receiptUrl = path;
      }

      const res = await fetch('/api/admin/financial-entry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entry_type: entryType,
          title: entryType === 'expense' ? title : title || description || 'Additional Association Funds',
          amount: Number(amount),
          category: entryType === 'expense' ? category : 'Other Association Income',
          entry_date: entryDate,
          description,
          source_or_vendor: sourceOrVendor,
          reference,
          receipt_url: receiptUrl,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Could not record financial entry.');
        toast.error(json.error || 'Could not record financial entry.');
        setSaving(false);
        setConfirmStep(false);
        return;
      }

      toast.success(
        entryType === 'income'
          ? 'Additional funds recorded and balance updated.'
          : 'Expense recorded and balance updated.'
      );
      setConfirmStep(false);
      setTitle('');
      setAmount('');
      setDescription('');
      setSourceOrVendor('');
      setReference('');
      setReceiptFile(null);
      onSuccess?.();
      onClose();
    } catch (err) {
      setError(err.message || 'Save failed.');
    }
    setSaving(false);
  };

  return (
    <div
      onClick={onClose}
      className="motion-fade-in fixed inset-0 z-[70] flex items-center justify-center bg-navy-950/70 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="motion-scale-in max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-6"
      >
        <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <PlusCircle className="h-5 w-5 text-navy-900" />
            <h3 className="text-base font-bold text-navy-900">Add Financial Entry</h3>
          </div>
          <button type="button" onClick={onClose}>
            <X className="h-5 w-5 text-slate-400" />
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        {confirmStep ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs space-y-2">
              <div className="flex items-center gap-2 font-bold text-navy-900">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>Confirm Financial Entry</span>
              </div>
              <p>
                Entry Type:{' '}
                <strong>
                  {entryType === 'income' ? 'Additional Funds / Income' : 'Expense'}
                </strong>
              </p>
              {title && (
                <p>
                  Title: <strong>{title}</strong>
                </p>
              )}
              <p>
                Amount: <strong>{formatNaira(amount)}</strong>
              </p>
              <p>
                Date: <strong>{formatDate(entryDate)}</strong>
              </p>
              {description && (
                <p>
                  Description: <strong>{description}</strong>
                </p>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmStep(false)}
                className="motion-btn rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Back to Edit
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="motion-btn rounded-xl bg-navy-900 px-5 py-2 text-xs font-bold text-white hover:bg-navy-800 disabled:opacity-60"
              >
                {saving ? 'Recording...' : 'Confirm & Save Entry'}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleReview} className="space-y-4">
            {/* Entry Type Selector */}
            <div className="grid grid-cols-2 gap-2.5">
              {canAddIncome && (
                <button
                  type="button"
                  onClick={() => setEntryType('income')}
                  className={`motion-btn rounded-xl border px-3 py-2.5 text-xs font-bold ${
                    entryType === 'income'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Additional Funds / Income
                </button>
              )}
              {canAddExpense && (
                <button
                  type="button"
                  onClick={() => setEntryType('expense')}
                  className={`motion-btn rounded-xl border px-3 py-2.5 text-xs font-bold ${
                    entryType === 'expense'
                      ? 'border-rose-600 bg-rose-50 text-rose-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Expense
                </button>
              )}
            </div>

            {entryType === 'expense' && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Expense Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Reunion Hall Deposit"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Expense Category *
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none"
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Amount (₦) *
                </label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="e.g. 50000"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {entryType === 'income' ? 'Date Received *' : 'Date *'}
                </label>
                <input
                  type="date"
                  required
                  value={entryDate}
                  onChange={(e) => setEntryDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Description *
              </label>
              <textarea
                rows={2}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  entryType === 'income'
                    ? 'e.g. Special association donation or sponsorship'
                    : 'Brief details of this expense...'
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {entryType === 'income' ? 'Source or Contributor' : 'Recipient or Vendor'}
                </label>
                <input
                  type="text"
                  value={sourceOrVendor}
                  onChange={(e) => setSourceOrVendor(e.target.value)}
                  placeholder={entryType === 'income' ? 'e.g. Classmate Donor' : 'e.g. Minna Catering'}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
                />
              </div>
              {entryType === 'income' && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Reference
                  </label>
                  <input
                    type="text"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="Bank reference / receipt no."
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
                  />
                </div>
              )}
            </div>

            <div>
              <div className="mb-1.5 flex items-center gap-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Supporting Receipt
                </label>
                <UploadInfoHint text="Images are automatically resized to 250 KB – 300 KB (max 300 KB). Accepted: Image or PDF." />
              </div>
              <label className="flex cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-3 text-xs font-semibold text-navy-900 hover:border-navy-700">
                <FileUp className="h-4 w-4 shrink-0 text-slate-400" />
                <span className="truncate">{receiptFile ? receiptFile.name : 'Select receipt image or PDF'}</span>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={async (e) => {
                    const raw = e.target.files?.[0];
                    if (!raw) return;
                    const f = await compressImageIfNeeded(raw, 285);
                    const check = validateUploadFile(f, 'Supporting receipt');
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

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="motion-btn rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="motion-btn rounded-xl bg-navy-900 px-5 py-2 text-xs font-bold text-white hover:bg-navy-800"
              >
                Review &amp; Continue
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
