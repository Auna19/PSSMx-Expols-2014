-- PSSMx Expols (Police Secondary School Minna, 2014 Set)
-- Migration 003: Storage Buckets, Storage Policies & Realtime

-- Create storage buckets
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('avatars', 'avatars', true),
  ('gallery', 'gallery', true),
  ('receipts', 'receipts', false),
  ('documents', 'documents', false),
  ('chat-attachments', 'chat-attachments', false)
ON CONFLICT (id) DO NOTHING;

-- Avatars: public read, authenticated upload/update
CREATE POLICY "Public read avatars" ON storage.objects
  FOR SELECT USING (bucket_id = 'avatars');
CREATE POLICY "Authenticated upload avatars" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id = 'avatars');
CREATE POLICY "Authenticated update avatars" ON storage.objects
  FOR UPDATE TO authenticated USING (bucket_id = 'avatars');

-- Gallery: public read, admin upload/delete
CREATE POLICY "Public read gallery" ON storage.objects
  FOR SELECT USING (bucket_id = 'gallery');
CREATE POLICY "Admins manage gallery storage" ON storage.objects
  FOR ALL TO authenticated USING (bucket_id = 'gallery' AND public.is_admin());

-- Receipts: private! Only owner (folder = profile_id) or finance/admin can read
CREATE POLICY "Members upload own receipts" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (
    bucket_id = 'receipts' AND (storage.foldername(name))[1] = public.current_profile_id()::text
  );
CREATE POLICY "Owners or finance/admin read receipts" ON storage.objects
  FOR SELECT TO authenticated USING (
    bucket_id = 'receipts' AND (
      (storage.foldername(name))[1] = public.current_profile_id()::text
      OR public.is_finance_or_admin()
    )
  );

-- Documents: authenticated read & upload
CREATE POLICY "Authenticated read documents storage" ON storage.objects
  FOR SELECT TO authenticated USING (bucket_id = 'documents');
CREATE POLICY "Authenticated upload documents storage" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id = 'documents');

-- Chat attachments: authenticated read & upload
CREATE POLICY "Authenticated read chat attachments" ON storage.objects
  FOR SELECT TO authenticated USING (bucket_id = 'chat-attachments');
CREATE POLICY "Authenticated upload chat attachments" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id = 'chat-attachments');

-- Enable Realtime on messages, notifications, and chat_groups
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_groups;
