import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { canPerform, getAuthenticatedActor } from '@/lib/auth-server';
import { checkRateLimitAsync } from '@/lib/rate-limit';

export async function POST(request) {
  try {
    const actor = await getAuthenticatedActor();
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!canPerform(actor, 'verify_payments')) {
      return NextResponse.json(
        { error: 'Forbidden: you do not have permission to verify payments.' },
        { status: 403 }
      );
    }

    const rl = await checkRateLimitAsync(`admin-payments:${actor.profile.id}`, {
      limit: 60,
      windowMs: 60_000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many payment verification requests. Please wait a moment.' },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
      );
    }

    const body = await request.json();
    const action = String(body?.action || '').trim();
    const submissionId = String(body?.submission_id || '').trim();
    const notes = String(body?.notes || '').trim().slice(0, 1000);
    const reason = String(body?.reason || '').trim().slice(0, 1000);
    const requiresResubmission = Boolean(body?.requires_resubmission);

    if (!submissionId) {
      return NextResponse.json({ error: 'submission_id is required.' }, { status: 400 });
    }

    const admin = createAdminClient();

    if (action === 'approve') {
      const { data, error } = await admin.rpc('approve_payment_submission', {
        p_submission_id: submissionId,
        p_notes: notes || null,
        p_reviewer_id: actor.profile.id,
      });

      if (error) {
        return NextResponse.json({ error: error.message || 'Could not approve payment.' }, { status: 400 });
      }
      return NextResponse.json({ ok: true, result: data });
    }

    if (action === 'reject') {
      if (!reason) {
        return NextResponse.json({ error: 'A rejection reason is required.' }, { status: 400 });
      }
      const { data, error } = await admin.rpc('reject_payment_submission', {
        p_submission_id: submissionId,
        p_reason: reason,
        p_requires_resubmission: requiresResubmission,
        p_reviewer_id: actor.profile.id,
      });

      if (error) {
        return NextResponse.json({ error: error.message || 'Could not reject payment.' }, { status: 400 });
      }
      return NextResponse.json({ ok: true, result: data });
    }

    return NextResponse.json({ error: 'Invalid action. Use "approve" or "reject".' }, { status: 400 });
  } catch (err) {
    console.error('[api/admin/payments/action] Error:', err?.message);
    return NextResponse.json({ error: 'Payment verification failed.' }, { status: 500 });
  }
}
