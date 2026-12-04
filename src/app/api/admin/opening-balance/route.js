import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { canPerform, getAuthenticatedActor } from '@/lib/auth-server';
import { getClientIp } from '@/lib/rate-limit';
import { reportSecurityEvent } from '@/lib/security-alerts';

export async function POST(request) {
  try {
    const ip = getClientIp(request);
    const actor = await getAuthenticatedActor();
    if (!canPerform(actor, 'set_opening_balance')) {
      await reportSecurityEvent({
        event: 'unauthorized_opening_balance_probe',
        severity: 'warning',
        ip,
        path: '/api/admin/opening-balance',
        actorId: actor?.profile?.id || null,
      });
      return NextResponse.json(
        { error: 'Unauthorized: only Super Admin or an authorised Finance Officer can set opening balance.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const {
      amount,
      effective_date,
      description,
      supporting_document_url,
      correction_reason,
      correction_mode,
    } = body;
    const numericAmount = Number(amount);

    if (Number.isNaN(numericAmount) || numericAmount < 0) {
      return NextResponse.json({ error: 'Please enter a valid non-negative opening balance amount.' }, { status: 400 });
    }
    if (!effective_date) {
      return NextResponse.json({ error: 'Effective date is required.' }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: existing } = await admin
      .from('opening_balances')
      .select('*')
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existing) {
      // Only Super Admin can correct an existing opening balance
      if (actor.role !== 'super_admin') {
        return NextResponse.json(
          { error: 'An opening balance is already set. Only Super Admin can make authorised corrections.' },
          { status: 403 }
        );
      }
      if (!correction_reason?.trim()) {
        return NextResponse.json(
          { error: 'A reason is required when correcting an existing opening balance.' },
          { status: 400 }
        );
      }

      const finalAmount =
        correction_mode === 'add'
          ? Number(existing.amount || 0) + numericAmount
          : numericAmount;

      const { data: updated, error: updErr } = await admin
        .from('opening_balances')
        .update({
          previous_amount: existing.amount,
          amount: finalAmount,
          effective_date,
          description: description?.trim() || existing.description,
          supporting_document_url: supporting_document_url || existing.supporting_document_url,
          correction_reason: correction_reason.trim(),
          updated_by: actor.profile.id,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existing.id)
        .select()
        .single();

      if (updErr) {
        return NextResponse.json({ error: updErr.message }, { status: 400 });
      }

      await admin.from('audit_logs').insert({
        actor_id: actor.profile.id,
        action: 'correct_opening_balance',
        entity_type: 'opening_balance',
        entity_id: existing.id,
        details: {
          previous_amount: existing.amount,
          entered_amount: numericAmount,
          correction_mode: correction_mode === 'add' ? 'add' : 'replace',
          new_amount: finalAmount,
          reason: correction_reason.trim(),
          effective_date,
        },
      });

      await reportSecurityEvent({
        event: 'opening_balance_corrected',
        severity: 'warning',
        ip,
        path: '/api/admin/opening-balance',
        actorId: actor.profile.id,
        details: {
          previous_amount: existing.amount,
          new_amount: finalAmount,
          reason: correction_reason.trim(),
        },
      });

      return NextResponse.json({ opening_balance: updated, corrected: true });
    }

    const { data: created, error: insErr } = await admin
      .from('opening_balances')
      .insert({
        amount: numericAmount,
        effective_date,
        description: description?.trim() || 'Existing association funds collected before platform launch',
        supporting_document_url: supporting_document_url || null,
        includes_prior_contributions: true,
        is_active: true,
        created_by: actor.profile.id,
      })
      .select()
      .single();

    if (insErr) {
      return NextResponse.json({ error: insErr.message }, { status: 400 });
    }

    await admin.from('audit_logs').insert({
      actor_id: actor.profile.id,
      action: 'set_opening_balance',
      entity_type: 'opening_balance',
      entity_id: created.id,
      details: { amount: numericAmount, effective_date, description: created.description },
    });

    return NextResponse.json({ opening_balance: created, corrected: false });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Failed to save opening balance.' }, { status: 500 });
  }
}
