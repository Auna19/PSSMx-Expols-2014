import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getAuthenticatedActor } from '@/lib/auth-server';
import { checkRateLimitAsync } from '@/lib/rate-limit';

export async function GET() {
  try {
    const actor = await getAuthenticatedActor();
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rl = await checkRateLimitAsync(`financial-summary:${actor.profile.id}`, {
      limit: 60,
      windowMs: 60_000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many requests. Please slow down.' },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
      );
    }

    const admin = createAdminClient();
    const { data, error } = await admin.rpc('get_financial_summary');
    if (error) {
      console.error('[api/financial-summary] RPC error:', error.message);
      return NextResponse.json({ error: 'Failed to load financial summary.' }, { status: 500 });
    }

    return NextResponse.json({ summary: data || null });
  } catch (err) {
    console.error('[api/financial-summary] Error:', err?.message);
    return NextResponse.json({ error: 'Failed to load financial summary.' }, { status: 500 });
  }
}
