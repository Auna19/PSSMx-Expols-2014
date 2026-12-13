import { NextResponse } from 'next/server';
import { isSupabaseServerConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const url = new URL(request.url);
  const deep = url.searchParams.get('deep') === '1';

  let dbStatus = 'skipped';
  if (deep && isSupabaseServerConfigured()) {
    try {
      const admin = createAdminClient();
      const { error } = await admin.from('site_settings').select('key').limit(1);
      dbStatus = error ? 'degraded' : 'ok';
    } catch {
      dbStatus = 'degraded';
    }
  }

  const healthy = dbStatus !== 'degraded';
  return NextResponse.json(
    { ok: healthy, db: dbStatus, timestamp: Date.now() },
    {
      status: healthy ? 200 : 503,
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
      },
    }
  );
}

export async function HEAD() {
  return new NextResponse(null, {
    status: 200,
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
    },
  });
}
