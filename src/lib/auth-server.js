import { createClient } from './supabase/server';
import { createAdminClient } from './supabase/admin';
import { canUserPerform } from './constants';

export async function getAuthenticatedActor() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const admin = createAdminClient();
  const { data: profile } = await admin
    .from('profiles')
    .select('id, first_name, last_name, email, account_status, is_deleted')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!profile || profile.is_deleted || profile.account_status !== 'active') {
    return null;
  }

  const { data: roleRow } = await admin
    .from('user_roles')
    .select('role, permissions')
    .eq('profile_id', profile.id)
    .maybeSingle();

  return {
    userId: user.id,
    profile,
    role: roleRow?.role || 'member',
    permissions: roleRow?.permissions || {},
  };
}

export function canPerform(actor, action) {
  if (!actor) return false;
  return canUserPerform(actor.role, actor.permissions || {}, action);
}
