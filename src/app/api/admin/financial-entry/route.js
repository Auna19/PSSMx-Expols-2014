import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { canPerform, getAuthenticatedActor } from '@/lib/auth-server';

export async function POST(request) {
  try {
    const actor = await getAuthenticatedActor();
    if (!actor) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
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

    const numericAmount = Number(amount);
    if (Number.isNaN(numericAmount) || numericAmount <= 0) {
      return NextResponse.json({ error: 'Amount must be greater than zero.' }, { status: 400 });
    }
    if (!entry_date) {
      return NextResponse.json({ error: 'Date is required.' }, { status: 400 });
    }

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
        entry_date,
        description: description?.trim() || null,
        source_or_vendor: source_or_vendor?.trim() || null,
        reference: reference?.trim() || null,
        receipt_url: receipt_url || null,
        created_by: actor.profile.id,
      })
      .select()
      .single();

    if (adjErr) {
      return NextResponse.json({ error: adjErr.message }, { status: 400 });
    }

    let refId = adj.id;

    if (entry_type === 'expense') {
      const { data: exp, error: expErr } = await admin
        .from('expenses')
        .insert({
          title: entryTitle,
          category: category || 'Other',
          description: description?.trim() || null,
          amount: numericAmount,
          expense_date: entry_date,
          vendor: source_or_vendor?.trim() || null,
          receipt_url: receipt_url || null,
          source: 'platform',
          created_by: actor.profile.id,
        })
        .select('id')
        .single();

      if (!expErr && exp) {
        refId = exp.id;
      }
    }

    const { error: txErr } = await admin.from('financial_transactions').insert({
      transaction_type: entry_type,
      category: category || (entry_type === 'income' ? 'Other Income' : 'Other'),
      title: entryTitle,
      description: description?.trim() || null,
      amount: numericAmount,
      transaction_date: entry_date,
      source: entry_type === 'income' ? 'manual_income' : 'expense',
      reference_id: refId,
      created_by: actor.profile.id,
    });

    if (txErr) {
      return NextResponse.json({ error: txErr.message }, { status: 400 });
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
