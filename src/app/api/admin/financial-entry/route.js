import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { canPerform, getAuthenticatedActor } from '@/lib/auth-server';
import { checkRateLimitAsync } from '@/lib/rate-limit';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_FIN_AMOUNT = 999_999_999_999.99;

function sanitizeOptionalStorageUrl(val) {
  const s = String(val || '').trim();
  if (!s) return null;
  if (s.includes('..') || s.includes('\\')) return null;
  if (/^https?:\/\//i.test(s)) {
    const supaUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
    return supaUrl && s.startsWith(supaUrl) ? s : null;
  }
  return s;
}

export async function POST(request) {
  try {
    const actor = await getAuthenticatedActor();
    if (!actor) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const rl = await checkRateLimitAsync(`admin-fin-entry:${actor.profile.id}`, {
      limit: 40,
      windowMs: 60_000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many financial entries submitted. Please slow down.' },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
      );
    }

    const body = await request.json();
    const {
      entry_type,
      title,
      amount,
      category,
      entry_date,
      description,
      source_or_vendor,
      reference,
      receipt_url,
    } = body;

    if (!['income', 'expense'].includes(entry_type)) {
      return NextResponse.json({ error: 'Invalid entry type.' }, { status: 400 });
    }

    const requiredPermission = entry_type === 'income' ? 'add_income' : 'add_expense';
    if (!canPerform(actor, requiredPermission)) {
      return NextResponse.json(
        { error: `Unauthorized: you do not have permission to record ${entry_type} entries.` },
        { status: 403 }
      );
    }

    const isValidAmountInput =
      typeof amount === 'number' || (typeof amount === 'string' && amount.trim() !== '');
    const numericAmount = isValidAmountInput ? Number(amount) : NaN;
    if (!Number.isFinite(numericAmount) || numericAmount <= 0 || numericAmount > MAX_FIN_AMOUNT) {
      return NextResponse.json(
        { error: 'Amount must be a valid finite number greater than zero.' },
        { status: 400 }
      );
    }
    const cleanDate = String(entry_date || '').trim();
    if (!DATE_RE.test(cleanDate)) {
      return NextResponse.json({ error: 'A valid date (YYYY-MM-DD) is required.' }, { status: 400 });
    }
    const safeReceiptUrl = sanitizeOptionalStorageUrl(receipt_url);

    const entryTitle =
      title?.trim() ||
      (entry_type === 'income'
        ? description?.trim() || 'Additional Association Funds'
        : 'Association Expense');

    const admin = createAdminClient();

    const { data: adj, error: adjErr } = await admin
      .from('financial_adjustments')
      .insert({
        entry_type,
        title: entryTitle,
        amount: numericAmount,
        category: category || (entry_type === 'income' ? 'Other Income' : 'Other'),
        entry_date: cleanDate,
        description: description?.trim() || null,
        source_or_vendor: source_or_vendor?.trim() || null,
        reference: reference?.trim() || null,
        receipt_url: safeReceiptUrl,
        created_by: actor.profile.id,
      })
      .select()
      .single();

    if (adjErr) {
      console.error('[api/admin/financial-entry] Adjustment error:', adjErr.message);
      return NextResponse.json({ error: 'Could not save financial adjustment.' }, { status: 400 });
    }

    let refId = adj.id;
    let createdExpenseId = null;

    if (entry_type === 'expense') {
      const { data: exp, error: expErr } = await admin
        .from('expenses')
        .insert({
          title: entryTitle,
          category: category || 'Other',
          description: description?.trim() || null,
          amount: numericAmount,
          expense_date: cleanDate,
          vendor: source_or_vendor?.trim() || null,
          receipt_url: safeReceiptUrl,
          source: 'platform',
          created_by: actor.profile.id,
        })
        .select('id')
        .single();

      if (expErr || !exp) {
        await admin.from('financial_adjustments').delete().eq('id', adj.id);
        console.error('[api/admin/financial-entry] Expense error:', expErr?.message);
        return NextResponse.json({ error: 'Could not record expense entry.' }, { status: 400 });
      }
      refId = exp.id;
      createdExpenseId = exp.id;
    }

    const { error: txErr } = await admin.from('financial_transactions').insert({
      transaction_type: entry_type,
      category: category || (entry_type === 'income' ? 'Other Income' : 'Other'),
      title: entryTitle,
      description: description?.trim() || null,
      amount: numericAmount,
      transaction_date: cleanDate,
      source: entry_type === 'income' ? 'manual_income' : 'expense',
      reference_id: refId,
      created_by: actor.profile.id,
    });

    if (txErr) {
      if (createdExpenseId) {
        await admin.from('expenses').delete().eq('id', createdExpenseId);
      }
      await admin.from('financial_adjustments').delete().eq('id', adj.id);
      console.error('[api/admin/financial-entry] Transaction error:', txErr.message);
      return NextResponse.json({ error: 'Could not record ledger transaction.' }, { status: 400 });
    }

    await admin.from('audit_logs').insert({
      actor_id: actor.profile.id,
      action: entry_type === 'income' ? 'add_financial_income' : 'add_financial_expense',
      entity_type: 'financial_adjustment',
      entity_id: adj.id,
      details: {
        entry_type,
        title: entryTitle,
        amount: numericAmount,
        category,
        entry_date,
      },
    });

    return NextResponse.json({ adjustment: adj });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Failed to save financial entry.' }, { status: 500 });
  }
}
