import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { checkRateLimitAsync, getClientIp } from '@/lib/rate-limit';
import { reportSecurityEvent } from '@/lib/security-alerts';

export async function POST(request) {
  try {
    const ip = getClientIp(request);
    const rl = await checkRateLimitAsync(`signup:${ip}`, { limit: 10, windowMs: 10 * 60_000 });
    if (!rl.allowed) {
      await reportSecurityEvent({
        event: 'signup_rate_limit_exceeded',
        severity: 'warning',
        ip,
        path: '/api/auth/signup',
        details: { retryAfterSeconds: rl.retryAfterSeconds },
      });
      return NextResponse.json(
        { error: 'Too many signup attempts. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
      );
    }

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
      invite_token,
    } = body;

    if (
      typeof first_name !== 'string' ||
      typeof last_name !== 'string' ||
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      !first_name.trim() ||
      !last_name.trim() ||
      !email.trim() ||
      !password
    ) {
      return NextResponse.json({ error: 'Missing required registration fields.' }, { status: 400 });
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });
    }
    if (password.length < 8 || password.length > 128) {
      return NextResponse.json(
        { error: 'Password must be between 8 and 128 characters.' },
        { status: 400 }
      );
    }

    const admin = createAdminClient();

    // Check if an active profile already exists for this email
    const { data: existingProfile } = await admin
      .from('profiles')
      .select('id, user_id')
      .ilike('email', cleanEmail)
      .eq('is_deleted', false)
      .maybeSingle();

    if (existingProfile) {
      return NextResponse.json(
        { error: 'An account with this email address already exists. Please sign in.' },
        { status: 409 }
      );
    }

    let validInvite = null;
    if (invite_token) {
      const nowIso = new Date().toISOString();
      const { data: invite } = await admin
        .from('member_invitations')
        .select('id, email, status, expires_at')
        .eq('token', String(invite_token).trim())
        .maybeSingle();

      if (!invite || invite.status !== 'pending' || new Date(invite.expires_at) < new Date()) {
        return NextResponse.json(
          { error: 'This invitation link is invalid or has expired.' },
          { status: 400 }
        );
      }
      if (invite.email.toLowerCase() !== cleanEmail) {
        return NextResponse.json(
          { error: 'Registration email must match the invited email address.' },
          { status: 400 }
        );
      }

      // Atomically claim the single-use invitation BEFORE creating the account (eliminates TOCTOU race)
      const { data: claimed } = await admin
        .from('member_invitations')
        .update({ status: 'accepted', accepted_at: nowIso })
        .eq('id', invite.id)
        .eq('status', 'pending')
        .gt('expires_at', nowIso)
        .select('id')
        .maybeSingle();

      if (!claimed) {
        return NextResponse.json(
          { error: 'This invitation link has already been used or revoked.' },
          { status: 409 }
        );
      }
      validInvite = invite;
    }

    const releaseClaimedInvite = async () => {
      if (validInvite) {
        await admin
          .from('member_invitations')
          .update({ status: 'pending', accepted_at: null, accepted_profile_id: null })
          .eq('id', validInvite.id);
      }
    };

    // Check registration mode before creating auth account so pending users are banned until approved
    const { data: setting } = await admin
      .from('site_settings')
      .select('value')
      .in('key', ['registration_mode', 'general']);

    const regModeRow = (setting || []).find((r) => r.key === 'registration_mode');
    const generalRow = (setting || []).find((r) => r.key === 'general');
    const requiresApproval =
      (regModeRow?.value?.mode || generalRow?.value?.registration_mode) === 'approval_required';

    // Create auth user via Admin API (or finalize an unprofiled invite shell created by inviteUserByEmail)
    let userId = null;
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email: cleanEmail,
      password,
      email_confirm: true,
      ...(requiresApproval ? { ban_duration: '876000h' } : {}),
      user_metadata: {
        first_name: first_name.trim(),
        last_name: last_name.trim(),
      },
    });

    if (createErr) {
      // Only finalize an unprofiled invite shell if the caller holds a valid invitation token
      // AND the existing auth user has never signed in before (prevents account takeover).
      if (validInvite && /already/i.test(createErr.message || '')) {
        const { data: listData } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
        const existingAuth = (listData?.users || []).find(
          (u) => (u.email || '').toLowerCase() === cleanEmail && !u.last_sign_in_at
        );
        if (existingAuth) {
          const { data: existingProf } = await admin
            .from('profiles')
            .select('id')
            .eq('user_id', existingAuth.id)
            .maybeSingle();

          if (!existingProf) {
            const { error: updAuthErr } = await admin.auth.admin.updateUserById(existingAuth.id, {
              password,
              email_confirm: true,
              user_metadata: {
                first_name: first_name.trim(),
                last_name: last_name.trim(),
              },
            });
            if (!updAuthErr) {
              userId = existingAuth.id;
            }
          }
        }
      }
      if (!userId) {
        await releaseClaimedInvite();
        return NextResponse.json(
          { error: 'An account with this email already exists. Please sign in or reset your password.' },
          { status: 409 }
        );
      }
    } else if (!created?.user) {
      await releaseClaimedInvite();
      return NextResponse.json({ error: 'Could not create user account.' }, { status: 400 });
    } else {
      userId = created.user.id;
    }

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
      await releaseClaimedInvite();
      console.error('[api/auth/signup] Profile insert error:', profErr.message);
      return NextResponse.json({ error: 'Could not complete registration.' }, { status: 400 });
    }

    await admin.from('user_roles').upsert(
      { profile_id: profile.id, role: 'member' },
      { onConflict: 'profile_id' }
    );

    if (validInvite) {
      await admin
        .from('member_invitations')
        .update({ accepted_profile_id: profile.id })
        .eq('id', validInvite.id);
    }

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
    console.error('[api/auth/signup] Exception:', err?.message);
    return NextResponse.json({ error: 'Registration failed.' }, { status: 500 });
  }
}
