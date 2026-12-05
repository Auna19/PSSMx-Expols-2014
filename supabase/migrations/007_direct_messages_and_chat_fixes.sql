-- ==========================================
-- 007: DIRECT MESSAGES, CHANNEL MANAGEMENT & CHAT ATTACHMENT REALTIME
-- ==========================================

-- 1. Extend chat_groups to support 1-to-1 Direct Messages
ALTER TABLE public.chat_groups
  ADD COLUMN IF NOT EXISTS is_direct BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS dm_pair_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_chat_groups_dm_pair_key
  ON public.chat_groups(dm_pair_key)
  WHERE dm_pair_key IS NOT NULL;

ALTER TABLE public.chat_groups DROP CONSTRAINT IF EXISTS chat_groups_group_type_check;
ALTER TABLE public.chat_groups
  ADD CONSTRAINT chat_groups_group_type_check
  CHECK (group_type IN ('general', 'admin', 'committee', 'custom', 'direct'));

-- 2. Restrict Direct Message visibility & messaging strictly to participants
DROP POLICY IF EXISTS "Members view authorized chat groups" ON public.chat_groups;
CREATE POLICY "Members view authorized chat groups" ON public.chat_groups
  FOR SELECT TO authenticated USING (
    (
      is_direct = TRUE AND EXISTS (
        SELECT 1 FROM public.chat_group_members cgm
        WHERE cgm.group_id = id AND cgm.member_id = public.current_profile_id()
      )
    )
    OR (
      is_direct = FALSE AND (group_type <> 'admin' OR public.is_admin())
    )
  );

DROP POLICY IF EXISTS "Members view messages in accessible groups" ON public.messages;
CREATE POLICY "Members view messages in accessible groups" ON public.messages
  FOR SELECT TO authenticated USING (
    EXISTS (
      SELECT 1 FROM public.chat_groups g
      WHERE g.id = group_id
        AND (
          (
            g.is_direct = TRUE AND EXISTS (
              SELECT 1 FROM public.chat_group_members cgm
              WHERE cgm.group_id = g.id AND cgm.member_id = public.current_profile_id()
            )
          )
          OR (
            g.is_direct = FALSE AND (g.group_type <> 'admin' OR public.is_admin())
          )
        )
    )
  );

-- 3. Enable Realtime on message_attachments so image uploads appear immediately
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'message_attachments'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.message_attachments;
  END IF;
END $$;
