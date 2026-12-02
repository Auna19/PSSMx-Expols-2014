import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';

export async function POST(request) {
  try {
    const body = await request.json();
    const {
      first_name,
      middle_name,
      last_name,
      email,
      phone_number,
      whatsapp_number,
      gender,
      date_of_birth,
      state_of_origin,
      lga,
      current_state,
      current_location,
      occupation,
      company,
      password,
    } = body;

    if (!first_name || !last_name || !email || !password) {
      return NextResponse.json({ error: 'Missing required registration fields.' }, { status: 400 });
    }

    const cleanEmail = email.trim().toLowerCase();
    const admin = createAdminClient();

    // Check if an unclaimed imported profile already exists for this email
    const { data: existingProfile } = await admin
      .from('profiles')
      .select('id, is_claimed, user_id')
      .ilike('email', cleanEmail)
      .maybeSingle();

    if (existingProfile && !existingProfile.user_id && !existingProfile.is_claimed) {
      return NextResponse.json(
        {
          error:
            'An imported alumni record already exists for this email. Please contact an administrator to claim your historical account.',
        },
        { status: 409 }
      );
    }

    if (existingProfile) {
      return NextResponse.json(
        { error: 'An account with this email address already exists. Please sign in.' },
        { status: 409 }
      );
    }

    // Create auth user via Admin API (bypasses Supabase built-in email rate limits)
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email: cleanEmail,
      password,
      email_confirm: true,
      user_metadata: {
        first_name: first_name.trim(),
        last_name: last_name.trim(),
      },
    });

    if (createErr || !created?.user) {
      return NextResponse.json(
        { error: createErr?.message || 'Could not create user account.' },
        { status: 400 }
      );
    }

    const userId = created.user.id;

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
        user_id: userId,
        first_name: first_name.trim(),
        middle_name: middle_name?.trim() || null,
        last_name: last_name.trim(),
        email: cleanEmail,
        phone_number: phone_number?.trim() || null,
        whatsapp_number: whatsapp_number?.trim() || null,
        gender: gender || null,
        date_of_birth: date_of_birth || null,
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
      await admin.auth.admin.deleteUser(userId);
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
      user_id: userId,
      profile_id: profile.id,
      requires_approval: requiresApproval,
    });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Registration failed.' }, { status: 500 });
  }
}
