import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getAuthenticatedActor } from '@/lib/auth-server';

export async function GET() {
  try {
    const actor = await getAuthenticatedActor();
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const admin = createAdminClient();
    const isAdminOrFinance = ['super_admin', 'admin', 'finance_officer'].includes(actor.role);

    let query = admin
      .from('chat_groups')
      .select('*')
      .eq('is_direct', false)
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: true });

    if (!isAdminOrFinance) {
      query = query.neq('group_type', 'admin');
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ channels: data || [] });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Failed to load channels.' }, { status: 500 });
  }
}
