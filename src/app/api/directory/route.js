import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getAuthenticatedActor } from '@/lib/auth-server';
import { shouldShowDirectoryField } from '@/lib/preferences';
import { checkRateLimitAsync } from '@/lib/rate-limit';

/**
 * Authenticated server-side Alumni Directory endpoint.
 * Enforces each member's privacy_settings BEFORE sending JSON over the wire so
 * hidden email/phone/whatsapp/location/occupation fields are never exposed in
 * browser Network payloads.
 */
export async function GET() {
  const actor = await getAuthenticatedActor();
  if (!actor) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const rl = await checkRateLimitAsync(`directory:${actor.profile.id}`, {
    limit: 60,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many directory requests. Please slow down.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
    );
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from('profiles')
    .select(
      'id, first_name, middle_name, last_name, email, phone_number, whatsapp_number, gender, graduation_set, state_of_origin, lga, current_state, current_location, occupation, company, bio, avatar_url, privacy_settings'
    )
    .eq('account_status', 'active')
    .eq('is_deleted', false)
    .order('first_name', { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const members = (data || []).map((m) => {
    const isSelf = m.id === actor.profile.id;
    const prefs = m.privacy_settings || {};
    const showPhone = isSelf || shouldShowDirectoryField(prefs, 'phone');
    const showWhatsapp = isSelf || shouldShowDirectoryField(prefs, 'whatsapp');
    const showEmail = isSelf || shouldShowDirectoryField(prefs, 'email');
    const showLocation = isSelf || shouldShowDirectoryField(prefs, 'location');
    const showOccupation = isSelf || shouldShowDirectoryField(prefs, 'occupation');

    return {
      id: m.id,
      first_name: m.first_name,
      middle_name: m.middle_name,
      last_name: m.last_name,
      gender: m.gender,
      graduation_set: m.graduation_set,
      bio: m.bio,
      avatar_url: m.avatar_url,
      ...(isSelf ? { privacy_settings: prefs } : {}),
      email: showEmail ? m.email : null,
      phone_number: showPhone ? m.phone_number : null,
      whatsapp_number: showWhatsapp ? m.whatsapp_number : null,
      state_of_origin: showLocation ? m.state_of_origin : null,
      lga: showLocation ? m.lga : null,
      current_state: showLocation ? m.current_state : null,
      current_location: showLocation ? m.current_location : null,
      occupation: showOccupation ? m.occupation : null,
      company: showOccupation ? m.company : null,
    };
  });

  return NextResponse.json({ members });
}
