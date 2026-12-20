import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

function getSafeNextPath(raw) {
  const next = String(raw || '').trim();
  // Strictly permit only relative internal paths starting with a single slash
  if (/^\/(?!\/|\\)/.test(next) && !next.includes('\r') && !next.includes('\n')) {
    return next;
  }
  return '/dashboard';
}

export async function GET(request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const nextPath = getSafeNextPath(searchParams.get('next'));

  if (code) {
    try {
      const supabase = await createClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        return NextResponse.redirect(`${origin}${nextPath}`);
      }
    } catch (err) {
      console.error('[auth/callback] Code exchange failed:', err?.message);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
