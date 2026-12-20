import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getAuthenticatedActor } from '@/lib/auth-server';
import { checkRateLimitAsync } from '@/lib/rate-limit';
import { sendPushToUsers } from '@/lib/push-server';
import { shouldDeliverNotification } from '@/lib/preferences';

const SAFE_FILENAME_RE = /^[a-zA-Z0-9._-]+$/;
const MAX_MESSAGE_LENGTH = 4000;

function extractScopedStoragePath(fileUrl, expectedGroupId) {
  if (!fileUrl || typeof fileUrl !== 'string' || !expectedGroupId) return null;
  let path = fileUrl.trim();
  if (path.startsWith('http://') || path.startsWith('https://')) {
    const marker = '/chat-attachments/';
    const idx = path.indexOf(marker);
    if (idx === -1) return null;
    path = path.slice(idx + marker.length).split('?')[0];
  }
  path = path.replace(/^\/+/, '');
  if (!path.startsWith(`${expectedGroupId}/`)) return null;
  if (path.includes('..') || path.includes('\\')) return null;
  const remainder = path.slice(expectedGroupId.length + 1);
  if (!remainder || remainder.includes('/') || !SAFE_FILENAME_RE.test(remainder)) return null;
  return path;
}

async function verifyGroupAccess(admin, actor, groupId) {
  const { data: group } = await admin
    .from('chat_groups')
    .select('id, name, group_type, is_default, is_direct')
    .eq('id', groupId)
    .maybeSingle();

  if (!group) {
    return { ok: false, status: 404, error: 'Channel not found.' };
  }

  if (group.is_direct) {
    const { data: member } = await admin
      .from('chat_group_members')
      .select('group_id')
      .eq('group_id', groupId)
      .eq('member_id', actor.profile.id)
      .maybeSingle();
    if (!member) {
      return { ok: false, status: 403, error: 'Access denied to this direct message.' };
    }
  } else if (group.group_type === 'admin') {
    if (!['super_admin', 'admin', 'finance_officer'].includes(actor.role)) {
      return { ok: false, status: 403, error: 'Admin channel access required.' };
    }
  }

  return { ok: true, group };
}

export async function GET(request) {
  try {
    const actor = await getAuthenticatedActor();
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rl = await checkRateLimitAsync(`chat-get:${actor.profile.id}`, {
      limit: 120,
      windowMs: 60_000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many requests. Please slow down.' },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
      );
    }

    const { searchParams } = new URL(request.url);
    const groupId = String(searchParams.get('groupId') || '').trim();
    if (!groupId) {
      return NextResponse.json({ error: 'groupId is required.' }, { status: 400 });
    }

    const admin = createAdminClient();
    const access = await verifyGroupAccess(admin, actor, groupId);
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const { data, error } = await admin
      .from('messages')
      .select(`
        *,
        sender:profiles!sender_id(id, first_name, last_name, avatar_url),
        attachments:message_attachments(*)
      `)
      .eq('group_id', groupId)
      .order('created_at', { ascending: false })
      .limit(150);

    if (error) {
      console.error('[api/chat/message] GET error:', error.message);
      return NextResponse.json({ error: 'Could not load messages.' }, { status: 400 });
    }

    const rawMsgs = (data || []).reverse();
    const pathsToSign = new Set();
    for (const m of rawMsgs) {
      if (m.is_deleted) continue;
      for (const att of m.attachments || []) {
        const p = extractScopedStoragePath(att.file_url, groupId);
        if (p) pathsToSign.add(p);
      }
    }

    const signedMap = new Map();
    if (pathsToSign.size > 0) {
      const { data: signedList } = await admin.storage
        .from('chat-attachments')
        .createSignedUrls(Array.from(pathsToSign), 3600);
      for (const item of signedList || []) {
        if (item.path && item.signedUrl) {
          signedMap.set(item.path, item.signedUrl);
        }
      }
    }

    const messages = rawMsgs.map((m) => ({
      ...m,
      attachments: m.is_deleted
        ? []
        : (m.attachments || []).map((att) => {
            const p = extractScopedStoragePath(att.file_url, groupId);
            // Never fall back to raw untrusted external URLs
            return {
              ...att,
              resolved_url: (p && signedMap.get(p)) || null,
            };
          }),
    }));

    await admin.from('chat_group_members').upsert(
      {
        group_id: groupId,
        member_id: actor.profile.id,
        last_read_at: new Date().toISOString(),
      },
      { onConflict: 'group_id,member_id' }
    );

    return NextResponse.json({ messages });
  } catch (err) {
    console.error('[api/chat/message] GET exception:', err?.message);
    return NextResponse.json({ error: 'Failed to load messages.' }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const actor = await getAuthenticatedActor();
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rl = await checkRateLimitAsync(`chat-post:${actor.profile.id}`, {
      limit: 60,
      windowMs: 60_000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'You are sending messages too quickly. Please wait a moment.' },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
      );
    }

    const body = await request.json();
    const { group_id, content, reply_to_id, attachment } = body;
    const groupId = String(group_id || '').trim();
    const cleanContent = content ? String(content).trim() : null;

    if (!groupId || (!cleanContent && !attachment?.file_url)) {
      return NextResponse.json({ error: 'Message content or attachment is required.' }, { status: 400 });
    }

    if (cleanContent && cleanContent.length > MAX_MESSAGE_LENGTH) {
      return NextResponse.json(
        { error: `Message cannot exceed ${MAX_MESSAGE_LENGTH} characters.` },
        { status: 400 }
      );
    }

    const admin = createAdminClient();
    const access = await verifyGroupAccess(admin, actor, groupId);
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    // Validate attachment storage path belongs strictly to this group (prevents cross-DM IDOR & phishing links)
    let safeAttachmentPath = null;
    if (attachment?.file_url) {
      safeAttachmentPath = extractScopedStoragePath(String(attachment.file_url), groupId);
      if (!safeAttachmentPath || /^https?:\/\//i.test(String(attachment.file_url).trim())) {
        return NextResponse.json(
          { error: 'Invalid attachment path for this channel.' },
          { status: 400 }
        );
      }
    }

    // Validate reply_to_id belongs to the same group
    let verifiedReplyId = null;
    if (reply_to_id) {
      const { data: parentMsg } = await admin
        .from('messages')
        .select('id')
        .eq('id', String(reply_to_id).trim())
        .eq('group_id', groupId)
        .maybeSingle();
      if (parentMsg?.id) {
        verifiedReplyId = parentMsg.id;
      }
    }

    const { data: msg, error: msgErr } = await admin
      .from('messages')
      .insert({
        group_id: groupId,
        sender_id: actor.profile.id,
        content: cleanContent,
        reply_to_id: verifiedReplyId,
      })
      .select('id')
      .single();

    if (msgErr || !msg) {
      console.error('[api/chat/message] POST insert error:', msgErr?.message);
      return NextResponse.json({ error: 'Could not send message.' }, { status: 400 });
    }

    if (safeAttachmentPath) {
      await admin.from('message_attachments').insert({
        message_id: msg.id,
        file_url: safeAttachmentPath,
        file_name: String(attachment.file_name || 'attachment').slice(0, 200),
        file_type: String(attachment.file_type || 'application/octet-stream').slice(0, 120),
        file_size: Number.isFinite(Number(attachment.file_size)) ? Number(attachment.file_size) : null,
      });
    }

    await admin.from('chat_group_members').upsert(
      {
        group_id: groupId,
        member_id: actor.profile.id,
        last_read_at: new Date().toISOString(),
      },
      { onConflict: 'group_id,member_id' }
    );

    // Dispatch chat & DM notifications internally (verified against real DB insert)
    try {
      const group = access.group;
      const senderName =
        `${actor.profile.first_name || ''} ${actor.profile.last_name || ''}`.trim() || 'Member';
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
          .eq('group_id', groupId)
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

      if (recipientIds.length > 0) {
        const preview = (cleanContent || 'Sent an attachment').slice(0, 140);
        if (group.is_direct) {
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

        await sendPushToUsers({
          recipientProfileIds: recipientIds,
          excludeProfileId: actor.profile.id,
          title: group.is_direct ? `Private Message from ${senderName}` : group.name,
          body: group.is_direct ? 'New private message' : `${senderName}: ${preview}`,
          url: group.is_direct ? `/dashboard/chat?dm=${actor.profile.id}` : '/dashboard/chat',
          tag: `chat-${group.id}`,
        });
      }
    } catch {
      // Never block message delivery if push dispatch fails
    }

    return NextResponse.json({ id: msg.id });
  } catch (err) {
    console.error('[api/chat/message] POST exception:', err?.message);
    return NextResponse.json({ error: 'Failed to send message.' }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    const actor = await getAuthenticatedActor();
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = String(searchParams.get('id') || '').trim();
    if (!id) {
      return NextResponse.json({ error: 'Message ID is required.' }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: msg, error: fetchErr } = await admin
      .from('messages')
      .select('id, sender_id, group_id')
      .eq('id', id)
      .maybeSingle();

    if (fetchErr || !msg) {
      return NextResponse.json({ error: 'Message not found.' }, { status: 404 });
    }

    const access = await verifyGroupAccess(admin, actor, msg.group_id);
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const isAdmin = ['super_admin', 'admin'].includes(actor.role);
    const canDelete = access.group.is_direct
      ? msg.sender_id === actor.profile.id
      : msg.sender_id === actor.profile.id || isAdmin;
    if (!canDelete) {
      return NextResponse.json(
        { error: 'You do not have permission to delete this message.' },
        { status: 403 }
      );
    }

    const { data: attachments } = await admin
      .from('message_attachments')
      .select('id, file_url')
      .eq('message_id', id);

    // Strictly scope storage deletions to this message's own group folder
    const candidatePaths = (attachments || [])
      .map((a) => extractScopedStoragePath(a.file_url, msg.group_id))
      .filter(Boolean);

    await admin.from('message_attachments').delete().eq('message_id', id);

    if (candidatePaths.length > 0) {
      // Only remove objects not referenced by any other message_attachments row
      const { data: stillUsed } = await admin
        .from('message_attachments')
        .select('file_url')
        .in('file_url', candidatePaths);
      const usedSet = new Set((stillUsed || []).map((r) => r.file_url));
      const safeToRemove = candidatePaths.filter((p) => !usedSet.has(p));
      if (safeToRemove.length > 0) {
        await admin.storage.from('chat-attachments').remove(safeToRemove);
      }
    }

    const { error: updErr } = await admin
      .from('messages')
      .update({
        is_deleted: true,
        content: 'This message was removed.',
      })
      .eq('id', id);

    if (updErr) {
      console.error('[api/chat/message] DELETE update error:', updErr.message);
      return NextResponse.json({ error: 'Could not delete message.' }, { status: 400 });
    }

    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error('[api/chat/message] DELETE exception:', err?.message);
    return NextResponse.json({ error: 'Failed to delete message.' }, { status: 500 });
  }
}
