import { createClient } from './supabase/server';
import { createAdminClient } from './supabase/admin';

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
  const { role, permissions = {} } = actor;

  if (role === 'super_admin') return true;
  if (action === 'delete_member') return false; // Super Admin exclusive

  if (role === 'admin') {
    if (['set_opening_balance', 'add_income', 'view_financial_reports'].includes(action)) {
      return permissions[action] === true;
    }
    if (
      [
        'invite_member',
        'invite_members',
        'create_member',
        'create_member_account',
        'suspend_member',
        'restore_member',
        'add_expense',
        'export_reports',
        'view_members',
        'verify_payments',
      ].includes(action)
    ) {
      return permissions[action] !== false;
    }
    return false;
  }

  if (role === 'finance_officer') {
    if (['set_opening_balance', 'add_income'].includes(action)) {
      return permissions[action] === true;
    }
    if (['add_expense', 'export_reports', 'view_financial_reports', 'view_members', 'verify_payments'].includes(action)) {
      return permissions[action] !== false;
    }
    return false;
  }

  return false;
}
