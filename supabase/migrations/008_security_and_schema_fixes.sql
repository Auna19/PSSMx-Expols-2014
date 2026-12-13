-- ============================================================================
-- PSSMx Expols — Migration 008: Security Hardening, RLS Tightening,
-- Schema Drift Fixes & Performance Indexes
-- ============================================================================

-- 1. Schema Drift Fixes (align profiles & member_invitations with API routes)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS deleted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_account_status_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_account_status_check
  CHECK (account_status IN ('pending', 'active', 'suspended', 'deleted'));

ALTER TABLE public.member_invitations
  ADD COLUMN IF NOT EXISTS accepted_profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

-- 2. Enforce Active & Non-Deleted Status in RLS Helper Functions
CREATE OR REPLACE FUNCTION public.current_profile_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id
  FROM public.profiles
  WHERE user_id = auth.uid()
    AND account_status = 'active'
    AND COALESCE(is_deleted, FALSE) = FALSE
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT ur.role
  FROM public.user_roles ur
  JOIN public.profiles p ON p.id = ur.profile_id
  WHERE p.user_id = auth.uid()
    AND p.account_status = 'active'
    AND COALESCE(p.is_deleted, FALSE) = FALSE
  LIMIT 1;
$$;

-- 3. Prevent Non-Admin Self-Escalation on profiles (account_status, is_deleted, etc.)
CREATE OR REPLACE FUNCTION public.prevent_profile_self_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Allow service_role (auth.uid() IS NULL) and admins
  IF auth.uid() IS NULL OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF NEW.account_status IS DISTINCT FROM OLD.account_status
     OR NEW.is_deleted IS DISTINCT FROM OLD.is_deleted
     OR NEW.deleted_at IS DISTINCT FROM OLD.deleted_at
     OR NEW.deleted_by IS DISTINCT FROM OLD.deleted_by
     OR NEW.created_by_admin IS DISTINCT FROM OLD.created_by_admin THEN
    RAISE EXCEPTION 'Unauthorized modification of protected profile fields';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_profile_self_escalation ON public.profiles;
CREATE TRIGGER trg_prevent_profile_self_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_profile_self_escalation();

-- 4. Tighten RLS on chat_group_members (prevent self-joining private DMs or admin channels)
DROP POLICY IF EXISTS "Members view chat group memberships" ON public.chat_group_members;
DROP POLICY IF EXISTS "Members join or admins manage memberships" ON public.chat_group_members;
DROP POLICY IF EXISTS "chat_group_members_select" ON public.chat_group_members;
DROP POLICY IF EXISTS "chat_group_members_manage" ON public.chat_group_members;
DROP POLICY IF EXISTS "Members can view chat group members" ON public.chat_group_members;
DROP POLICY IF EXISTS "Members can manage own membership" ON public.chat_group_members;
DROP POLICY IF EXISTS "chat_group_members_select_scoped" ON public.chat_group_members;
DROP POLICY IF EXISTS "chat_group_members_insert_scoped" ON public.chat_group_members;
DROP POLICY IF EXISTS "chat_group_members_update_own" ON public.chat_group_members;
DROP POLICY IF EXISTS "chat_group_members_delete_own" ON public.chat_group_members;

CREATE POLICY "chat_group_members_select_scoped"
  ON public.chat_group_members
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR member_id = public.current_profile_id()
    OR EXISTS (
      SELECT 1
      FROM public.chat_groups cg
      WHERE cg.id = chat_group_members.group_id
        AND COALESCE(cg.is_direct, FALSE) = FALSE
        AND cg.group_type <> 'admin'
    )
  );

CREATE POLICY "chat_group_members_insert_scoped"
  ON public.chat_group_members
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_admin()
    OR (
      member_id = public.current_profile_id()
      AND EXISTS (
        SELECT 1
        FROM public.chat_groups cg
        WHERE cg.id = chat_group_members.group_id
          AND COALESCE(cg.is_direct, FALSE) = FALSE
          AND cg.group_type <> 'admin'
      )
    )
  );

CREATE POLICY "chat_group_members_update_own"
  ON public.chat_group_members
  FOR UPDATE
  TO authenticated
  USING (public.is_admin() OR member_id = public.current_profile_id())
  WITH CHECK (public.is_admin() OR member_id = public.current_profile_id());

CREATE POLICY "chat_group_members_delete_own"
  ON public.chat_group_members
  FOR DELETE
  TO authenticated
  USING (public.is_admin() OR member_id = public.current_profile_id());

-- 5. Tighten RLS on messages & message_attachments (scope to accessible groups)
DROP POLICY IF EXISTS "Members send messages" ON public.messages;
DROP POLICY IF EXISTS "messages_insert_scoped" ON public.messages;
CREATE POLICY "messages_insert_scoped"
  ON public.messages
  FOR INSERT
  TO authenticated
  WITH CHECK (
    sender_id = public.current_profile_id()
    AND EXISTS (
      SELECT 1
      FROM public.chat_groups cg
      WHERE cg.id = messages.group_id
        AND (
          public.is_admin()
          OR (COALESCE(cg.is_direct, FALSE) = FALSE AND cg.group_type <> 'admin')
          OR EXISTS (
            SELECT 1
            FROM public.chat_group_members cgm
            WHERE cgm.group_id = cg.id
              AND cgm.member_id = public.current_profile_id()
          )
        )
    )
  );

DROP POLICY IF EXISTS "Members view attachments" ON public.message_attachments;
DROP POLICY IF EXISTS "Members insert attachments" ON public.message_attachments;
DROP POLICY IF EXISTS "message_attachments_select" ON public.message_attachments;
DROP POLICY IF EXISTS "message_attachments_insert" ON public.message_attachments;
DROP POLICY IF EXISTS "Authenticated users can view message attachments" ON public.message_attachments;
DROP POLICY IF EXISTS "Authenticated users can insert message attachments" ON public.message_attachments;
DROP POLICY IF EXISTS "message_attachments_select_scoped" ON public.message_attachments;
DROP POLICY IF EXISTS "message_attachments_insert_scoped" ON public.message_attachments;

CREATE POLICY "message_attachments_select_scoped"
  ON public.message_attachments
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.messages m
      JOIN public.chat_groups cg ON cg.id = m.group_id
      WHERE m.id = message_attachments.message_id
        AND (
          public.is_admin()
          OR (COALESCE(cg.is_direct, FALSE) = FALSE AND cg.group_type <> 'admin')
          OR EXISTS (
            SELECT 1
            FROM public.chat_group_members cgm
            WHERE cgm.group_id = cg.id
              AND cgm.member_id = public.current_profile_id()
          )
        )
    )
  );

CREATE POLICY "message_attachments_insert_scoped"
  ON public.message_attachments
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.messages m
      WHERE m.id = message_attachments.message_id
        AND m.sender_id = public.current_profile_id()
    )
  );

-- 6. Prevent Forged Notifications & Audit Logs from Regular Clients
DROP POLICY IF EXISTS "Authenticated create notifications" ON public.notifications;
DROP POLICY IF EXISTS "notifications_insert" ON public.notifications;
DROP POLICY IF EXISTS "Authenticated can insert notifications" ON public.notifications;
DROP POLICY IF EXISTS "notifications_insert_admin_only" ON public.notifications;
CREATE POLICY "notifications_insert_admin_only"
  ON public.notifications
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Authenticated insert audit logs" ON public.audit_logs;
DROP POLICY IF EXISTS "audit_logs_insert" ON public.audit_logs;
DROP POLICY IF EXISTS "Authenticated can insert audit logs" ON public.audit_logs;
DROP POLICY IF EXISTS "audit_logs_insert_admin_only" ON public.audit_logs;
CREATE POLICY "audit_logs_insert_admin_only"
  ON public.audit_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

-- 7. Tighten Storage Bucket Limits (Server-Side Enforcement)
UPDATE storage.buckets
SET file_size_limit = 5242880, -- 5 MB max for audio/chat attachments
    allowed_mime_types = ARRAY[
      'image/jpeg', 'image/png', 'image/webp', 'image/gif',
      'application/pdf',
      'audio/webm', 'audio/mp4', 'audio/ogg', 'audio/mpeg', 'audio/wav', 'audio/aac'
    ]
WHERE id = 'chat-attachments';

UPDATE storage.buckets
SET file_size_limit = 524288, -- 512 KB max for avatars
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
WHERE id = 'avatars';

UPDATE storage.buckets
SET file_size_limit = 1048576, -- 1 MB max for payment receipts
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
WHERE id = 'receipts';

-- 8. Performance Indexes for 300+ Users
CREATE INDEX IF NOT EXISTS idx_contributions_status_payment_date
  ON public.contributions (status, payment_date DESC);

CREATE INDEX IF NOT EXISTS idx_contribution_months_contribution_id
  ON public.contribution_months (contribution_id);

CREATE INDEX IF NOT EXISTS idx_chat_group_members_member_id
  ON public.chat_group_members (member_id);

CREATE INDEX IF NOT EXISTS idx_messages_sender_id
  ON public.messages (sender_id);
