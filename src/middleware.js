import { createServerClient } from '@supabase/ssr';
import { NextResponse } from 'next/server';

export async function middleware(request) {
  let supabaseResponse = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key || url.includes('your-project-id')) {
    if (process.env.NODE_ENV === 'production') {
      const pathname = request.nextUrl.pathname;
      if (pathname.startsWith('/dashboard') || pathname.startsWith('/admin')) {
        const loginUrl = request.nextUrl.clone();
        loginUrl.pathname = '/login';
        return NextResponse.redirect(loginUrl);
      }
    }
    return supabaseResponse;
  }

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  const pathname = request.nextUrl.pathname;
  const isProtected = pathname.startsWith('/dashboard') || pathname.startsWith('/admin');
  const isPrefetch =
    request.headers.get('next-router-prefetch') === '1' ||
    request.headers.get('purpose') === 'prefetch';

  if (!isProtected && !isPrefetch) {
    // Public auth pages don't need a Supabase round-trip on every load
    return supabaseResponse;
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (isProtected && !user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/login';
    loginUrl.searchParams.set('redirect', pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Enforce active non-deleted profile and admin/finance role on protected routes (single joined query; skip on prefetches)
  if (isProtected && user && !isPrefetch) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('id, account_status, is_deleted, user_roles!user_roles_profile_id_fkey(role)')
      .eq('user_id', user.id)
      .maybeSingle();

    if (!profile || profile.is_deleted || profile.account_status !== 'active') {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = '/login';
      loginUrl.searchParams.set('status', profile?.account_status || 'inactive');
      return NextResponse.redirect(loginUrl);
    }

    if (pathname.startsWith('/admin')) {
      const roleRow = Array.isArray(profile.user_roles) ? profile.user_roles[0] : profile.user_roles;
      const role = roleRow?.role || 'member';
      if (!['super_admin', 'admin', 'finance_officer'].includes(role)) {
        const dashUrl = request.nextUrl.clone();
        dashUrl.pathname = '/dashboard';
        return NextResponse.redirect(dashUrl);
      }

      if (
        role === 'finance_officer' &&
        (pathname.startsWith('/admin/members') ||
          pathname.startsWith('/admin/gallery') ||
          pathname.startsWith('/admin/content'))
      ) {
        const adminUrl = request.nextUrl.clone();
        adminUrl.pathname = '/admin';
        return NextResponse.redirect(adminUrl);
      }
    }
  }

  return supabaseResponse;
}

export const config = {
  matcher: ['/dashboard/:path*', '/admin/:path*', '/login', '/register'],
};
