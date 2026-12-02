import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';

export async function POST(request) {
  try {
    const { identifier } = await request.json();
    if (!identifier) {
      return NextResponse.json({ error: 'Please enter an email or phone number.' }, { status: 400 });
    }

    const admin = createAdminClient();
    const cleaned = identifier.trim();

    const { data: profile, error } = await admin
      .from('profiles')
      .select('id, first_name, middle_name, last_name, email, phone_number, is_claimed, user_id')
      .or(`email.ilike.${cleaned},phone_number.eq.${cleaned},whatsapp_number.eq.${cleaned}`)
      .limit(1)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!profile) {
      return NextResponse.json({ error: 'No matching record found.' }, { status: 404 });
    }

    if (profile.user_id || profile.is_claimed) {
      return NextResponse.json(
        { error: 'This alumni profile has already been claimed. Please sign in on the Login page.' },
        { status: 409 }
      );
    }

    const { count } = await admin
      .from('contribution_months')
      .select('id', { count: 'exact', head: true })
      .eq('member_id', profile.id)
      .eq('status', 'cleared');

    return NextResponse.json({
      profile: {
        id: profile.id,
        first_name: profile.first_name,
        middle_name: profile.middle_name,
        last_name: profile.last_name,
        email: profile.email,
        phone_number: profile.phone_number,
        cleared_months: count || 0,
      },
    });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Lookup failed' }, { status: 500 });
  }
}
