-- ============================================================================
-- PSSMx Expols — Migration 009: Fix RLS Recursion Between chat_groups
-- and chat_group_members Using SECURITY DEFINER Helpers
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_public_chat_group(p_group_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.chat_groups
    WHERE id = p_group_id
      AND COALESCE(is_direct, FALSE) = FALSE
      AND group_type <> 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_chat_group_member(p_group_id UUID, p_profile_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.chat_group_members
    WHERE group_id = p_group_id
      AND member_id = p_profile_id
  );
$$;

-- Rebuild chat_groups SELECT policy without direct subquery to chat_group_members
DROP POLICY IF EXISTS "Members view authorized chat groups" ON public.chat_groups;
CREATE POLICY "Members view authorized chat groups"
  ON public.chat_groups
  FOR SELECT
  TO authenticated
  USING (
    (COALESCE(is_direct, FALSE) = TRUE AND public.is_chat_group_member(id, public.current_profile_id()))
    OR (COALESCE(is_direct, FALSE) = FALSE AND (group_type <> 'admin' OR public.is_finance_or_admin()))
  );

-- Rebuild chat_group_members policies using SECURITY DEFINER helper (no recursion!)
DROP POLICY IF EXISTS "chat_group_members_select_scoped" ON public.chat_group_members;
CREATE POLICY "chat_group_members_select_scoped"
  ON public.chat_group_members
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR member_id = public.current_profile_id()
    OR public.is_public_chat_group(group_id)
  );

DROP POLICY IF EXISTS "chat_group_members_insert_scoped" ON public.chat_group_members;
CREATE POLICY "chat_group_members_insert_scoped"
  ON public.chat_group_members
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_admin()
    OR (member_id = public.current_profile_id() AND public.is_public_chat_group(group_id))
  );
