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

    const isAdmin = ['super_admin', 'admin'].includes(actor.role);
    if (msg.sender_id !== actor.profile.id && !isAdmin) {
      return NextResponse.json(
        { error: 'You do not have permission to delete this message.' },
        { status: 403 }
      );
    }

    // 1. Fetch attachments and delete them from Supabase Storage + DB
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

    // 2. Mark message as removed with clean wording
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
