import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const token = String(searchParams.get('token') || '').trim();

    if (!token) {
      return NextResponse.json({ error: 'Invitation token is required.' }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: invite, error } = await admin
      .from('member_invitations')
      .select('id, email, first_name, last_name, status, expires_at')
      .eq('token', token)
      .maybeSingle();

    if (error || !invite) {
      return NextResponse.json({ error: 'This invitation link is invalid.' }, { status: 404 });
    }

    if (invite.status === 'accepted') {
      return NextResponse.json(
        { error: 'This invitation has already been used to register an account.' },
        { status: 400 }
      );
    }

    if (invite.status === 'revoked') {
      return NextResponse.json(
        { error: 'This invitation has been revoked by an administrator.' },
        { status: 400 }
      );
    }

    if (invite.status === 'expired' || new Date(invite.expires_at) < new Date()) {
      if (invite.status === 'pending') {
        await admin.from('member_invitations').update({ status: 'expired' }).eq('id', invite.id);
      }
      return NextResponse.json(
        { error: 'This invitation link has expired. Please ask an administrator to resend it.' },
        { status: 400 }
      );
    }

    return NextResponse.json({
      valid: true,
      email: invite.email,
      first_name: invite.first_name || '',
      last_name: invite.last_name || '',
      expires_at: invite.expires_at,
    });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Unable to verify invitation.' }, { status: 500 });
  }
}
