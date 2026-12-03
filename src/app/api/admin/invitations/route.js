import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { canPerform, getAuthenticatedActor } from '@/lib/auth-server';
import { invitationEmail } from '@/lib/email-templates';
import { sendTransactionalEmail } from '@/lib/mailer';

function buildBaseUrl(request) {
  const origin = request.headers.get('origin') || process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  return origin.replace(/\/$/, '');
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
    ? 'Reminder: Invitation to Join PSSMx Expols (2014 Set)'
    : 'You’re Invited to Join PSSMx Expols – 2014 Alumni Community';

  const emailResult = await sendTransactionalEmail({
    to: email,
    subject,
    html: invitationEmail({
      firstName,
      inviteUrl,
      personalMessage,
      expiresAt,
    }),
  });

  if (emailResult.sent) {
    return { sent: true, via: 'resend' };
  }

  // Fallback to Supabase Auth Custom SMTP via inviteUserByEmail
  const inviteOpts = {
    redirectTo: inviteUrl,
    data: {
      first_name: firstName || '',
      last_name: lastName || '',
      personal_message: personalMessage || '',
      invited_to_pssmx: true,
    },
  };

  let { error: sbErr } = await admin.auth.admin.inviteUserByEmail(email, inviteOpts);

  // If an unprofiled auth shell already exists (e.g. from a prior invite), refresh it
  if (sbErr && /already/i.test(sbErr.message || '')) {
    const { data: listData } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const existingAuth = (listData?.users || []).find(
      (u) => (u.email || '').toLowerCase() === email.toLowerCase()
    );
    if (existingAuth) {
      const { data: hasProfile } = await admin
        .from('profiles')
        .select('id')
        .eq('user_id', existingAuth.id)
        .eq('is_deleted', false)
        .maybeSingle();

      if (!hasProfile) {
        await admin.auth.admin.deleteUser(existingAuth.id);
        const retry = await admin.auth.admin.inviteUserByEmail(email, inviteOpts);
        sbErr = retry.error;
      }
    }
  }

  if (!sbErr) {
    return { sent: true, via: 'supabase_smtp' };
  }

  return {
    sent: false,
    reason: sbErr.message || emailResult.reason || 'Email delivery failed',
  };
}

export async function GET() {
  const actor = await getAuthenticatedActor();
  if (!actor) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!canPerform(actor, 'invite_members')) {
    return NextResponse.json({ error: 'Permission denied' }, { status: 403 });
  }

  const admin = createAdminClient();
  const nowIso = new Date().toISOString();

  // Auto-expire past-due pending invitations
  await admin
    .from('member_invitations')
    .update({ status: 'expired' })
    .eq('status', 'pending')
    .lt('expires_at', nowIso);

  const { data, error } = await admin
    .from('member_invitations')
    .select('id, email, first_name, last_name, personal_message, status, expires_at, accepted_at, revoked_at, created_at, invited_by')
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ invitations: data || [] });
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

    return NextResponse.json({
      invitation,
      invite_url: inviteUrl,
      email_sent: emailResult.sent,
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
    if (existing.status === 'accepted') {
      return NextResponse.json({ error: 'This invitation has already been accepted.' }, { status: 400 });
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

    return NextResponse.json({
      invitation: updated,
      invite_url: inviteUrl,
      email_sent: emailResult.sent,
      email_note: emailResult.reason || null,
    });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Failed to update invitation.' }, { status: 500 });
  }
}
