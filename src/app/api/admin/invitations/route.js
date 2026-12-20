import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { canPerform, getAuthenticatedActor } from '@/lib/auth-server';
import { checkRateLimitAsync } from '@/lib/rate-limit';
import { invitationEmail, invitationEmailText } from '@/lib/email-templates';
import { sendTransactionalEmail } from '@/lib/mailer';

function buildBaseUrl(request) {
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

async function deliverInvitationEmail({
  admin,
  email,
  firstName,
  lastName,
  personalMessage,
  inviteUrl,
  expiresAt,
  isReminder = false,
}) {
  const subject = isReminder
    ? 'PSSMx Expols: Reminder to complete your registration'
    : 'PSSMx Expols: Your member registration link';

  const emailResult = await sendTransactionalEmail({
    to: email,
    subject,
    html: invitationEmail({
      firstName,
      inviteUrl,
      personalMessage,
      expiresAt,
    }),
    text: invitationEmailText({
      firstName,
      inviteUrl,
      personalMessage,
      expiresAt,
    }),
  });

  if (emailResult.sent) {
    return { sent: true, via: 'resend' };
  }

  // Only attempt Supabase Auth SMTP fallback when Custom SMTP is explicitly enabled,
  // because Supabase's default built-in mailer silently drops external alumni emails
  // and stalls on repeated invite retries.
  if (process.env.SUPABASE_CUSTOM_SMTP === 'true') {
    const inviteOpts = {
      redirectTo: inviteUrl,
      data: {
        first_name: firstName || '',
        last_name: lastName || '',
        personal_message: personalMessage || '',
        invited_to_pssmx: true,
      },
    };

    try {
      const result = await Promise.race([
        admin.auth.admin.inviteUserByEmail(email, inviteOpts),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('Supabase SMTP timed out after 5 seconds')), 5000)
        ),
      ]);

      if (!result?.error) {
        return { sent: true, via: 'supabase_smtp' };
      }
      return {
        sent: false,
        via: 'manual_link',
        reason: result.error.message || emailResult.reason || 'Email delivery failed',
      };
    } catch (err) {
      return {
        sent: false,
        via: 'manual_link',
        reason: err.message || emailResult.reason || 'Email delivery timed out',
      };
    }
  }

  return {
    sent: false,
    via: 'manual_link',
    reason:
      emailResult.reason ||
      'Automated email is not configured (set RESEND_API_KEY and EMAIL_FROM). Share the generated invite link directly.',
  };
}

export async function GET(request) {
  const actor = await getAuthenticatedActor();
  if (!actor) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!canPerform(actor, 'invite_members')) {
    return NextResponse.json({ error: 'Permission denied' }, { status: 403 });
  }

  const admin = createAdminClient();
  const nowIso = new Date().toISOString();

  const { data, error } = await admin
    .from('member_invitations')
    .select('id, email, first_name, last_name, personal_message, token, status, expires_at, accepted_at, revoked_at, created_at, invited_by')
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const expiredIds = [];
  const baseUrl = buildBaseUrl(request);
  const invitations = (data || []).map(({ token, ...rest }) => {
    let status = rest.status;
    if (status === 'pending' && rest.expires_at && rest.expires_at < nowIso) {
      status = 'expired';
      expiredIds.push(rest.id);
    }
    return {
      ...rest,
      status,
      invite_url: status === 'pending' && token ? `${baseUrl}/register?invite=${token}` : null,
    };
  });

  // Only perform an expire UPDATE if there are actually past-due pending rows
  if (expiredIds.length > 0) {
    await admin
      .from('member_invitations')
      .update({ status: 'expired' })
      .in('id', expiredIds);
  }

  return NextResponse.json({
    invitations,
    email_configured: Boolean(process.env.RESEND_API_KEY || process.env.SUPABASE_CUSTOM_SMTP === 'true'),
  });
}

export async function POST(request) {
  try {
    const actor = await getAuthenticatedActor();
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!canPerform(actor, 'invite_members')) {
      return NextResponse.json({ error: 'Permission denied' }, { status: 403 });
    }

    const body = await request.json();
    const cleanEmail = String(body.email || '').trim().toLowerCase();
    const firstName = String(body.first_name || '').trim() || null;
    const lastName = String(body.last_name || '').trim() || null;
    const personalMessage = String(body.personal_message || '').trim() || null;

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return NextResponse.json({ error: 'Please provide a valid email address.' }, { status: 400 });
    }

    const admin = createAdminClient();

    // Prevent inviting an already registered non-deleted member
    const { data: existingMember } = await admin
      .from('profiles')
      .select('id, is_deleted')
      .ilike('email', cleanEmail)
      .eq('is_deleted', false)
      .maybeSingle();

    if (existingMember) {
      return NextResponse.json(
        { error: 'A member account with this email address already exists.' },
        { status: 409 }
      );
    }

    // Prevent duplicate active pending invitations
    const nowIso = new Date().toISOString();
    const { data: existingInvite } = await admin
      .from('member_invitations')
      .select('id, expires_at')
      .ilike('email', cleanEmail)
      .eq('status', 'pending')
      .gt('expires_at', nowIso)
      .maybeSingle();

    if (existingInvite) {
      return NextResponse.json(
        { error: 'An active pending invitation already exists for this email. You can resend it from the Invitations tab.' },
        { status: 409 }
      );
    }

    const token = crypto.randomBytes(24).toString('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    const { data: invitation, error: insErr } = await admin
      .from('member_invitations')
      .insert({
        email: cleanEmail,
        first_name: firstName,
        last_name: lastName,
        personal_message: personalMessage,
        token,
        status: 'pending',
        invited_by: actor.profile.id,
        expires_at: expiresAt,
      })
      .select('*')
      .single();

    if (insErr) {
      return NextResponse.json({ error: insErr.message }, { status: 400 });
    }

    const inviteUrl = `${buildBaseUrl(request)}/register?invite=${token}`;
    const emailResult = await deliverInvitationEmail({
      admin,
      email: cleanEmail,
      firstName,
      lastName,
      personalMessage,
      inviteUrl,
      expiresAt,
      isReminder: false,
    });

    await admin.from('audit_logs').insert({
      actor_id: actor.profile.id,
      action: 'send_member_invitation',
      entity_type: 'member_invitation',
      entity_id: invitation.id,
      details: { email: cleanEmail, email_sent: emailResult.sent },
    });

    const { token: _unusedPostToken, ...safeInvitation } = invitation;
    return NextResponse.json({
      invitation: safeInvitation,
      invite_url: inviteUrl,
      email_sent: emailResult.sent,
      email_via: emailResult.via || null,
      email_note: emailResult.reason || null,
    });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Failed to send invitation.' }, { status: 500 });
  }
}

export async function PATCH(request) {
  try {
    const actor = await getAuthenticatedActor();
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!canPerform(actor, 'invite_members')) {
      return NextResponse.json({ error: 'Permission denied' }, { status: 403 });
    }

    const body = await request.json();
    const { id, action } = body;

    if (!id || !['resend', 'revoke'].includes(action)) {
      return NextResponse.json({ error: 'Invalid invitation action.' }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: existing, error: fetchErr } = await admin
      .from('member_invitations')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (fetchErr || !existing) {
      return NextResponse.json({ error: 'Invitation not found.' }, { status: 404 });
    }

    if (action === 'revoke') {
      if (existing.status === 'accepted') {
        return NextResponse.json({ error: 'Accepted invitations cannot be revoked.' }, { status: 400 });
      }
      const { error: revErr } = await admin
        .from('member_invitations')
        .update({
          status: 'revoked',
          revoked_at: new Date().toISOString(),
          revoked_by: actor.profile.id,
        })
        .eq('id', id);

      if (revErr) {
        return NextResponse.json({ error: revErr.message }, { status: 400 });
      }

      await admin.from('audit_logs').insert({
        actor_id: actor.profile.id,
        action: 'revoke_member_invitation',
        entity_type: 'member_invitation',
        entity_id: id,
        details: { email: existing.email },
      });

      return NextResponse.json({ success: true });
    }

    // Resend
    const rl = await checkRateLimitAsync(`admin-invite-resend:${actor.profile.id}`, {
      limit: 30,
      windowMs: 60_000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many resend attempts. Please wait a moment.' },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
      );
    }

    if (existing.status === 'accepted') {
      return NextResponse.json({ error: 'This invitation has already been accepted.' }, { status: 400 });
    }
    if (existing.status === 'revoked' && actor.role !== 'super_admin') {
      return NextResponse.json(
        { error: 'Only Super Admin can re-open a revoked invitation.' },
        { status: 403 }
      );
    }

    const newToken = crypto.randomBytes(24).toString('hex');
    const newExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    const { data: updated, error: updErr } = await admin
      .from('member_invitations')
      .update({
        token: newToken,
        status: 'pending',
        expires_at: newExpiresAt,
        revoked_at: null,
        revoked_by: null,
      })
      .eq('id', id)
      .select('*')
      .single();

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 400 });
    }

    const inviteUrl = `${buildBaseUrl(request)}/register?invite=${newToken}`;
    const emailResult = await deliverInvitationEmail({
      admin,
      email: existing.email,
      firstName: existing.first_name,
      lastName: existing.last_name,
      personalMessage: existing.personal_message,
      inviteUrl,
      expiresAt: newExpiresAt,
      isReminder: true,
    });

    await admin.from('audit_logs').insert({
      actor_id: actor.profile.id,
      action: 'resend_member_invitation',
      entity_type: 'member_invitation',
      entity_id: id,
      details: { email: existing.email, email_sent: emailResult.sent },
    });

    const { token: _unusedPatchToken, ...safeUpdated } = updated;
    return NextResponse.json({
      invitation: safeUpdated,
      invite_url: inviteUrl,
      email_sent: emailResult.sent,
      email_via: emailResult.via || null,
      email_note: emailResult.reason || null,
    });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Failed to update invitation.' }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    const actor = await getAuthenticatedActor();
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!canPerform(actor, 'invite_members')) {
      return NextResponse.json({ error: 'Permission denied' }, { status: 403 });
    }

    const body = await request.json();
    const rawIds = Array.isArray(body.ids) ? body.ids : body.id ? [body.id] : [];
    const cleanIds = [...new Set(rawIds.map((v) => String(v || '').trim()).filter(Boolean))];

    if (cleanIds.length === 0) {
      return NextResponse.json({ error: 'Select at least one invitation to delete.' }, { status: 400 });
    }
    if (cleanIds.length > 50) {
      return NextResponse.json({ error: 'You can delete at most 50 invitations at a time.' }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: toDelete, error: fetchErr } = await admin
      .from('member_invitations')
      .select('id, email, status')
      .in('id', cleanIds);

    if (fetchErr) {
      return NextResponse.json({ error: 'Could not load invitations.' }, { status: 400 });
    }

    const eligibleRows = (toDelete || []).filter(
      (row) => actor.role === 'super_admin' || row.status !== 'accepted'
    );
    const foundIds = eligibleRows.map((row) => row.id);
    if (foundIds.length === 0) {
      return NextResponse.json(
        { error: 'No eligible invitations found to delete (accepted invitations require Super Admin).' },
        { status: 403 }
      );
    }

    const { error: delErr } = await admin
      .from('member_invitations')
      .delete()
      .in('id', foundIds);

    if (delErr) {
      return NextResponse.json({ error: delErr.message }, { status: 400 });
    }

    await admin.from('audit_logs').insert({
      actor_id: actor.profile.id,
      action: 'delete_member_invitations',
      entity_type: 'member_invitation',
      entity_id: foundIds[0],
      details: {
        deleted_count: foundIds.length,
        emails: (toDelete || []).map((r) => r.email),
      },
    });

    return NextResponse.json({
      success: true,
      deleted_ids: foundIds,
      deleted_count: foundIds.length,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err.message || 'Failed to delete invitation(s).' },
      { status: 500 }
    );
  }
}
