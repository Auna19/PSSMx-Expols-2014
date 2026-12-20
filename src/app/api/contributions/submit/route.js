import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getAuthenticatedActor } from '@/lib/auth-server';
import { checkRateLimitAsync } from '@/lib/rate-limit';
import { MONTHLY_DUES_AMOUNT } from '@/lib/constants';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function POST(request) {
  try {
    const actor = await getAuthenticatedActor();
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rl = await checkRateLimitAsync(`contrib-submit:${actor.profile.id}`, {
      limit: 10,
      windowMs: 10 * 60_000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many payment submissions. Please wait a few minutes.' },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
      );
    }

    const body = await request.json();
    const rawMonths = Array.isArray(body?.selected_months) ? body.selected_months : [];
    const paymentDate = String(body?.payment_date || '').trim();
    const paymentReference = String(body?.payment_reference || '').trim().slice(0, 120) || null;
    const note = String(body?.note || '').trim().slice(0, 1000) || null;
    const receiptUrl = String(body?.receipt_url || '').trim() || null;

    if (rawMonths.length === 0 || rawMonths.length > 60) {
      return NextResponse.json(
        { error: 'Please select between 1 and 60 contribution months.' },
        { status: 400 }
      );
    }

    if (!DATE_RE.test(paymentDate)) {
      return NextResponse.json({ error: 'A valid payment date (YYYY-MM-DD) is required.' }, { status: 400 });
    }

    // Deduplicate & validate every selected month (July 2026 onward)
    const seen = new Set();
    const selectedMonths = [];
    for (const item of rawMonths) {
      const year = Number(item?.year);
      const month = Number(item?.month);
      if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
        return NextResponse.json({ error: 'Invalid month or year in selection.' }, { status: 400 });
      }
      if (year < 2026 || (year === 2026 && month < 7)) {
        return NextResponse.json(
          { error: 'Monthly contributions start from July 2026.' },
          { status: 400 }
        );
      }
      const key = `${year}-${month}`;
      if (!seen.has(key)) {
        seen.add(key);
        selectedMonths.push({ year, month });
      }
    }

    // Verify receipt path belongs strictly to this member's receipts folder
    if (receiptUrl) {
      const expectedPrefix = `${actor.profile.id}/`;
      if (
        !receiptUrl.startsWith(expectedPrefix) ||
        receiptUrl.includes('..') ||
        receiptUrl.includes('\\') ||
        /^https?:\/\//i.test(receiptUrl)
      ) {
        return NextResponse.json({ error: 'Invalid receipt path.' }, { status: 400 });
      }
    }

    const admin = createAdminClient();

    // Prevent submitting months that are already cleared or pending verification
    const { data: existingMonths } = await admin
      .from('contribution_months')
      .select('year, month, status')
      .eq('member_id', actor.profile.id)
      .in('status', ['cleared', 'pending']);

    const blockedSet = new Set((existingMonths || []).map((m) => `${m.year}-${m.month}`));
    const conflict = selectedMonths.find((m) => blockedSet.has(`${m.year}-${m.month}`));
    if (conflict) {
      return NextResponse.json(
        { error: `Month ${conflict.year}-${String(conflict.month).padStart(2, '0')} is already cleared or pending verification.` },
        { status: 409 }
      );
    }

    const totalAmount = selectedMonths.length * MONTHLY_DUES_AMOUNT;

    const { data: submission, error: subErr } = await admin
      .from('payment_submissions')
      .insert({
        member_id: actor.profile.id,
        selected_months: selectedMonths,
        month_count: selectedMonths.length,
        total_amount: totalAmount,
        payment_date: paymentDate,
        payment_reference: paymentReference,
        note,
        receipt_url: receiptUrl,
        status: 'pending',
      })
      .select('id')
      .single();

    if (subErr || !submission) {
      console.error('[api/contributions/submit] Insert error:', subErr?.message);
      return NextResponse.json({ error: 'Could not submit payment.' }, { status: 400 });
    }

    // Atomically mark selected months as pending under service role (fixes broken client upsert)
    const { error: cmErr } = await admin.from('contribution_months').upsert(
      selectedMonths.map((m) => ({
        member_id: actor.profile.id,
        year: m.year,
        month: m.month,
        amount: MONTHLY_DUES_AMOUNT,
        status: 'pending',
        source: 'platform',
        payment_submission_id: submission.id,
        payment_date: paymentDate,
        payment_reference: paymentReference,
      })),
      { onConflict: 'member_id,year,month' }
    );

    if (cmErr) {
      console.error('[api/contributions/submit] contribution_months upsert error:', cmErr.message);
    }

    return NextResponse.json({ ok: true, id: submission.id });
  } catch (err) {
    console.error('[api/contributions/submit] Error:', err?.message);
    return NextResponse.json({ error: 'Could not submit payment.' }, { status: 500 });
  }
}
