import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getAuthenticatedActor } from '@/lib/auth-server';

export async function PATCH(request) {
  try {
    const actor = await getAuthenticatedActor();
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (actor.role !== 'super_admin') {
      return NextResponse.json(
        { error: 'Only the Super Admin can edit community channels.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { id, name, description, group_type } = body;
    const cleanName = String(name || '').trim();

    if (!id || !cleanName) {
      return NextResponse.json({ error: 'Channel ID and name are required.' }, { status: 400 });
    }

    const validType = ['general', 'committee', 'custom', 'admin'].includes(group_type)
      ? group_type
      : 'custom';

    const admin = createAdminClient();
    const { data: existing } = await admin
      .from('chat_groups')
      .select('id, is_direct')
      .eq('id', id)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ error: 'Channel not found.' }, { status: 404 });
    }
    if (existing.is_direct) {
      return NextResponse.json({ error: 'Direct message threads cannot be edited as channels.' }, { status: 400 });
    }

    const { data: updated, error } = await admin
      .from('chat_groups')
      .update({
        name: cleanName,
        description: String(description || '').trim() || null,
        group_type: validType,
      })
      .eq('id', id)
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    await admin.from('audit_logs').insert({
      actor_id: actor.profile.id,
      action: 'edit_chat_channel',
      entity_type: 'chat_group',
      entity_id: id,
      details: { name: cleanName, group_type: validType },
    });

    return NextResponse.json({ channel: updated });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Failed to update channel.' }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    const actor = await getAuthenticatedActor();
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (actor.role !== 'super_admin') {
      return NextResponse.json(
        { error: 'Only the Super Admin can delete community channels.' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const id = String(searchParams.get('id') || '').trim();
    if (!id) {
      return NextResponse.json({ error: 'Channel ID is required.' }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: existing } = await admin
      .from('chat_groups')
      .select('id, name, is_direct')
      .eq('id', id)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ error: 'Channel not found.' }, { status: 404 });
    }
    if (existing.is_direct) {
      return NextResponse.json({ error: 'Direct message threads cannot be deleted here.' }, { status: 400 });
    }

    const { error } = await admin.from('chat_groups').delete().eq('id', id);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    await admin.from('audit_logs').insert({
      actor_id: actor.profile.id,
      action: 'delete_chat_channel',
      entity_type: 'chat_group',
      entity_id: id,
      details: { name: existing.name },
    });

    return NextResponse.json({ deleted: true });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Failed to delete channel.' }, { status: 500 });
  }
}
