import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { canPerform, getAuthenticatedActor } from '@/lib/auth-server';
import { getClientIp } from '@/lib/rate-limit';
import { reportSecurityEvent } from '@/lib/security-alerts';

export async function POST(request) {
  try {
    const ip = getClientIp(request);
    const actor = await getAuthenticatedActor();
    if (!actor) {
      await reportSecurityEvent({
        event: 'unauthorized_member_action_probe',
        severity: 'warning',
        ip,
        path: '/api/admin/members/action',
      });
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { profile_id, profile_ids, action, reason, confirm_text, permissions } = body;

    if (action === 'bulk_delete') {
      if (actor.role !== 'super_admin') {
        return NextResponse.json(
          { error: 'Only the Super Admin can delete member accounts.' },
          { status: 403 }
        );
      }

      const rawIds = Array.isArray(profile_ids) ? profile_ids : [];
      const cleanIds = [
        ...new Set(
          rawIds
            .map((id) => String(id || '').trim())
            .filter((id) => id && id !== actor.profile.id)
        ),
      ];

      if (cleanIds.length === 0) {
        return NextResponse.json(
          { error: 'Select at least one member account (other than your own) to delete.' },
          { status: 400 }
        );
      }

      const cleanReason = String(reason || '').trim();
      const cleanConfirm = String(confirm_text || '').trim().toUpperCase();
      if (!cleanReason) {
        return NextResponse.json({ error: 'A deletion reason is required.' }, { status: 400 });
      }
      if (cleanConfirm !== 'DELETE') {
        return NextResponse.json(
          { error: 'Type DELETE to confirm permanent bulk deletion.' },
          { status: 400 }
        );
      }

      const admin = createAdminClient();
      const { data: targets, error: fetchErr } = await admin
        .from('profiles')
        .select('id, user_id, email, is_deleted')
        .in('id', cleanIds)
        .eq('is_deleted', false);

      if (fetchErr) {
        return NextResponse.json({ error: fetchErr.message }, { status: 400 });
      }

      if (!targets || targets.length === 0) {
        return NextResponse.json({ error: 'No active member profiles found to delete.' }, { status: 404 });
      }

      const nowIso = new Date().toISOString();
      const deletedIds = [];

      for (const target of targets) {
        const { error: delErr } = await admin
          .from('profiles')
          .update({
            is_deleted: true,
            deleted_at: nowIso,
            deleted_by: actor.profile.id,
            account_status: 'deleted',
            first_name: 'Deleted',
            middle_name: null,
            last_name: 'Member',
            email: `deleted-${target.id}@redacted.local`,
            phone_number: null,
            whatsapp_number: null,
            avatar_url: null,
            bio: null,
            occupation: null,
            company: null,
          })
          .eq('id', target.id);

        if (delErr) continue;

        if (target.user_id) {
          await admin.auth.admin.deleteUser(target.user_id).catch(() => {});
        }
        deletedIds.push(target.id);
      }

      if (deletedIds.length > 0) {
        await Promise.all([
          admin.from('account_status_history').insert(
            deletedIds.map((pid) => ({
              profile_id: pid,
              action: 'deleted',
              reason: cleanReason,
              performed_by: actor.profile.id,
            }))
          ),
          admin.from('audit_logs').insert({
            actor_id: actor.profile.id,
            action: 'bulk_delete_member_accounts',
            entity_type: 'profile',
            entity_id: deletedIds[0],
            details: {
              deleted_count: deletedIds.length,
              profile_ids: deletedIds,
              reason: cleanReason,
              preserved_financial_history: true,
            },
          }),
        ]);

        await reportSecurityEvent({
          event: 'member_accounts_bulk_deleted',
          severity: 'critical',
          ip,
          path: '/api/admin/members/action',
          actorId: actor.profile.id,
          details: { deleted_count: deletedIds.length, target_profile_ids: deletedIds, reason: cleanReason },
        });
      }

      return NextResponse.json({
        success: true,
        deleted_ids: deletedIds,
        deleted_count: deletedIds.length,
      });
    }

    if (!profile_id || !['suspend', 'restore', 'delete', 'update_permissions'].includes(action)) {
      return NextResponse.json({ error: 'Invalid member action request.' }, { status: 400 });
    }

    if (profile_id === actor.profile.id) {
      return NextResponse.json({ error: 'You cannot perform this action on your own account.' }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: target, error: targetErr } = await admin
      .from('profiles')
      .select('id, user_id, first_name, last_name, email, account_status, is_deleted')
      .eq('id', profile_id)
      .maybeSingle();

    if (targetErr || !target) {
      return NextResponse.json({ error: 'Member profile not found.' }, { status: 404 });
    }

    const { data: targetRoleRow } = await admin
      .from('user_roles')
      .select('role, permissions')
      .eq('profile_id', profile_id)
      .maybeSingle();
    const targetRole = targetRoleRow?.role || 'member';

    if (targetRole === 'super_admin' && actor.role !== 'super_admin') {
      return NextResponse.json({ error: 'Only a Super Admin can manage another Super Admin.' }, { status: 403 });
    }

    if (action === 'suspend') {
      if (!canPerform(actor, 'suspend_member')) {
        return NextResponse.json({ error: 'Permission denied' }, { status: 403 });
      }
      const cleanReason = String(reason || '').trim();
      if (!cleanReason) {
        return NextResponse.json({ error: 'A suspension reason is required.' }, { status: 400 });
      }
      if (targetRole === 'admin' && actor.role !== 'super_admin') {
        return NextResponse.json({ error: 'Only the Super Admin can suspend an Admin.' }, { status: 403 });
      }

      const nowIso = new Date().toISOString();
      const { error: updErr } = await admin
        .from('profiles')
        .update({
          account_status: 'suspended',
          suspension_reason: cleanReason,
          suspended_at: nowIso,
          suspended_by: actor.profile.id,
        })
        .eq('id', profile_id);

      if (updErr) {
        return NextResponse.json({ error: updErr.message }, { status: 400 });
      }

      if (target.user_id) {
        await admin.auth.admin.updateUserById(target.user_id, {
          ban_duration: '876000h',
        });
      }

      await Promise.all([
        admin.from('account_status_history').insert({
          profile_id,
          action: 'suspended',
          reason: cleanReason,
          performed_by: actor.profile.id,
        }),
        admin.from('audit_logs').insert({
          actor_id: actor.profile.id,
          action: 'suspend_member_account',
          entity_type: 'profile',
          entity_id: profile_id,
          details: { reason: cleanReason, previous_status: target.account_status },
        }),
      ]);

      return NextResponse.json({ success: true, account_status: 'suspended' });
    }

    if (action === 'restore') {
      if (!canPerform(actor, 'restore_member')) {
        return NextResponse.json({ error: 'Permission denied' }, { status: 403 });
      }
      if (target.account_status !== 'suspended') {
        return NextResponse.json({ error: 'Only suspended accounts can be restored.' }, { status: 400 });
      }

      const nowIso = new Date().toISOString();
      const { error: updErr } = await admin
        .from('profiles')
        .update({
          account_status: 'active',
          restored_at: nowIso,
          restored_by: actor.profile.id,
        })
        .eq('id', profile_id);

      if (updErr) {
        return NextResponse.json({ error: updErr.message }, { status: 400 });
      }

      if (target.user_id) {
        await admin.auth.admin.updateUserById(target.user_id, {
          ban_duration: 'none',
        });
      }

      await Promise.all([
        admin.from('account_status_history').insert({
          profile_id,
          action: 'restored',
          reason: String(reason || '').trim() || 'Account restored by administrator',
          performed_by: actor.profile.id,
        }),
        admin.from('audit_logs').insert({
          actor_id: actor.profile.id,
          action: 'restore_member_account',
          entity_type: 'profile',
          entity_id: profile_id,
          details: { previous_status: target.account_status },
        }),
      ]);

      return NextResponse.json({ success: true, account_status: 'active' });
    }

    if (action === 'delete') {
      if (actor.role !== 'super_admin') {
        return NextResponse.json(
          { error: 'Only the Super Admin can delete a member account.' },
          { status: 403 }
        );
      }

      const cleanReason = String(reason || '').trim();
      const cleanConfirm = String(confirm_text || '').trim().toLowerCase();
      const fullName = `${target.first_name || ''} ${target.last_name || ''}`.trim().toLowerCase();
      const emailLower = String(target.email || '').trim().toLowerCase();

      if (!cleanReason) {
        return NextResponse.json({ error: 'A deletion reason is required.' }, { status: 400 });
      }
      if (cleanConfirm !== emailLower && cleanConfirm !== fullName) {
        return NextResponse.json(
          { error: 'Confirmation text must match the member email or full name.' },
          { status: 400 }
        );
      }

      const nowIso = new Date().toISOString();
      const { error: delErr } = await admin
        .from('profiles')
        .update({
          is_deleted: true,
          deleted_at: nowIso,
          deleted_by: actor.profile.id,
          account_status: 'deleted',
          first_name: 'Deleted',
          middle_name: null,
          last_name: 'Member',
          email: `deleted-${target.id}@redacted.local`,
          phone_number: null,
          whatsapp_number: null,
          avatar_url: null,
          bio: null,
          occupation: null,
          company: null,
        })
        .eq('id', profile_id);

      if (delErr) {
        return NextResponse.json({ error: delErr.message }, { status: 400 });
      }

      if (target.user_id) {
        await admin.auth.admin.deleteUser(target.user_id);
      }

      await Promise.all([
        admin.from('account_status_history').insert({
          profile_id,
          action: 'deleted',
          reason: cleanReason,
          performed_by: actor.profile.id,
        }),
        admin.from('audit_logs').insert({
          actor_id: actor.profile.id,
          action: 'delete_member_account',
          entity_type: 'profile',
          entity_id: profile_id,
          details: {
            reason: cleanReason,
            preserved_financial_history: true,
          },
        }),
      ]);

      await reportSecurityEvent({
        event: 'member_account_deleted',
        severity: 'critical',
        ip,
        path: '/api/admin/members/action',
        actorId: actor.profile.id,
        details: { target_profile_id: profile_id, reason: cleanReason },
      });

      return NextResponse.json({ success: true, account_status: 'deleted' });
    }

    if (action === 'update_permissions') {
      if (actor.role !== 'super_admin') {
        return NextResponse.json(
          { error: 'Only the Super Admin can assign granular permissions.' },
          { status: 403 }
        );
      }

      const nextPerms = typeof permissions === 'object' && permissions ? permissions : {};
      const { error: permErr } = await admin
        .from('user_roles')
        .update({ permissions: nextPerms })
        .eq('profile_id', profile_id);

      if (permErr) {
        return NextResponse.json({ error: permErr.message }, { status: 400 });
      }

      await admin.from('audit_logs').insert({
        actor_id: actor.profile.id,
        action: 'update_member_permissions',
        entity_type: 'user_role',
        entity_id: profile_id,
        details: { permissions: nextPerms },
      });

      await reportSecurityEvent({
        event: 'member_permissions_updated',
        severity: 'warning',
        ip,
        path: '/api/admin/members/action',
        actorId: actor.profile.id,
        details: { target_profile_id: profile_id, permissions: nextPerms },
      });

      return NextResponse.json({ success: true, permissions: nextPerms });
    }

    return NextResponse.json({ error: 'Unhandled action' }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err.message || 'Member action failed.' },
      { status: 500 }
    );
  }
}
