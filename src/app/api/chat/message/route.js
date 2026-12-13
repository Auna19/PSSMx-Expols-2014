import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getAuthenticatedActor } from '@/lib/auth-server';

function extractStoragePath(fileUrl) {
  if (!fileUrl) return null;
  if (!fileUrl.startsWith('http')) return fileUrl;
  const marker = '/chat-attachments/';
  const idx = fileUrl.indexOf(marker);
  if (idx === -1) return null;
  return fileUrl.slice(idx + marker.length).split('?')[0];
}

async function verifyGroupAccess(admin, actor, groupId) {
  const { data: group } = await admin
    .from('chat_groups')
    .select('id, group_type, is_direct')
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
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const rawMsgs = (data || []).reverse();
    const pathsToSign = new Set();
    for (const m of rawMsgs) {
      if (m.is_deleted) continue;
      for (const att of m.attachments || []) {
        const p = extractStoragePath(att.file_url);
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
            const p = extractStoragePath(att.file_url);
            return {
              ...att,
              resolved_url: (p && signedMap.get(p)) || att.file_url,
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
    return NextResponse.json({ error: err.message || 'Failed to load messages.' }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const actor = await getAuthenticatedActor();
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { group_id, content, reply_to_id, attachment } = body;
    const groupId = String(group_id || '').trim();
    const cleanContent = content ? String(content).trim() : null;

    if (!groupId || (!cleanContent && !attachment?.file_url)) {
      return NextResponse.json({ error: 'Message content or attachment is required.' }, { status: 400 });
    }

    const admin = createAdminClient();
    const access = await verifyGroupAccess(admin, actor, groupId);
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const { data: msg, error: msgErr } = await admin
      .from('messages')
      .insert({
        group_id: groupId,
        sender_id: actor.profile.id,
        content: cleanContent,
        reply_to_id: reply_to_id || null,
      })
      .select('id')
      .single();

    if (msgErr || !msg) {
      return NextResponse.json(
        { error: msgErr?.message || 'Could not send message.' },
        { status: 400 }
      );
    }

    if (attachment?.file_url) {
      await admin.from('message_attachments').insert({
        message_id: msg.id,
        file_url: attachment.file_url,
        file_name: attachment.file_name || 'attachment',
        file_type: attachment.file_type || 'application/octet-stream',
        file_size: attachment.file_size || null,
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

    return NextResponse.json({ id: msg.id });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Failed to send message.' }, { status: 500 });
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

    const storagePaths = (attachments || [])
      .map((a) => extractStoragePath(a.file_url))
      .filter(Boolean);

    if (storagePaths.length > 0) {
      await admin.storage.from('chat-attachments').remove(storagePaths);
    }

    await admin.from('message_attachments').delete().eq('message_id', id);

    const { error: updErr } = await admin
      .from('messages')
      .update({
        is_deleted: true,
        content: 'This message was removed.',
      })
      .eq('id', id);

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 400 });
    }

    return NextResponse.json({ deleted: true });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Failed to delete message.' }, { status: 500 });
  }
}
