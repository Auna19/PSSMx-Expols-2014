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
    const { data, error } = await admin
      .from('documents')
      .select('*, uploader:profiles!uploaded_by(first_name, last_name)')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[api/documents] GET error:', error.message);
      return NextResponse.json({ error: 'Failed to load documents.' }, { status: 500 });
    }

    return NextResponse.json({ documents: data || [] });
  } catch (err) {
    console.error('[api/documents] GET exception:', err?.message);
    return NextResponse.json({ error: 'Failed to load documents.' }, { status: 500 });
  }
}
