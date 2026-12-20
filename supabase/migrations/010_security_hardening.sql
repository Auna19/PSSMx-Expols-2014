-- ============================================================================
-- Migration 010: Comprehensive Security, RLS, Storage & RPC Hardening
-- Closes Critical, High, Medium & Low database security findings:
--   C-1: Lock chat_group_members UPDATE + remove direct chat-attachments SELECT
--   C-4: Restrict profiles SELECT (stop PostgREST privacy bypass)
--   C-5: Restrict user_roles & profiles writes (stop admin -> super_admin)
--   C-6: Lock financial/ledger tables + harden payment approval/rejection RPCs
--   H-1/H-2: Enforce active member check across all tables/buckets; drop
--            direct profiles INSERT; expand profile immutable-column trigger
--   H-3/H-4: Drop mutable messages UPDATE; remove admin override on private DMs
--   H-5/H-6: Cap documents/gallery MIME & size; scope avatars & documents folders
--   M-1/M-4/M-5/M-6/L-2/L-4/L-5: Move RLS helpers to private schema, revoke
--            anon/authenticated RPC execution, add race-condition unique indexes,
--            guard notifications UPDATE, fix account_status_history constraint
-- ============================================================================

-- 1. Create non-API-exposed private schema for internal SECURITY DEFINER helpers
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

-- 2. Hardened internal helper functions in private schema
CREATE OR REPLACE FUNCTION private.current_profile_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private
AS $$
  SELECT id
  FROM public.profiles
  WHERE user_id = auth.uid()
    AND is_deleted = FALSE
    AND account_status = 'active'
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION private.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private
AS $$
  SELECT COALESCE(ur.role, 'member')
  FROM public.profiles p
  LEFT JOIN public.user_roles ur ON ur.profile_id = p.id
  WHERE p.user_id = auth.uid()
    AND p.is_deleted = FALSE
    AND p.account_status = 'active'
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION private.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private
AS $$
  SELECT COALESCE(private.current_user_role() = 'super_admin', FALSE);
$$;

CREATE OR REPLACE FUNCTION private.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private
AS $$
  SELECT COALESCE(private.current_user_role() IN ('super_admin', 'admin'), FALSE);
$$;

CREATE OR REPLACE FUNCTION private.is_finance_or_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private
AS $$
  SELECT COALESCE(private.current_user_role() IN ('super_admin', 'admin', 'finance_officer'), FALSE);
$$;

CREATE OR REPLACE FUNCTION private.is_public_chat_group(p_group_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.chat_groups cg
    WHERE cg.id = p_group_id
      AND cg.is_direct = FALSE
      AND cg.group_type <> 'admin'
  );
$$;

-- Hardened: derives caller internally via private.current_profile_id() (no oracle param)
CREATE OR REPLACE FUNCTION private.is_chat_group_member(p_group_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.chat_group_members cgm
    WHERE cgm.group_id = p_group_id
      AND cgm.member_id = private.current_profile_id()
  );
$$;

-- Unified chat access check: public channels, admin rooms (exco/finance), or DM participants ONLY
CREATE OR REPLACE FUNCTION private.can_access_chat_group(p_group_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private
AS $$
  SELECT
    private.current_profile_id() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.chat_groups cg
      WHERE cg.id = p_group_id
        AND (
          (cg.is_direct = FALSE AND cg.group_type <> 'admin')
          OR (cg.is_direct = FALSE AND cg.group_type = 'admin' AND private.is_finance_or_admin())
          OR (cg.is_direct = TRUE AND private.is_chat_group_member(cg.id))
        )
    );
$$;

-- 3. Hardened BEFORE UPDATE triggers
CREATE OR REPLACE FUNCTION private.prevent_profile_self_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
DECLARE
  v_target_role TEXT;
BEGIN
  IF auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF private.is_super_admin() THEN
    RETURN NEW;
  END IF;

  -- Regular admins cannot touch super_admin profiles or soft-delete accounts directly
  IF private.is_admin() THEN
    SELECT COALESCE(ur.role, 'member') INTO v_target_role
    FROM public.user_roles ur
    WHERE ur.profile_id = OLD.id
    LIMIT 1;

    IF v_target_role = 'super_admin' THEN
      RAISE EXCEPTION 'Only Super Admin can modify a Super Admin profile';
    END IF;

    IF NEW.is_deleted IS DISTINCT FROM OLD.is_deleted
       OR NEW.deleted_at IS DISTINCT FROM OLD.deleted_at
       OR NEW.deleted_by IS DISTINCT FROM OLD.deleted_by THEN
      RAISE EXCEPTION 'Account deletion requires Super Admin via API';
    END IF;

    RETURN NEW;
  END IF;

  -- Non-admins cannot mutate privileged identity, status, or moderation columns
  IF NEW.account_status IS DISTINCT FROM OLD.account_status
     OR NEW.is_deleted IS DISTINCT FROM OLD.is_deleted
     OR NEW.deleted_at IS DISTINCT FROM OLD.deleted_at
     OR NEW.deleted_by IS DISTINCT FROM OLD.deleted_by
     OR NEW.created_by_admin IS DISTINCT FROM OLD.created_by_admin
     OR NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.email IS DISTINCT FROM OLD.email
     OR NEW.member_code IS DISTINCT FROM OLD.member_code
     OR NEW.graduation_set IS DISTINCT FROM OLD.graduation_set
     OR NEW.suspension_reason IS DISTINCT FROM OLD.suspension_reason
     OR NEW.suspended_at IS DISTINCT FROM OLD.suspended_at
     OR NEW.suspended_by IS DISTINCT FROM OLD.suspended_by
     OR NEW.restored_at IS DISTINCT FROM OLD.restored_at
     OR NEW.restored_by IS DISTINCT FROM OLD.restored_by
     OR NEW.is_claimed IS DISTINCT FROM OLD.is_claimed
     OR NEW.is_imported IS DISTINCT FROM OLD.is_imported THEN
    RAISE EXCEPTION 'Unauthorized modification of protected profile fields';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION private.guard_chat_group_member_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
BEGIN
  IF auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF NEW.group_id IS DISTINCT FROM OLD.group_id
     OR NEW.member_id IS DISTINCT FROM OLD.member_id
     OR NEW.role IS DISTINCT FROM OLD.role THEN
    RAISE EXCEPTION 'Cannot modify group_id, member_id, or role on chat_group_members';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION private.guard_notification_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
BEGIN
  IF auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF NEW.recipient_id IS DISTINCT FROM OLD.recipient_id
     OR NEW.type IS DISTINCT FROM OLD.type
     OR NEW.title IS DISTINCT FROM OLD.title
     OR NEW.message IS DISTINCT FROM OLD.message
     OR NEW.link IS DISTINCT FROM OLD.link THEN
    RAISE EXCEPTION 'Only is_read may be updated on notifications';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA private FROM PUBLIC;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA private TO authenticated, service_role;

DROP TRIGGER IF EXISTS trg_prevent_profile_self_escalation ON public.profiles;
CREATE TRIGGER trg_prevent_profile_self_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION private.prevent_profile_self_escalation();

DROP TRIGGER IF EXISTS trg_guard_chat_group_member_update ON public.chat_group_members;
CREATE TRIGGER trg_guard_chat_group_member_update
  BEFORE UPDATE ON public.chat_group_members
  FOR EACH ROW
  EXECUTE FUNCTION private.guard_chat_group_member_update();

DROP TRIGGER IF EXISTS trg_guard_notification_update ON public.notifications;
CREATE TRIGGER trg_guard_notification_update
  BEFORE UPDATE ON public.notifications
  FOR EACH ROW
  EXECUTE FUNCTION private.guard_notification_update();

-- 4. Fix account_status_history CHECK constraint to include 'activated' (L-2)
ALTER TABLE public.account_status_history
  DROP CONSTRAINT IF EXISTS account_status_history_action_check;
ALTER TABLE public.account_status_history
  ADD CONSTRAINT account_status_history_action_check
  CHECK (action IN ('suspended', 'restored', 'activated', 'deleted', 'created_by_admin'));

-- 5. Unique partial indexes to eliminate TOCTOU race conditions (M-6)
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_pending_invitation_email
  ON public.member_invitations (LOWER(email))
  WHERE status = 'pending';

CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_opening_balance
  ON public.opening_balances ((TRUE))
  WHERE is_active = TRUE;

-- 6. Replace ALL public table RLS policies with hardened private.* policies

-- 6.1 profiles (C-4, C-5, H-1, H-2)
DROP POLICY IF EXISTS "Authenticated members view profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users insert own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Admins delete profiles" ON public.profiles;

CREATE POLICY "profiles_select_self_or_finance_admin"
  ON public.profiles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR private.is_finance_or_admin());

CREATE POLICY "profiles_insert_admin_only"
  ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (private.is_admin());

CREATE POLICY "profiles_update_self_or_super_admin"
  ON public.profiles FOR UPDATE TO authenticated
  USING (id = private.current_profile_id() OR private.is_super_admin())
  WITH CHECK (id = private.current_profile_id() OR private.is_super_admin());

-- 6.2 user_roles (C-5, H-1)
DROP POLICY IF EXISTS "Authenticated read user roles" ON public.user_roles;
DROP POLICY IF EXISTS "Admins manage user roles" ON public.user_roles;

CREATE POLICY "user_roles_select_self_or_finance_admin"
  ON public.user_roles FOR SELECT TO authenticated
  USING (profile_id = private.current_profile_id() OR private.is_finance_or_admin());

CREATE POLICY "user_roles_write_super_admin_only"
  ON public.user_roles FOR ALL TO authenticated
  USING (private.is_super_admin())
  WITH CHECK (private.is_super_admin());

-- 6.3 payment_submissions (C-6, M-5)
DROP POLICY IF EXISTS "Members view own submissions or finance/admin view all" ON public.payment_submissions;
DROP POLICY IF EXISTS "Members create own submissions" ON public.payment_submissions;
DROP POLICY IF EXISTS "Finance/Admin update submissions" ON public.payment_submissions;

CREATE POLICY "payment_submissions_select_own_or_finance_admin"
  ON public.payment_submissions FOR SELECT TO authenticated
  USING (member_id = private.current_profile_id() OR private.is_finance_or_admin());

CREATE POLICY "payment_submissions_insert_validated"
  ON public.payment_submissions FOR INSERT TO authenticated
  WITH CHECK (
    member_id = private.current_profile_id()
    AND status = 'pending'
    AND reviewed_by IS NULL
    AND reviewed_at IS NULL
    AND rejection_reason IS NULL
    AND month_count > 0
    AND jsonb_typeof(selected_months) = 'array'
    AND jsonb_array_length(selected_months) = month_count
    AND total_amount = month_count * 1000
    AND (receipt_url IS NULL OR split_part(receipt_url, '/', 1) = private.current_profile_id()::text)
  );

-- 6.4 payment_approvals
DROP POLICY IF EXISTS "Finance/Admin view approvals" ON public.payment_approvals;
CREATE POLICY "payment_approvals_select_finance_admin"
  ON public.payment_approvals FOR SELECT TO authenticated
  USING (private.is_finance_or_admin());

-- 6.5 contributions & contribution_months (C-6: remove direct client write policies)
DROP POLICY IF EXISTS "Members view own contributions or admin" ON public.contributions;
DROP POLICY IF EXISTS "Finance/Admin manage contributions" ON public.contributions;
CREATE POLICY "contributions_select_own_or_finance_admin"
  ON public.contributions FOR SELECT TO authenticated
  USING (member_id = private.current_profile_id() OR private.is_finance_or_admin());

DROP POLICY IF EXISTS "Members view own contribution months or admin" ON public.contribution_months;
DROP POLICY IF EXISTS "Finance/Admin manage contribution months" ON public.contribution_months;
CREATE POLICY "contribution_months_select_own_or_finance_admin"
  ON public.contribution_months FOR SELECT TO authenticated
  USING (member_id = private.current_profile_id() OR private.is_finance_or_admin());

-- 6.6 opening_balances, expenses, financial_transactions, financial_adjustments (C-6, H-1)
DROP POLICY IF EXISTS "Authenticated view opening balances" ON public.opening_balances;
DROP POLICY IF EXISTS "Finance/Admin manage opening balances" ON public.opening_balances;
CREATE POLICY "opening_balances_select_active_members"
  ON public.opening_balances FOR SELECT TO authenticated
  USING (private.current_profile_id() IS NOT NULL);

DROP POLICY IF EXISTS "Authenticated view expenses" ON public.expenses;
DROP POLICY IF EXISTS "Finance/Admin manage expenses" ON public.expenses;
CREATE POLICY "expenses_select_active_members"
  ON public.expenses FOR SELECT TO authenticated
  USING (private.current_profile_id() IS NOT NULL);

DROP POLICY IF EXISTS "Authenticated view financial transactions" ON public.financial_transactions;
DROP POLICY IF EXISTS "Finance/Admin manage financial transactions" ON public.financial_transactions;
CREATE POLICY "financial_transactions_select_active_members"
  ON public.financial_transactions FOR SELECT TO authenticated
  USING (private.current_profile_id() IS NOT NULL);

DROP POLICY IF EXISTS "Authenticated view financial adjustments" ON public.financial_adjustments;
DROP POLICY IF EXISTS "Finance/Admin insert financial adjustments" ON public.financial_adjustments;
CREATE POLICY "financial_adjustments_select_active_members"
  ON public.financial_adjustments FOR SELECT TO authenticated
  USING (private.current_profile_id() IS NOT NULL);

-- 6.7 member_invitations (M-4: server-only via /api/admin/invitations)
DROP POLICY IF EXISTS "Admins manage member invitations" ON public.member_invitations;

-- 6.8 chat_groups (H-1, H-4)
DROP POLICY IF EXISTS "Members view authorized chat groups" ON public.chat_groups;
DROP POLICY IF EXISTS "Admins manage chat groups" ON public.chat_groups;

CREATE POLICY "chat_groups_select_authorized"
  ON public.chat_groups FOR SELECT TO authenticated
  USING (private.can_access_chat_group(id));

CREATE POLICY "chat_groups_insert_admin_non_direct"
  ON public.chat_groups FOR INSERT TO authenticated
  WITH CHECK (private.is_admin() AND is_direct = FALSE);

CREATE POLICY "chat_groups_update_super_admin_non_direct"
  ON public.chat_groups FOR UPDATE TO authenticated
  USING (private.is_super_admin() AND is_direct = FALSE)
  WITH CHECK (private.is_super_admin() AND is_direct = FALSE);

CREATE POLICY "chat_groups_delete_super_admin_non_direct"
  ON public.chat_groups FOR DELETE TO authenticated
  USING (private.is_super_admin() AND is_direct = FALSE);

-- 6.9 chat_group_members (C-1, H-1, H-4)
DROP POLICY IF EXISTS "chat_group_members_select_scoped" ON public.chat_group_members;
DROP POLICY IF EXISTS "chat_group_members_insert_scoped" ON public.chat_group_members;
DROP POLICY IF EXISTS "chat_group_members_update_own" ON public.chat_group_members;
DROP POLICY IF EXISTS "chat_group_members_delete_own" ON public.chat_group_members;

CREATE POLICY "chat_group_members_select_scoped"
  ON public.chat_group_members FOR SELECT TO authenticated
  USING (
    private.current_profile_id() IS NOT NULL
    AND (
      member_id = private.current_profile_id()
      OR private.is_public_chat_group(group_id)
    )
  );

CREATE POLICY "chat_group_members_insert_public_only"
  ON public.chat_group_members FOR INSERT TO authenticated
  WITH CHECK (
    member_id = private.current_profile_id()
    AND private.is_public_chat_group(group_id)
  );

CREATE POLICY "chat_group_members_update_own_read_only"
  ON public.chat_group_members FOR UPDATE TO authenticated
  USING (member_id = private.current_profile_id())
  WITH CHECK (member_id = private.current_profile_id());

CREATE POLICY "chat_group_members_delete_own_public"
  ON public.chat_group_members FOR DELETE TO authenticated
  USING (
    member_id = private.current_profile_id()
    AND private.is_public_chat_group(group_id)
  );

-- 6.10 messages & message_attachments (H-1, H-3, H-4, L-5)
DROP POLICY IF EXISTS "Members view messages in accessible groups" ON public.messages;
DROP POLICY IF EXISTS "messages_insert_scoped" ON public.messages;
DROP POLICY IF EXISTS "Senders or admins update messages" ON public.messages;

CREATE POLICY "messages_select_authorized"
  ON public.messages FOR SELECT TO authenticated
  USING (private.can_access_chat_group(group_id));

CREATE POLICY "messages_insert_authorized"
  ON public.messages FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = private.current_profile_id()
    AND private.can_access_chat_group(group_id)
  );

DROP POLICY IF EXISTS "message_attachments_select_scoped" ON public.message_attachments;
DROP POLICY IF EXISTS "message_attachments_insert_scoped" ON public.message_attachments;

CREATE POLICY "message_attachments_select_authorized"
  ON public.message_attachments FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.messages m
      WHERE m.id = message_attachments.message_id
        AND private.can_access_chat_group(m.group_id)
    )
  );

CREATE POLICY "message_attachments_insert_authorized"
  ON public.message_attachments FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.messages m
      WHERE m.id = message_attachments.message_id
        AND m.sender_id = private.current_profile_id()
        AND private.can_access_chat_group(m.group_id)
    )
  );

-- 6.11 documents, announcements, events, event_attendance (H-1)
DROP POLICY IF EXISTS "Authenticated view documents" ON public.documents;
DROP POLICY IF EXISTS "Authenticated upload documents" ON public.documents;
DROP POLICY IF EXISTS "Admins or uploaders manage documents" ON public.documents;

CREATE POLICY "documents_select_active_members"
  ON public.documents FOR SELECT TO authenticated
  USING (private.current_profile_id() IS NOT NULL);

CREATE POLICY "documents_insert_active_members"
  ON public.documents FOR INSERT TO authenticated
  WITH CHECK (uploaded_by = private.current_profile_id());

CREATE POLICY "documents_delete_owner_or_admin"
  ON public.documents FOR DELETE TO authenticated
  USING (uploaded_by = private.current_profile_id() OR private.is_admin());

DROP POLICY IF EXISTS "Authenticated view announcements" ON public.announcements;
DROP POLICY IF EXISTS "Admins manage announcements" ON public.announcements;

CREATE POLICY "announcements_select_active_members"
  ON public.announcements FOR SELECT TO authenticated
  USING (private.current_profile_id() IS NOT NULL);

CREATE POLICY "announcements_write_admin"
  ON public.announcements FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "Authenticated view events" ON public.events;
DROP POLICY IF EXISTS "Admins manage events" ON public.events;

CREATE POLICY "events_select_active_members"
  ON public.events FOR SELECT TO authenticated
  USING (private.current_profile_id() IS NOT NULL);

CREATE POLICY "events_write_admin"
  ON public.events FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "Authenticated view event attendance" ON public.event_attendance;
DROP POLICY IF EXISTS "Members manage own RSVP" ON public.event_attendance;

CREATE POLICY "event_attendance_select_active_members"
  ON public.event_attendance FOR SELECT TO authenticated
  USING (private.current_profile_id() IS NOT NULL);

CREATE POLICY "event_attendance_write_own"
  ON public.event_attendance FOR ALL TO authenticated
  USING (member_id = private.current_profile_id())
  WITH CHECK (member_id = private.current_profile_id());

-- 6.12 notifications & push_subscriptions (H-1, L-4)
DROP POLICY IF EXISTS "Members view own notifications" ON public.notifications;
DROP POLICY IF EXISTS "Members update own notifications" ON public.notifications;
DROP POLICY IF EXISTS "notifications_insert_admin_only" ON public.notifications;

CREATE POLICY "notifications_select_own"
  ON public.notifications FOR SELECT TO authenticated
  USING (recipient_id = private.current_profile_id());

CREATE POLICY "notifications_update_own_is_read"
  ON public.notifications FOR UPDATE TO authenticated
  USING (recipient_id = private.current_profile_id())
  WITH CHECK (recipient_id = private.current_profile_id());

CREATE POLICY "notifications_insert_admin_only"
  ON public.notifications FOR INSERT TO authenticated
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "Users manage own push subscriptions" ON public.push_subscriptions;
CREATE POLICY "push_subscriptions_manage_own"
  ON public.push_subscriptions FOR ALL TO authenticated
  USING (profile_id = private.current_profile_id())
  WITH CHECK (profile_id = private.current_profile_id());

-- 6.13 audit_logs & account_status_history (L-2)
DROP POLICY IF EXISTS "Admins view audit logs" ON public.audit_logs;
DROP POLICY IF EXISTS "audit_logs_insert_admin_only" ON public.audit_logs;

CREATE POLICY "audit_logs_select_admin"
  ON public.audit_logs FOR SELECT TO authenticated
  USING (private.is_admin());

CREATE POLICY "audit_logs_insert_admin_self_actor"
  ON public.audit_logs FOR INSERT TO authenticated
  WITH CHECK (private.is_admin() AND actor_id = private.current_profile_id());

DROP POLICY IF EXISTS "Admins view account status history" ON public.account_status_history;
DROP POLICY IF EXISTS "Admins insert account status history" ON public.account_status_history;

CREATE POLICY "account_status_history_select_admin"
  ON public.account_status_history FOR SELECT TO authenticated
  USING (private.is_admin());

CREATE POLICY "account_status_history_insert_admin_self"
  ON public.account_status_history FOR INSERT TO authenticated
  WITH CHECK (private.is_admin() AND performed_by = private.current_profile_id());

-- 6.14 gallery, gallery_categories, site_settings (M-4)
DROP POLICY IF EXISTS "Admins manage gallery" ON public.gallery;
CREATE POLICY "gallery_write_admin"
  ON public.gallery FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "Admins manage gallery categories" ON public.gallery_categories;
CREATE POLICY "gallery_categories_write_admin"
  ON public.gallery_categories FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "Admins manage site settings" ON public.site_settings;
CREATE POLICY "site_settings_write_super_admin_only"
  ON public.site_settings FOR ALL TO authenticated
  USING (private.is_super_admin())
  WITH CHECK (private.is_super_admin());

-- 7. Harden Storage Buckets & Policies (C-1, H-5, H-6)
UPDATE storage.buckets
SET file_size_limit = 5242880,
    allowed_mime_types = ARRAY[
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'text/plain',
      'image/jpeg',
      'image/png',
      'image/webp'
    ]
WHERE id = 'documents';

UPDATE storage.buckets
SET file_size_limit = 1048576,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
WHERE id = 'gallery';

-- avatars: scope writes strictly to auth.uid() folder (H-6)
DROP POLICY IF EXISTS "Authenticated upload avatars" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated update avatars" ON storage.objects;

CREATE POLICY "avatars_insert_own_folder"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND private.current_profile_id() IS NOT NULL
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "avatars_update_own_folder"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'avatars'
    AND private.current_profile_id() IS NOT NULL
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'avatars'
    AND private.current_profile_id() IS NOT NULL
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "avatars_delete_own_folder"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'avatars'
    AND private.current_profile_id() IS NOT NULL
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- gallery: admin writes via private.is_admin()
DROP POLICY IF EXISTS "Admins manage gallery storage" ON storage.objects;
CREATE POLICY "gallery_storage_admin_manage"
  ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'gallery' AND private.is_admin())
  WITH CHECK (bucket_id = 'gallery' AND private.is_admin());

-- receipts: active owner upload; owner or finance/admin read
DROP POLICY IF EXISTS "Members upload own receipts" ON storage.objects;
DROP POLICY IF EXISTS "Owners or finance/admin read receipts" ON storage.objects;

CREATE POLICY "receipts_insert_own_folder"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'receipts'
    AND private.current_profile_id() IS NOT NULL
    AND (storage.foldername(name))[1] = private.current_profile_id()::text
  );

CREATE POLICY "receipts_select_owner_or_finance_admin"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'receipts'
    AND (
      (storage.foldername(name))[1] = private.current_profile_id()::text
      OR private.is_finance_or_admin()
    )
  );

-- documents: scoped folders + protect financial supporting files + allow owner/admin delete (H-5)
DROP POLICY IF EXISTS "Authenticated read documents storage" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated upload documents storage" ON storage.objects;

CREATE POLICY "documents_storage_select_scoped"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'documents'
    AND private.current_profile_id() IS NOT NULL
    AND (
      (storage.foldername(name))[1] NOT IN ('opening-balance', 'financial-entries')
      OR private.is_finance_or_admin()
    )
  );

CREATE POLICY "documents_storage_insert_scoped"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'documents'
    AND private.current_profile_id() IS NOT NULL
    AND (
      (storage.foldername(name))[1] = private.current_profile_id()::text
      OR (
        private.is_finance_or_admin()
        AND (storage.foldername(name))[1] IN ('opening-balance', 'financial-entries')
      )
    )
  );

CREATE POLICY "documents_storage_delete_owner_or_admin"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'documents'
    AND private.current_profile_id() IS NOT NULL
    AND (
      (storage.foldername(name))[1] = private.current_profile_id()::text
      OR private.is_admin()
    )
  );

-- chat-attachments: REMOVE direct client SELECT (signed server-side in /api/chat/message) & scope INSERT (C-1)
DROP POLICY IF EXISTS "Authenticated read chat attachments" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated upload chat attachments" ON storage.objects;

CREATE POLICY "chat_attachments_insert_authorized_group"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'chat-attachments'
    AND private.current_profile_id() IS NOT NULL
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    AND private.can_access_chat_group(((storage.foldername(name))[1])::uuid)
  );

-- 8. Harden payment approval & rejection RPCs (C-6) and lock down ALL public SECURITY DEFINER RPCs (M-1)
DROP FUNCTION IF EXISTS public.approve_payment_submission(UUID, TEXT);
CREATE OR REPLACE FUNCTION public.approve_payment_submission(
  p_submission_id UUID,
  p_notes TEXT DEFAULT NULL,
  p_reviewer_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
DECLARE
  v_admin_id UUID;
  v_sub RECORD;
  v_contrib_id UUID;
  v_month JSONB;
  v_year INTEGER;
  v_m INTEGER;
  v_existing_cleared INTEGER;
BEGIN
  IF auth.role() = 'service_role' THEN
    v_admin_id := p_reviewer_id;
  ELSE
    IF NOT private.is_finance_or_admin() THEN
      RAISE EXCEPTION 'Unauthorized: only finance officers or admins can approve payments';
    END IF;
    v_admin_id := private.current_profile_id();
  END IF;

  IF v_admin_id IS NULL THEN
    RAISE EXCEPTION 'Reviewer profile ID is required';
  END IF;

  SELECT * INTO v_sub
    FROM public.payment_submissions
    WHERE id = p_submission_id
    FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment submission not found';
  END IF;

  IF v_sub.member_id = v_admin_id THEN
    RAISE EXCEPTION 'Members cannot approve their own payments';
  END IF;

  IF v_sub.status <> 'pending' THEN
    RAISE EXCEPTION 'Only pending payment submissions can be approved (current status: %)', v_sub.status;
  END IF;

  IF jsonb_typeof(v_sub.selected_months) <> 'array'
     OR jsonb_array_length(v_sub.selected_months) <> v_sub.month_count
     OR v_sub.month_count <= 0
     OR v_sub.total_amount <> v_sub.month_count * 1000 THEN
    RAISE EXCEPTION 'Payment submission month count or amount mismatch';
  END IF;

  -- Prevent duplicate ledger income for already-cleared months
  FOR v_month IN SELECT * FROM jsonb_array_elements(v_sub.selected_months)
  LOOP
    v_year := (v_month->>'year')::INTEGER;
    v_m := (v_month->>'month')::INTEGER;

    SELECT COUNT(*) INTO v_existing_cleared
    FROM public.contribution_months
    WHERE member_id = v_sub.member_id
      AND year = v_year
      AND month = v_m
      AND status = 'cleared';

    IF v_existing_cleared > 0 THEN
      RAISE EXCEPTION 'Month %-% is already cleared for this member', v_year, v_m;
    END IF;
  END LOOP;

  UPDATE public.payment_submissions
    SET status = 'approved',
        reviewed_by = v_admin_id,
        reviewed_at = NOW(),
        updated_at = NOW()
    WHERE id = p_submission_id;

  INSERT INTO public.payment_approvals (submission_id, admin_id, decision, notes)
    VALUES (p_submission_id, v_admin_id, 'approved', p_notes);

  INSERT INTO public.contributions (
    member_id, submission_id, total_amount, month_count,
    payment_date, reference, source, status, approved_by, approved_at, notes
  ) VALUES (
    v_sub.member_id, p_submission_id, v_sub.total_amount, v_sub.month_count,
    v_sub.payment_date, v_sub.payment_reference, 'platform', 'approved',
    v_admin_id, NOW(), p_notes
  ) RETURNING id INTO v_contrib_id;

  FOR v_month IN SELECT * FROM jsonb_array_elements(v_sub.selected_months)
  LOOP
    v_year := (v_month->>'year')::INTEGER;
    v_m := (v_month->>'month')::INTEGER;

    INSERT INTO public.contribution_months (
      member_id, year, month, amount, status, source,
      payment_submission_id, contribution_id, payment_date,
      payment_reference, approved_by, cleared_at
    ) VALUES (
      v_sub.member_id, v_year, v_m, 1000.00, 'cleared', 'platform',
      p_submission_id, v_contrib_id, v_sub.payment_date,
      v_sub.payment_reference, v_admin_id, NOW()
    )
    ON CONFLICT (member_id, year, month) DO UPDATE
      SET status = 'cleared',
          source = 'platform',
          payment_submission_id = p_submission_id,
          contribution_id = v_contrib_id,
          payment_date = v_sub.payment_date,
          payment_reference = v_sub.payment_reference,
          approved_by = v_admin_id,
          cleared_at = NOW(),
          updated_at = NOW();
  END LOOP;

  INSERT INTO public.financial_transactions (
    transaction_type, category, title, description,
    amount, transaction_date, source, reference_id, created_by
  ) VALUES (
    'income', 'Monthly Contributions',
    'Member Contribution (' || v_sub.month_count || ' month' || CASE WHEN v_sub.month_count > 1 THEN 's' ELSE '' END || ')',
    COALESCE(v_sub.note, 'Approved platform contribution'),
    v_sub.total_amount, v_sub.payment_date, 'platform_contribution', v_contrib_id, v_admin_id
  );

  INSERT INTO public.notifications (recipient_id, type, title, message, link)
    VALUES (
      v_sub.member_id, 'payment_approved',
      'Payment Approved',
      'Your contribution of ₦' || TO_CHAR(v_sub.total_amount, 'FM999,999,990') || ' for ' || v_sub.month_count || ' month(s) has been approved.',
      '/dashboard/contributions'
    );

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, details)
    VALUES (
      v_admin_id, 'approve_payment', 'payment_submission', p_submission_id,
      jsonb_build_object('amount', v_sub.total_amount, 'months', v_sub.month_count, 'member_id', v_sub.member_id)
    );

  RETURN jsonb_build_object('success', true, 'contribution_id', v_contrib_id);
END;
$$;

DROP FUNCTION IF EXISTS public.reject_payment_submission(UUID, TEXT, BOOLEAN);
CREATE OR REPLACE FUNCTION public.reject_payment_submission(
  p_submission_id UUID,
  p_reason TEXT,
  p_requires_resubmission BOOLEAN DEFAULT FALSE,
  p_reviewer_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
DECLARE
  v_admin_id UUID;
  v_sub RECORD;
  v_new_status TEXT;
  v_month JSONB;
BEGIN
  IF auth.role() = 'service_role' THEN
    v_admin_id := p_reviewer_id;
  ELSE
    IF NOT private.is_finance_or_admin() THEN
      RAISE EXCEPTION 'Unauthorized: only finance officers or admins can reject payments';
    END IF;
    v_admin_id := private.current_profile_id();
  END IF;

  IF v_admin_id IS NULL THEN
    RAISE EXCEPTION 'Reviewer profile ID is required';
  END IF;

  v_new_status := CASE WHEN p_requires_resubmission THEN 'requires_resubmission' ELSE 'rejected' END;

  SELECT * INTO v_sub FROM public.payment_submissions WHERE id = p_submission_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment submission not found';
  END IF;

  IF v_sub.member_id = v_admin_id THEN
    RAISE EXCEPTION 'Members cannot reject their own payments';
  END IF;

  IF v_sub.status <> 'pending' THEN
    RAISE EXCEPTION 'Only pending payment submissions can be rejected (current status: %)', v_sub.status;
  END IF;

  UPDATE public.payment_submissions
    SET status = v_new_status,
        rejection_reason = p_reason,
        reviewed_by = v_admin_id,
        reviewed_at = NOW(),
        updated_at = NOW()
    WHERE id = p_submission_id;

  INSERT INTO public.payment_approvals (submission_id, admin_id, decision, notes)
    VALUES (p_submission_id, v_admin_id, v_new_status, p_reason);

  FOR v_month IN SELECT * FROM jsonb_array_elements(v_sub.selected_months)
  LOOP
    UPDATE public.contribution_months
      SET status = 'rejected',
          updated_at = NOW()
      WHERE member_id = v_sub.member_id
        AND year = (v_month->>'year')::INTEGER
        AND month = (v_month->>'month')::INTEGER
        AND payment_submission_id = p_submission_id
        AND status = 'pending';
  END LOOP;

  INSERT INTO public.notifications (recipient_id, type, title, message, link)
    VALUES (
      v_sub.member_id, 'payment_rejected',
      CASE WHEN p_requires_resubmission THEN 'Payment Requires Resubmission' ELSE 'Payment Rejected' END,
      'Your payment submission of ₦' || TO_CHAR(v_sub.total_amount, 'FM999,999,990') || ' was ' ||
      CASE WHEN p_requires_resubmission THEN 'returned for resubmission' ELSE 'rejected' END || ': ' || COALESCE(p_reason, 'No reason provided'),
      '/dashboard/contributions'
    );

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, details)
    VALUES (
      v_admin_id, v_new_status, 'payment_submission', p_submission_id,
      jsonb_build_object('reason', p_reason, 'member_id', v_sub.member_id)
    );

  RETURN jsonb_build_object('success', true, 'status', v_new_status);
END;
$$;

-- 9. Revoke direct anon/authenticated execution of all public SECURITY DEFINER RPCs (clears Supabase advisors 0028 & 0029)
REVOKE EXECUTE ON FUNCTION public.approve_payment_submission(UUID, TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.approve_payment_submission(UUID, TEXT, UUID) TO service_role;

REVOKE EXECUTE ON FUNCTION public.reject_payment_submission(UUID, TEXT, BOOLEAN, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reject_payment_submission(UUID, TEXT, BOOLEAN, UUID) TO service_role;

REVOKE EXECUTE ON FUNCTION public.get_financial_summary() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_financial_summary() TO service_role;

REVOKE EXECUTE ON FUNCTION public.get_public_stats() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_stats() TO service_role;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'rls_auto_enable'
  ) THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated';
  END IF;
END $$;

-- 10. Drop superseded public RLS helper functions (now safely isolated inside private schema)
DROP FUNCTION IF EXISTS public.is_chat_group_member(UUID, UUID);
DROP FUNCTION IF EXISTS public.is_public_chat_group(UUID);
DROP FUNCTION IF EXISTS public.is_finance_or_admin();
DROP FUNCTION IF EXISTS public.is_admin();
DROP FUNCTION IF EXISTS public.current_user_role();
DROP FUNCTION IF EXISTS public.current_profile_id();
DROP FUNCTION IF EXISTS public.prevent_profile_self_escalation();
