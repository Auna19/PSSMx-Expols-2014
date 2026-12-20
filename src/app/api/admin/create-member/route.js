import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { canPerform, getAuthenticatedActor } from '@/lib/auth-server';
import { checkRateLimitAsync } from '@/lib/rate-limit';
import { accountSetupEmail } from '@/lib/email-templates';
import { sendTransactionalEmail } from '@/lib/mailer';

function getCanonicalOrigin(request) {
  const configured = String(process.env.NEXT_PUBLIC_SITE_URL || '').trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // fall through
    }
  }
  if (process.env.NODE_ENV === 'production') {
    return 'https://expols.com.ng';
  }
  const reqOrigin = request?.headers?.get?.('origin');
  if (reqOrigin && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(reqOrigin)) {
    return reqOrigin.replace(/\/$/, '');
  }
  return 'http://localhost:3000';
}

export async function POST(request) {
  try {
    const actor = await getAuthenticatedActor();
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!canPerform(actor, 'create_member_account')) {
      return NextResponse.json({ error: 'Permission denied' }, { status: 403 });
    }

    const rl = await checkRateLimitAsync(`admin-create-member:${actor.profile.id}`, {
      limit: 20,
      windowMs: 60_000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many member creation requests. Please wait a moment.' },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
      );
    }

    const body = await request.json();
    const firstName = String(body.first_name || '').trim();
    const middleName = String(body.middle_name || '').trim() || null;
    const lastName = String(body.last_name || '').trim();
    const cleanEmail = String(body.email || '').trim().toLowerCase();
    const accountStatus = body.account_status === 'pending' ? 'pending' : 'active';

    if (!firstName || !lastName || !cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return NextResponse.json(
        { error: 'First name, last name, and a valid email address are required.' },
        { status: 400 }
      );
    }

    const admin = createAdminClient();

    const { data: existing } = await admin
      .from('profiles')
      .select('id')
      .ilike('email', cleanEmail)
      .eq('is_deleted', false)
      .maybeSingle();

    if (existing) {
      return NextResponse.json(
        { error: 'An active member account with this email already exists.' },
        { status: 409 }
      );
    }

    // Create auth user with a random unguessable password; user sets their own via setup link
    const tempPassword = crypto.randomBytes(20).toString('hex');
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email: cleanEmail,
      password: tempPassword,
      email_confirm: true,
      ...(accountStatus === 'pending' ? { ban_duration: '876000h' } : {}),
      user_metadata: {
        first_name: firstName,
        last_name: lastName,
        created_by_admin: true,
      },
    });

    if (createErr || !created?.user) {
      return NextResponse.json(
        { error: createErr?.message || 'Unable to create auth account.' },
        { status: 400 }
      );
    }

    const userId = created.user.id;

    const { data: profile, error: profErr } = await admin
      .from('profiles')
      .insert({
        user_id: userId,
        first_name: firstName,
        middle_name: middleName,
        last_name: lastName,
        email: cleanEmail,
        phone_number: body.phone_number?.trim() || null,
        whatsapp_number: body.whatsapp_number?.trim() || null,
        gender: body.gender || null,
        state_of_origin: body.state_of_origin || null,
        lga: body.lga?.trim() || null,
        current_state: body.current_state || null,
        current_location: body.current_location?.trim() || null,
        occupation: body.occupation?.trim() || null,
        company: body.company?.trim() || null,
        account_status: accountStatus,
        created_by_admin: actor.profile.id,
        is_claimed: true,
        is_deleted: false,
      })
      .select('id')
      .single();

    if (profErr || !profile) {
      await admin.auth.admin.deleteUser(userId);
      return NextResponse.json(
        { error: profErr?.message || 'Unable to create member profile.' },
        { status: 400 }
      );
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

    const origin = getCanonicalOrigin(request);
    const { data: linkData } = await admin.auth.admin.generateLink({
      type: 'recovery',
      email: cleanEmail,
      options: {
        redirectTo: `${origin}/auth/callback?next=/reset-password`,
      },
    });

    const setupUrl = linkData?.properties?.action_link || `${origin}/login`;
    let emailResult = await sendTransactionalEmail({
      to: cleanEmail,
      subject: 'Your PSSMx Expols Member Account Is Ready',
      html: accountSetupEmail({ firstName, setupUrl }),
    });

    if (!emailResult.sent) {
      const supabase = await createClient();
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: `${origin}/auth/callback?next=/reset-password`,
      });
      if (!resetErr) {
        emailResult = { sent: true, via: 'supabase_smtp' };
      }
    }

    await Promise.all([
      admin.from('account_status_history').insert({
        profile_id: profile.id,
        action: 'created_by_admin',
        reason: 'Account created by administrator',
        performed_by: actor.profile.id,
      }),
      admin.from('audit_logs').insert({
        actor_id: actor.profile.id,
        action: 'admin_create_member_account',
        entity_type: 'profile',
        entity_id: profile.id,
        details: { email: cleanEmail, account_status: accountStatus, email_sent: emailResult.sent },
      }),
    ]);

    // Do NOT expose live recovery setup_url tokens in API JSON responses
    return NextResponse.json({
      profile_id: profile.id,
      email_sent: emailResult.sent,
      email_note: emailResult.reason || null,
    });
  } catch (err) {
    console.error('[api/admin/create-member] Exception:', err?.message);
    return NextResponse.json(
      { error: 'Failed to create member account.' },
      { status: 500 }
    );
  }
}
