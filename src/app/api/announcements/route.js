import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getAuthenticatedActor } from '@/lib/auth-server';
import { checkRateLimitAsync } from '@/lib/rate-limit';
import { sendPushToUsers } from '@/lib/push-server';
import { shouldDeliverNotification } from '@/lib/preferences';

const ALLOWED_PRIORITIES = new Set(['normal', 'important', 'urgent']);

export async function GET() {
  try {
    const actor = await getAuthenticatedActor();
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const admin = createAdminClient();
    const { data, error } = await admin
      .from('announcements')
      .select('*, author:profiles!author_id(first_name, last_name)')
      .order('is_pinned', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[api/announcements] GET error:', error.message);
      return NextResponse.json({ error: 'Failed to load announcements.' }, { status: 500 });
    }

    return NextResponse.json({ announcements: data || [] });
  } catch (err) {
    console.error('[api/announcements] GET exception:', err?.message);
    return NextResponse.json({ error: 'Failed to load announcements.' }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const actor = await getAuthenticatedActor();
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!['super_admin', 'admin'].includes(actor.role)) {
      return NextResponse.json({ error: 'Only admins can publish announcements.' }, { status: 403 });
    }

    const rl = await checkRateLimitAsync(`announcements-post:${actor.profile.id}`, {
      limit: 20,
      windowMs: 60_000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many announcements published. Please slow down.' },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
      );
    }

    const body = await request.json();
    const title = String(body?.title || '').trim().slice(0, 200);
    const content = String(body?.content || '').trim().slice(0, 10_000);
    const priority = ALLOWED_PRIORITIES.has(body?.priority) ? body.priority : 'normal';
    const isPinned = Boolean(body?.is_pinned);

    if (!title || !content) {
      return NextResponse.json({ error: 'Title and content are required.' }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: created, error } = await admin
      .from('announcements')
      .insert({
        title,
        content,
        priority,
        is_pinned: isPinned,
        author_id: actor.profile.id,
      })
      .select('*, author:profiles!author_id(first_name, last_name)')
      .single();

    if (error || !created) {
      console.error('[api/announcements] POST error:', error?.message);
      return NextResponse.json({ error: 'Could not publish announcement.' }, { status: 400 });
    }

    // Write immutable audit log + dispatch push internally to active opting-in members
    await admin.from('audit_logs').insert({
      actor_id: actor.profile.id,
      action: 'create_announcement',
      entity_type: 'announcement',
      entity_id: created.id,
      details: { title, priority, is_pinned: isPinned },
    });

    const { data: activeMembers } = await admin
      .from('profiles')
      .select('id, notification_preferences')
      .eq('account_status', 'active')
      .eq('is_deleted', false)
      .neq('id', actor.profile.id);

    const eligibleIds = (activeMembers || [])
      .filter((m) => shouldDeliverNotification(m.notification_preferences, 'announcement'))
      .map((m) => m.id);

    if (eligibleIds.length > 0) {
      await admin.from('notifications').insert(
        eligibleIds.map((rid) => ({
          recipient_id: rid,
          type: 'announcement',
          title,
          message: content.slice(0, 180) || 'A new community announcement was posted.',
          link: '/dashboard/announcements',
        }))
      );

      await sendPushToUsers({
        recipientProfileIds: eligibleIds,
        title: `Announcement: ${title}`,
        body: content.slice(0, 140),
        url: '/dashboard/announcements',
        tag: 'pssmx-announcement',
      }).catch(() => {});
    }

    return NextResponse.json({ ok: true, announcement: created });
  } catch (err) {
    console.error('[api/announcements] POST exception:', err?.message);
    return NextResponse.json({ error: 'Could not publish announcement.' }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    const actor = await getAuthenticatedActor();
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!['super_admin', 'admin'].includes(actor.role)) {
      return NextResponse.json({ error: 'Only admins can delete announcements.' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const id = String(searchParams.get('id') || '').trim();
    if (!id) {
      return NextResponse.json({ error: 'Announcement ID is required.' }, { status: 400 });
    }

    const admin = createAdminClient();
    const { error } = await admin.from('announcements').delete().eq('id', id);
    if (error) {
      console.error('[api/announcements] DELETE error:', error.message);
      return NextResponse.json({ error: 'Could not delete announcement.' }, { status: 400 });
    }

    await admin.from('audit_logs').insert({
      actor_id: actor.profile.id,
      action: 'delete_announcement',
      entity_type: 'announcement',
      entity_id: id,
      details: {},
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[api/announcements] DELETE exception:', err?.message);
    return NextResponse.json({ error: 'Could not delete announcement.' }, { status: 500 });
  }
}
