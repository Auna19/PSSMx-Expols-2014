import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getAuthenticatedActor } from '@/lib/auth-server';

export async function GET() {
  try {
    const actor = await getAuthenticatedActor();
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const admin = createAdminClient();
    const { data: memberships } = await admin
      .from('chat_group_members')
      .select('group_id, group:chat_groups!group_id(id, name, group_type, is_direct, dm_pair_key, created_at)')
      .eq('member_id', actor.profile.id);

    const dmGroups = (memberships || [])
      .map((m) => m.group)
      .filter((g) => g && g.is_direct);

    if (dmGroups.length === 0) {
      return NextResponse.json({ threads: [] });
    }

    const dmGroupIds = dmGroups.map((g) => g.id);
    const { data: allParticipants } = await admin
      .from('chat_group_members')
      .select('group_id, member:profiles!member_id(id, first_name, last_name, avatar_url, account_status, is_deleted)')
      .in('group_id', dmGroupIds);

    const peerByGroup = new Map();
    for (const p of allParticipants || []) {
      if (p.member && p.member.id !== actor.profile.id) {
        peerByGroup.set(p.group_id, p.member);
      }
    }

    const threads = dmGroups.map((g) => ({
      ...g,
      peer: peerByGroup.get(g.id) || null,
    }));

    return NextResponse.json({ threads });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Failed to load direct messages.' }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const actor = await getAuthenticatedActor();
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const targetId = String(body?.target_profile_id || '').trim();

    if (!targetId) {
      return NextResponse.json({ error: 'Target member is required.' }, { status: 400 });
    }
    if (targetId === actor.profile.id) {
      return NextResponse.json({ error: 'You cannot start a direct message with yourself.' }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: target } = await admin
      .from('profiles')
      .select('id, first_name, last_name, avatar_url, account_status, is_deleted')
      .eq('id', targetId)
      .eq('is_deleted', false)
      .eq('account_status', 'active')
      .maybeSingle();

    if (!target) {
      return NextResponse.json({ error: 'Selected alumnus was not found or is inactive.' }, { status: 404 });
    }

    const pairKey = [actor.profile.id, targetId].sort().join(':');

    let { data: group } = await admin
      .from('chat_groups')
      .select('*')
      .eq('dm_pair_key', pairKey)
      .maybeSingle();

    if (!group) {
      const { data: created, error: createErr } = await admin
        .from('chat_groups')
        .insert({
          name: 'Direct Message',
          description: 'Private 1-to-1 alumni conversation',
          group_type: 'direct',
          is_default: false,
          is_direct: true,
          dm_pair_key: pairKey,
          created_by: actor.profile.id,
        })
        .select('*')
        .single();

      if (createErr) {
        return NextResponse.json({ error: createErr.message }, { status: 400 });
      }
      group = created;
    }

    await admin.from('chat_group_members').upsert(
      [
        { group_id: group.id, member_id: actor.profile.id, role: 'member' },
        { group_id: group.id, member_id: targetId, role: 'member' },
      ],
      { onConflict: 'group_id,member_id' }
    );

    return NextResponse.json({
      thread: {
        ...group,
        peer: target,
      },
    });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Failed to open direct message.' }, { status: 500 });
  }
}
