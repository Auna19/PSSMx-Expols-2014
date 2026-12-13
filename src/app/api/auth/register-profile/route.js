import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { checkRateLimitAsync, getClientIp } from '@/lib/rate-limit';

export async function POST(request) {
  try {
    const ip = getClientIp(request);
    const rl = await checkRateLimitAsync(`register-profile:${ip}`, { limit: 10, windowMs: 60_000 });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many requests. Please try again shortly.' },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
      );
    }

    const supabase = await createClient();
    const {
      data: { user: sessionUser },
    } = await supabase.auth.getUser();

    if (!sessionUser) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const body = await request.json();
    const {
      user_id,
      first_name,
      middle_name,
      last_name,
      email,
      phone_number,
      whatsapp_number,
      gender,
      date_of_birth,
      avatar_url,
      state_of_origin,
      lga,
      current_state,
      current_location,
      occupation,
      company,
    } = body;

    if (!user_id || !first_name || !last_name || !email) {
      return NextResponse.json({ error: 'Missing required registration fields.' }, { status: 400 });
    }

    if (sessionUser.id !== user_id || (sessionUser.email || '').toLowerCase() !== email.trim().toLowerCase()) {
      return NextResponse.json({ error: 'Forbidden: session does not match registration target.' }, { status: 403 });
    }

    const admin = createAdminClient();

    // Verify user_id actually exists in Supabase Auth
    const { data: authUser, error: userErr } = await admin.auth.admin.getUserById(user_id);
    if (userErr || !authUser?.user) {
      return NextResponse.json({ error: 'Invalid user reference.' }, { status: 403 });
    }

    // Prevent duplicate profiles for the same user_id
    const { data: existing } = await admin
      .from('profiles')
      .select('id')
      .eq('user_id', user_id)
      .maybeSingle();

    if (existing) {
      return NextResponse.json({ profile_id: existing.id, requires_approval: false });
    }

    // Check registration mode from site_settings
    const { data: setting } = await admin
      .from('site_settings')
      .select('value')
      .eq('key', 'general')
      .maybeSingle();

    const requiresApproval = setting?.value?.registration_mode === 'approval_required';

    const { data: profile, error: profErr } = await admin
      .from('profiles')
      .insert({
        user_id,
        first_name: first_name.trim(),
        middle_name: middle_name?.trim() || null,
        last_name: last_name.trim(),
        email: email.trim().toLowerCase(),
        phone_number: phone_number?.trim() || null,
        whatsapp_number: whatsapp_number?.trim() || null,
        gender: gender || null,
        date_of_birth: date_of_birth || null,
        avatar_url: avatar_url || null,
        graduation_set: '2014',
        state_of_origin: state_of_origin || null,
        lga: lga?.trim() || null,
        current_state: current_state || null,
        current_location: current_location?.trim() || null,
        occupation: occupation?.trim() || null,
        company: company?.trim() || null,
        account_status: requiresApproval ? 'pending' : 'active',
        is_claimed: true,
      })
      .select('id')
      .single();

    if (profErr) {
      return NextResponse.json({ error: profErr.message }, { status: 400 });
    }

    await admin.from('user_roles').upsert(
      { profile_id: profile.id, role: 'member' },
      { onConflict: 'profile_id' }
    );

    const { data: defaultGroup } = await admin
      .from('chat_groups')
      .select('id')
      .eq('is_default', true)
      .maybeSingle();

    if (defaultGroup) {
      await admin.from('chat_group_members').upsert(
        { group_id: defaultGroup.id, member_id: profile.id, role: 'member' },
        { onConflict: 'group_id,member_id' }
      );
    }

    return NextResponse.json({
      profile_id: profile.id,
      requires_approval: requiresApproval,
      email_confirmed: Boolean(authUser.user.email_confirmed_at),
    });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Profile creation failed.' }, { status: 500 });
  }
}
