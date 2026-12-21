-- ============================================================================
-- Migration 011: Supabase Performance Advisor Optimizations
-- Fixes:
--   1. auth_rls_initplan WARN on public.profiles
--   2. multiple_permissive_policies WARN on 7 tables
--   3. Missing covering indexes on foreign keys
-- ============================================================================

-- 1. Fix auth_rls_initplan on public.profiles
DROP POLICY IF EXISTS "profiles_select_self_or_finance_admin" ON public.profiles;
CREATE POLICY "profiles_select_self_or_finance_admin"
  ON public.profiles FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR private.is_finance_or_admin());

-- 2. Split FOR ALL write policies into INSERT/UPDATE/DELETE to eliminate duplicate SELECT policy evaluation

-- announcements
DROP POLICY IF EXISTS "announcements_write_admin" ON public.announcements;
CREATE POLICY "announcements_insert_admin" ON public.announcements FOR INSERT TO authenticated WITH CHECK (private.is_admin());
CREATE POLICY "announcements_update_admin" ON public.announcements FOR UPDATE TO authenticated USING (private.is_admin()) WITH CHECK (private.is_admin());
CREATE POLICY "announcements_delete_admin" ON public.announcements FOR DELETE TO authenticated USING (private.is_admin());

-- event_attendance
DROP POLICY IF EXISTS "event_attendance_write_own" ON public.event_attendance;
CREATE POLICY "event_attendance_insert_own" ON public.event_attendance FOR INSERT TO authenticated WITH CHECK (member_id = private.current_profile_id());
CREATE POLICY "event_attendance_update_own" ON public.event_attendance FOR UPDATE TO authenticated USING (member_id = private.current_profile_id()) WITH CHECK (member_id = private.current_profile_id());
CREATE POLICY "event_attendance_delete_own" ON public.event_attendance FOR DELETE TO authenticated USING (member_id = private.current_profile_id());

-- events
DROP POLICY IF EXISTS "events_write_admin" ON public.events;
CREATE POLICY "events_insert_admin" ON public.events FOR INSERT TO authenticated WITH CHECK (private.is_admin());
CREATE POLICY "events_update_admin" ON public.events FOR UPDATE TO authenticated USING (private.is_admin()) WITH CHECK (private.is_admin());
CREATE POLICY "events_delete_admin" ON public.events FOR DELETE TO authenticated USING (private.is_admin());

-- gallery
DROP POLICY IF EXISTS "gallery_write_admin" ON public.gallery;
CREATE POLICY "gallery_insert_admin" ON public.gallery FOR INSERT TO authenticated WITH CHECK (private.is_admin());
CREATE POLICY "gallery_update_admin" ON public.gallery FOR UPDATE TO authenticated USING (private.is_admin()) WITH CHECK (private.is_admin());
CREATE POLICY "gallery_delete_admin" ON public.gallery FOR DELETE TO authenticated USING (private.is_admin());

-- gallery_categories
DROP POLICY IF EXISTS "gallery_categories_write_admin" ON public.gallery_categories;
CREATE POLICY "gallery_categories_insert_admin" ON public.gallery_categories FOR INSERT TO authenticated WITH CHECK (private.is_admin());
CREATE POLICY "gallery_categories_update_admin" ON public.gallery_categories FOR UPDATE TO authenticated USING (private.is_admin()) WITH CHECK (private.is_admin());
CREATE POLICY "gallery_categories_delete_admin" ON public.gallery_categories FOR DELETE TO authenticated USING (private.is_admin());

-- site_settings
DROP POLICY IF EXISTS "site_settings_write_super_admin_only" ON public.site_settings;
CREATE POLICY "site_settings_insert_super_admin" ON public.site_settings FOR INSERT TO authenticated WITH CHECK (private.is_super_admin());
CREATE POLICY "site_settings_update_super_admin" ON public.site_settings FOR UPDATE TO authenticated USING (private.is_super_admin()) WITH CHECK (private.is_super_admin());
CREATE POLICY "site_settings_delete_super_admin" ON public.site_settings FOR DELETE TO authenticated USING (private.is_super_admin());

-- user_roles
DROP POLICY IF EXISTS "user_roles_write_super_admin_only" ON public.user_roles;
CREATE POLICY "user_roles_insert_super_admin" ON public.user_roles FOR INSERT TO authenticated WITH CHECK (private.is_super_admin());
CREATE POLICY "user_roles_update_super_admin" ON public.user_roles FOR UPDATE TO authenticated USING (private.is_super_admin()) WITH CHECK (private.is_super_admin());
CREATE POLICY "user_roles_delete_super_admin" ON public.user_roles FOR DELETE TO authenticated USING (private.is_super_admin());

-- 3. Add covering indexes for foreign keys (speeds up joins, deletes, and dashboard queries)
CREATE INDEX IF NOT EXISTS idx_contributions_member_id ON public.contributions(member_id);
CREATE INDEX IF NOT EXISTS idx_contributions_submission_id ON public.contributions(submission_id);
CREATE INDEX IF NOT EXISTS idx_contributions_approved_by ON public.contributions(approved_by);
CREATE INDEX IF NOT EXISTS idx_contribution_months_submission_id ON public.contribution_months(payment_submission_id);
CREATE INDEX IF NOT EXISTS idx_contribution_months_approved_by ON public.contribution_months(approved_by);
CREATE INDEX IF NOT EXISTS idx_payment_approvals_submission_id ON public.payment_approvals(submission_id);
CREATE INDEX IF NOT EXISTS idx_payment_approvals_admin_id ON public.payment_approvals(admin_id);
CREATE INDEX IF NOT EXISTS idx_payment_submissions_reviewed_by ON public.payment_submissions(reviewed_by);
CREATE INDEX IF NOT EXISTS idx_message_attachments_message_id ON public.message_attachments(message_id);
CREATE INDEX IF NOT EXISTS idx_messages_reply_to_id ON public.messages(reply_to_id);
CREATE INDEX IF NOT EXISTS idx_gallery_category_id ON public.gallery(category_id);
CREATE INDEX IF NOT EXISTS idx_gallery_uploaded_by ON public.gallery(uploaded_by);
CREATE INDEX IF NOT EXISTS idx_event_attendance_member_id ON public.event_attendance(member_id);
CREATE INDEX IF NOT EXISTS idx_events_created_by ON public.events(created_by);
CREATE INDEX IF NOT EXISTS idx_announcements_author_id ON public.announcements(author_id);
CREATE INDEX IF NOT EXISTS idx_documents_uploaded_by ON public.documents(uploaded_by);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_id ON public.audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_expenses_created_by ON public.expenses(created_by);
CREATE INDEX IF NOT EXISTS idx_financial_adjustments_created_by ON public.financial_adjustments(created_by);
CREATE INDEX IF NOT EXISTS idx_financial_transactions_created_by ON public.financial_transactions(created_by);
CREATE INDEX IF NOT EXISTS idx_opening_balances_created_by ON public.opening_balances(created_by);
CREATE INDEX IF NOT EXISTS idx_opening_balances_updated_by ON public.opening_balances(updated_by);
CREATE INDEX IF NOT EXISTS idx_chat_groups_created_by ON public.chat_groups(created_by);
CREATE INDEX IF NOT EXISTS idx_account_status_history_performed_by ON public.account_status_history(performed_by);
CREATE INDEX IF NOT EXISTS idx_member_invitations_invited_by ON public.member_invitations(invited_by);
CREATE INDEX IF NOT EXISTS idx_member_invitations_revoked_by ON public.member_invitations(revoked_by);
CREATE INDEX IF NOT EXISTS idx_member_invitations_accepted_profile ON public.member_invitations(accepted_profile_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_assigned_by ON public.user_roles(assigned_by);
CREATE INDEX IF NOT EXISTS idx_profiles_created_by_admin ON public.profiles(created_by_admin);
CREATE INDEX IF NOT EXISTS idx_profiles_suspended_by ON public.profiles(suspended_by);
CREATE INDEX IF NOT EXISTS idx_profiles_restored_by ON public.profiles(restored_by);
CREATE INDEX IF NOT EXISTS idx_profiles_deleted_by ON public.profiles(deleted_by);
