import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getAuthenticatedActor } from '@/lib/auth-server';
import { sendPushToUsers } from '@/lib/push-server';
import { checkRateLimitAsync } from '@/lib/rate-limit';
import { shouldDeliverNotification } from '@/lib/preferences';

export async function POST(request) {
  try {
    const actor = await getAuthenticatedActor();
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Key rate limit strictly by actor profile ID (never bypassable via IP rotation)
    const rl = await checkRateLimitAsync(`push-notify:${actor.profile.id}`, { limit: 30, windowMs: 60_000 });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Rate limit exceeded for notifications.' },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
      );
    }

    const body = await request.json();
    const { kind, title, message, group_id } = body;
    const admin = createAdminClient();
    const senderName = `${actor.profile.first_name || ''} ${actor.profile.last_name || ''}`.trim() || 'Member';

    if (kind === 'announcement') {
      if (!['super_admin', 'admin'].includes(actor.role)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }

      const cleanTitle = String(title || 'New Announcement').trim();
      const cleanBody = String(message || '').trim().slice(0, 180);

      const { data: activeMembers } = await admin
        .from('profiles')
        .select('id, notification_preferences')
        .eq('account_status', 'active')
        .eq('is_deleted', false)
        .neq('id', actor.profile.id);

      const recipientIds = (activeMembers || [])
        .filter((m) => shouldDeliverNotification(m.notification_preferences, 'announcement'))
        .map((m) => m.id);

      if (recipientIds.length > 0) {
        await admin.from('notifications').insert(
          recipientIds.map((rid) => ({
            recipient_id: rid,
            type: 'announcement',
            title: cleanTitle,
            message: cleanBody || 'A new community announcement was posted.',
            link: '/dashboard/announcements',
          }))
        );
      }

      const pushRes = await sendPushToUsers({
        recipientProfileIds: recipientIds,
        title: `Announcement: ${cleanTitle}`,
        body: cleanBody || `${senderName} posted a new announcement.`,
        url: '/dashboard/announcements',
        tag: 'pssmx-announcement',
      });

      return NextResponse.json({ ok: true, push: pushRes });
    }

    if (kind === 'chat') {
      if (!group_id) {
        return NextResponse.json({ error: 'group_id is required' }, { status: 400 });
      }

      const { data: group } = await admin
        .from('chat_groups')
        .select('id, name, group_type, is_default, is_direct')
        .eq('id', group_id)
        .maybeSingle();

      if (!group) {
        return NextResponse.json({ error: 'Channel not found' }, { status: 404 });
      }

      // Enforce channel membership & role authorization before dispatching notifications
      if (group.group_type === 'admin' && !['super_admin', 'admin', 'finance_officer'].includes(actor.role)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      if (group.is_direct) {
        const { data: membership } = await admin
          .from('chat_group_members')
          .select('group_id')
          .eq('group_id', group_id)
          .eq('member_id', actor.profile.id)
          .maybeSingle();
        if (!membership) {
          return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }
      }

      // Verify sender actually posted a message in this group within the last 30s (prevents forged push spam)
      const recentCutoff = new Date(Date.now() - 30_000).toISOString();
      const { data: recentMsg } = await admin
        .from('messages')
        .select('id')
        .eq('group_id', group_id)
        .eq('sender_id', actor.profile.id)
        .gte('created_at', recentCutoff)
        .limit(1)
        .maybeSingle();

      if (!recentMsg) {
        return NextResponse.json(
          { error: 'No recent message found for notification dispatch.' },
          { status: 400 }
        );
      }

      let recipientIds = [];
      if (group.is_default) {
        const { data: activeMembers } = await admin
          .from('profiles')
          .select('id, notification_preferences')
          .eq('account_status', 'active')
          .eq('is_deleted', false)
          .neq('id', actor.profile.id);
        recipientIds = (activeMembers || [])
          .filter((m) => shouldDeliverNotification(m.notification_preferences, 'chat'))
          .map((m) => m.id);
      } else {
        const { data: members } = await admin
          .from('chat_group_members')
          .select('member_id, member:profiles!member_id(account_status, is_deleted, notification_preferences)')
          .eq('group_id', group_id)
          .neq('member_id', actor.profile.id);
        recipientIds = (members || [])
          .filter(
            (m) =>
              m.member?.account_status === 'active' &&
              !m.member?.is_deleted &&
              shouldDeliverNotification(m.member?.notification_preferences, 'chat')
          )
          .map((m) => m.member_id);
      }

      const preview = String(message || 'Sent an attachment').trim().slice(0, 140);
      if (group.is_direct && recipientIds.length > 0) {
        await admin.from('notifications').insert(
          recipientIds.map((rid) => ({
            recipient_id: rid,
            type: 'direct_message',
            title: `Private Message from ${senderName}`,
            message: preview,
            link: `/dashboard/chat?dm=${actor.profile.id}`,
          }))
        );
      }

      const pushRes = await sendPushToUsers({
        recipientProfileIds: recipientIds,
        excludeProfileId: actor.profile.id,
        title: group.is_direct ? `Private Message from ${senderName}` : group.name,
        body: group.is_direct ? preview : `${senderName}: ${preview}`,
        url: group.is_direct ? `/dashboard/chat?dm=${actor.profile.id}` : '/dashboard/chat',
        tag: `chat-${group.id}`,
      });

      return NextResponse.json({ ok: true, push: pushRes });
    }

    return NextResponse.json({ error: 'Invalid notification kind' }, { status: 400 });
  } catch (err) {
    console.error('[api/push/notify] Error:', err?.message);
    return NextResponse.json({ error: 'Push dispatch failed.' }, { status: 500 });
  }
}
