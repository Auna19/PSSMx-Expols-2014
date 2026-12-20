import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getAuthenticatedActor } from '@/lib/auth-server';
import { checkRateLimitAsync } from '@/lib/rate-limit';

const ALLOWED_KEYS = new Set(['general', 'hero', 'about', 'contact', 'footer', 'registration_mode']);

function sanitizeOptionalHttpsUrl(val) {
  const s = String(val || '').trim();
  if (!s) return '';
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
    return u.toString();
  } catch {
    return '';
  }
}

export async function POST(request) {
  try {
    const actor = await getAuthenticatedActor();
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (actor.role !== 'super_admin') {
      return NextResponse.json(
        { error: 'Only Super Admin can update website content, bank details, or registration settings.' },
        { status: 403 }
      );
    }

    const rl = await checkRateLimitAsync(`admin-content:${actor.profile.id}`, {
      limit: 30,
      windowMs: 60_000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many content update requests. Please slow down.' },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
      );
    }

    const body = await request.json();
    const key = String(body?.key || '').trim();
    if (!ALLOWED_KEYS.has(key)) {
      return NextResponse.json({ error: 'Invalid site settings key.' }, { status: 400 });
    }

    let value = body?.value;
    if (key === 'contact' && value && typeof value === 'object') {
      value = {
        ...value,
        whatsapp_link: sanitizeOptionalHttpsUrl(value.whatsapp_link),
        facebook_link: sanitizeOptionalHttpsUrl(value.facebook_link),
        instagram_link: sanitizeOptionalHttpsUrl(value.instagram_link),
      };
    } else if (key === 'registration_mode') {
      const mode = value?.mode === 'approval_required' ? 'approval_required' : 'open';
      value = { mode };
    }

    const admin = createAdminClient();
    const { error } = await admin.from('site_settings').upsert(
      {
        key,
        value,
        updated_by: actor.profile.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' }
    );

    if (error) {
      console.error('[api/admin/content] Upsert error:', error.message);
      return NextResponse.json({ error: 'Could not save settings.' }, { status: 400 });
    }

    await admin.from('audit_logs').insert({
      actor_id: actor.profile.id,
      action: 'update_site_settings',
      entity_type: 'site_settings',
      entity_id: actor.profile.id,
      details: {
        key,
        ...(key === 'contact'
          ? {
              bank_name: value?.bank_name || null,
              account_name: value?.account_name || null,
              account_number_last4: value?.account_number ? String(value.account_number).slice(-4) : null,
            }
          : key === 'registration_mode'
            ? { mode: value?.mode }
            : {}),
      },
    });

    return NextResponse.json({ ok: true, key, value });
  } catch (err) {
    console.error('[api/admin/content] Exception:', err?.message);
    return NextResponse.json({ error: 'Could not save settings.' }, { status: 500 });
  }
}
