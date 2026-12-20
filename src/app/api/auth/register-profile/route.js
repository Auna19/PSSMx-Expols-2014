import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

/**
 * Deprecated legacy profile registration route.
 * All alumni registrations must use POST /api/auth/signup.
 */
export async function POST() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    return NextResponse.json(
      { error: 'This endpoint is deprecated. Use /api/auth/signup.' },
      { status: 410 }
    );
  } catch {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
}
