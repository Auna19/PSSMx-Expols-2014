import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getAuthenticatedActor } from '@/lib/auth-server';
import { checkRateLimitAsync } from '@/lib/rate-limit';

const ALLOWED_PUSH_HOST_SUFFIXES = [
  'fcm.googleapis.com',
  'updates.push.services.mozilla.com',
  'push.services.mozilla.com',
  'web.push.apple.com',
  'push.apple.com',
  'notify.windows.com',
];

const BASE64URL_RE = /^[A-Za-z0-9_-]{16,200}=*$/;
const MAX_SUBSCRIPTIONS_PER_USER = 10;

export function isValidPushEndpoint(rawEndpoint) {
  try {
    const url = new URL(rawEndpoint);
    if (url.protocol !== 'https:') return false;
    if (url.username || url.password) return false;
    if (url.port && url.port !== '443') return false;
    const host = url.hostname.toLowerCase();
    return ALLOWED_PUSH_HOST_SUFFIXES.some(
      (suffix) => host === suffix || host.endsWith(`.${suffix}`)
    );
  } catch {
    return false;
  }
}

export async function POST(request) {
  try {
    const actor = await getAuthenticatedActor();
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rl = await checkRateLimitAsync(`push-subscribe:${actor.profile.id}`, {
      limit: 20,
      windowMs: 60_000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many subscription updates.' },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
      );
    }

    const body = await request.json();
    const endpoint = String(body?.endpoint || '').trim();
    const p256dh = String(body?.keys?.p256dh || '').trim();
    const auth = String(body?.keys?.auth || '').trim();

    if (!endpoint || !p256dh || !auth || endpoint.length > 2048) {
      return NextResponse.json({ error: 'Invalid push subscription payload.' }, { status: 400 });
    }

    if (!isValidPushEndpoint(endpoint)) {
      return NextResponse.json(
        { error: 'Unsupported or untrusted push notification endpoint.' },
        { status: 400 }
      );
    }

    if (!BASE64URL_RE.test(p256dh) || !BASE64URL_RE.test(auth)) {
      return NextResponse.json({ error: 'Invalid push encryption keys.' }, { status: 400 });
    }

    const admin = createAdminClient();

    // Prevent hijacking another user's existing subscription endpoint
    const { data: existing } = await admin
      .from('push_subscriptions')
      .select('id, profile_id')
      .eq('endpoint', endpoint)
      .maybeSingle();

    if (existing && existing.profile_id !== actor.profile.id) {
      return NextResponse.json(
        { error: 'This push subscription endpoint is bound to another account.' },
        { status: 409 }
      );
    }

    if (existing) {
      const { error } = await admin
        .from('push_subscriptions')
        .update({
          p256dh,
          auth,
          user_agent: (request.headers.get('user-agent') || '').slice(0, 300) || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existing.id)
        .eq('profile_id', actor.profile.id);

      if (error) {
        return NextResponse.json({ error: 'Failed to update push subscription.' }, { status: 400 });
      }
      return NextResponse.json({ subscribed: true });
    }

    // Cap subscriptions per member to prevent abuse
    const { count } = await admin
      .from('push_subscriptions')
      .select('id', { count: 'exact', head: true })
      .eq('profile_id', actor.profile.id);

    if ((count || 0) >= MAX_SUBSCRIPTIONS_PER_USER) {
      // Prune oldest subscription for this member before inserting a new device
      const { data: oldest } = await admin
        .from('push_subscriptions')
        .select('id')
        .eq('profile_id', actor.profile.id)
        .order('updated_at', { ascending: true })
        .limit(1)
        .maybeSingle();
      if (oldest?.id) {
        await admin.from('push_subscriptions').delete().eq('id', oldest.id);
      }
    }

    const { error } = await admin.from('push_subscriptions').insert({
      profile_id: actor.profile.id,
      endpoint,
      p256dh,
      auth,
      user_agent: (request.headers.get('user-agent') || '').slice(0, 300) || null,
      updated_at: new Date().toISOString(),
    });

    if (error) {
      return NextResponse.json({ error: 'Failed to save push subscription.' }, { status: 400 });
    }

    return NextResponse.json({ subscribed: true });
  } catch (err) {
    console.error('[api/push/subscribe] POST error:', err?.message);
    return NextResponse.json({ error: 'Failed to subscribe.' }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    const actor = await getAuthenticatedActor();
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const endpoint = String(body?.endpoint || '').trim();
    const admin = createAdminClient();

    let query = admin.from('push_subscriptions').delete().eq('profile_id', actor.profile.id);
    if (endpoint) query = query.eq('endpoint', endpoint);
    await query;

    return NextResponse.json({ unsubscribed: true });
  } catch (err) {
    console.error('[api/push/subscribe] DELETE error:', err?.message);
    return NextResponse.json({ error: 'Failed to unsubscribe.' }, { status: 500 });
  }
}
