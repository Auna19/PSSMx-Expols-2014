-- PSSMx Expols (Police Secondary School Minna, 2014 Set)
-- Migration 002: Helper Functions, Atomic RPCs & Row Level Security

-- ==========================================
-- 1. ROLE & IDENTITY HELPERS
-- ==========================================
CREATE OR REPLACE FUNCTION public.current_profile_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.profiles WHERE user_id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT ur.role
     FROM public.user_roles ur
     JOIN public.profiles p ON p.id = ur.profile_id
     WHERE p.user_id = auth.uid()
     LIMIT 1),
    'member'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.current_user_role() IN ('super_admin', 'admin');
$$;

CREATE OR REPLACE FUNCTION public.is_finance_or_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.current_user_role() IN ('super_admin', 'admin', 'finance_officer');
$$;

-- ==========================================
-- 2. PUBLIC & FINANCIAL SUMMARY RPCS
-- ==========================================
CREATE OR REPLACE FUNCTION public.get_public_stats()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_members INTEGER;
  v_approved_income NUMERIC(14,2);
  v_activities INTEGER;
  v_years INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_members FROM public.profiles WHERE account_status = 'active';
  SELECT COALESCE(SUM(amount), 0) INTO v_approved_income
    FROM public.financial_transactions
    WHERE transaction_type = 'income';
  SELECT (SELECT COUNT(*) FROM public.events) + (SELECT COUNT(*) FROM public.announcements) INTO v_activities;
  v_years := GREATEST(1, EXTRACT(YEAR FROM NOW())::INTEGER - 2014);

  RETURN jsonb_build_object(
    'registered_members', v_members,
    'total_approved_contributions', v_approved_income,
    'community_activities', v_activities,
    'years_of_friendship', v_years
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_financial_summary()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_opening_amount NUMERIC(14,2) := 0;
  v_opening_date DATE := NULL;
  v_income_after NUMERIC(14,2) := 0;
  v_expenses_after NUMERIC(14,2) := 0;
  v_total_income_all NUMERIC(14,2) := 0;
  v_total_expenses_all NUMERIC(14,2) := 0;
  v_monthly_contrib_income NUMERIC(14,2) := 0;
  v_current_balance NUMERIC(14,2) := 0;
  v_outstanding_count INTEGER := 0;
BEGIN
  SELECT amount, effective_date
    INTO v_opening_amount, v_opening_date
    FROM public.opening_balances
    WHERE is_active = TRUE
    ORDER BY effective_date DESC, created_at DESC
    LIMIT 1;

  v_opening_amount := COALESCE(v_opening_amount, 0);

  SELECT COALESCE(SUM(amount), 0) INTO v_total_income_all
    FROM public.financial_transactions
    WHERE transaction_type = 'income'
      AND included_in_opening_balance = FALSE;

  SELECT COALESCE(SUM(amount), 0) INTO v_total_expenses_all
    FROM public.financial_transactions
    WHERE transaction_type = 'expense'
      AND included_in_opening_balance = FALSE;

  IF v_opening_date IS NOT NULL THEN
    SELECT COALESCE(SUM(amount), 0) INTO v_income_after
      FROM public.financial_transactions
      WHERE transaction_type = 'income'
        AND included_in_opening_balance = FALSE
        AND (transaction_date IS NULL OR transaction_date > v_opening_date);

    SELECT COALESCE(SUM(amount), 0) INTO v_expenses_after
      FROM public.financial_transactions
      WHERE transaction_type = 'expense'
        AND included_in_opening_balance = FALSE
        AND (transaction_date IS NULL OR transaction_date > v_opening_date);
  ELSE
    v_income_after := v_total_income_all;
    v_expenses_after := v_total_expenses_all;
  END IF;

  v_current_balance := v_opening_amount + v_income_after - v_expenses_after;

  SELECT COALESCE(SUM(amount), 0) INTO v_monthly_contrib_income
    FROM public.contribution_months
    WHERE status = 'cleared';

  SELECT COUNT(*) INTO v_outstanding_count
    FROM public.contribution_months
    WHERE status IN ('unpaid', 'rejected');

  RETURN jsonb_build_object(
    'opening_balance', v_opening_amount,
    'opening_date', v_opening_date,
    'total_approved_income', v_total_income_all,
    'total_expenses', v_total_expenses_all,
    'income_after_opening', v_income_after,
    'expenses_after_opening', v_expenses_after,
    'current_balance', v_current_balance,
    'monthly_contribution_income', v_monthly_contrib_income,
    'outstanding_months_count', v_outstanding_count,
    'outstanding_contributions_amount', v_outstanding_count * 1000
  );
END;
$$;

-- ==========================================
-- 3. PAYMENT APPROVAL & REJECTION RPCS
-- ==========================================
CREATE OR REPLACE FUNCTION public.approve_payment_submission(
  p_submission_id UUID,
  p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id UUID;
  v_sub RECORD;
  v_contrib_id UUID;
  v_month JSONB;
  v_year INTEGER;
  v_m INTEGER;
BEGIN
  IF NOT public.is_finance_or_admin() THEN
    RAISE EXCEPTION 'Unauthorized: only finance officers or admins can approve payments';
  END IF;

  v_admin_id := public.current_profile_id();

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

  IF v_sub.status = 'approved' THEN
    RAISE EXCEPTION 'Payment submission is already approved';
  END IF;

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

CREATE OR REPLACE FUNCTION public.reject_payment_submission(
  p_submission_id UUID,
  p_reason TEXT,
  p_requires_resubmission BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id UUID;
  v_sub RECORD;
  v_new_status TEXT;
  v_month JSONB;
BEGIN
  IF NOT public.is_finance_or_admin() THEN
    RAISE EXCEPTION 'Unauthorized: only finance officers or admins can reject payments';
  END IF;

  v_admin_id := public.current_profile_id();
  v_new_status := CASE WHEN p_requires_resubmission THEN 'requires_resubmission' ELSE 'rejected' END;

  SELECT * INTO v_sub FROM public.payment_submissions WHERE id = p_submission_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment submission not found';
  END IF;

  IF v_sub.status = 'approved' THEN
    RAISE EXCEPTION 'Cannot reject an already approved payment';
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

-- ==========================================
-- 4. ACCOUNT CLAIMING & BATCH ROLLBACK
-- ==========================================
CREATE OR REPLACE FUNCTION public.claim_imported_profile(
  p_email TEXT,
  p_phone TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID;
  v_profile RECORD;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF EXISTS (SELECT 1 FROM public.profiles WHERE user_id = v_uid) THEN
    RETURN jsonb_build_object('claimed', false, 'reason', 'User already has a linked profile');
  END IF;

  SELECT * INTO v_profile
    FROM public.profiles
    WHERE user_id IS NULL
      AND (
        (p_email IS NOT NULL AND LOWER(email) = LOWER(p_email))
        OR (p_phone IS NOT NULL AND p_phone <> '' AND (phone_number = p_phone OR whatsapp_number = p_phone))
      )
    LIMIT 1
    FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('claimed', false, 'reason', 'No matching unclaimed imported profile found');
  END IF;

  UPDATE public.profiles
    SET user_id = v_uid,
        is_claimed = TRUE,
        account_status = 'active',
        updated_at = NOW()
    WHERE id = v_profile.id;

  INSERT INTO public.user_roles (profile_id, role)
    VALUES (v_profile.id, 'member')
    ON CONFLICT (profile_id) DO NOTHING;

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, details)
    VALUES (v_profile.id, 'claim_imported_profile', 'profile', v_profile.id, jsonb_build_object('email', p_email));

  RETURN jsonb_build_object('claimed', true, 'profile_id', v_profile.id);
END;
$$;

CREATE OR REPLACE FUNCTION public.rollback_migration_batch(p_batch_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id UUID;
  v_batch RECORD;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: only admins can rollback migration batches';
  END IF;

  v_admin_id := public.current_profile_id();

  SELECT * INTO v_batch FROM public.migration_batches WHERE id = p_batch_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Migration batch not found';
  END IF;

  IF v_batch.status = 'rolled_back' THEN
    RAISE EXCEPTION 'Batch is already rolled back';
  END IF;

  DELETE FROM public.financial_transactions WHERE migration_batch_id = p_batch_id;
  DELETE FROM public.contribution_months WHERE migration_batch_id = p_batch_id;
  DELETE FROM public.contributions WHERE migration_batch_id = p_batch_id;
  DELETE FROM public.expenses WHERE migration_batch_id = p_batch_id;

  -- Only remove unclaimed imported profiles created by this batch
  DELETE FROM public.profiles
    WHERE migration_batch_id = p_batch_id
      AND is_imported = TRUE
      AND is_claimed = FALSE
      AND user_id IS NULL;

  UPDATE public.migration_records
    SET status = 'rolled_back'
    WHERE batch_id = p_batch_id AND status = 'imported';

  UPDATE public.migration_batches
    SET status = 'rolled_back',
        rolled_back_by = v_admin_id,
        rolled_back_at = NOW()
    WHERE id = p_batch_id;

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, details)
    VALUES (v_admin_id, 'rollback_migration_batch', 'migration_batch', p_batch_id, jsonb_build_object('batch_code', v_batch.batch_code));

  RETURN jsonb_build_object('success', true, 'batch_id', p_batch_id);
END;
$$;

-- ==========================================
-- 5. ENABLE ROW LEVEL SECURITY
-- ==========================================
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.migration_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.migration_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.import_error_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contributions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contribution_months ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.opening_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gallery_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gallery ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- ==========================================
-- 6. RLS POLICIES
-- ==========================================

-- Site settings: public read, admin write
CREATE POLICY "Public can view site settings" ON public.site_settings FOR SELECT USING (TRUE);
CREATE POLICY "Admins manage site settings" ON public.site_settings FOR ALL USING (public.is_admin());

-- Gallery: public read, admin write
CREATE POLICY "Public can view gallery categories" ON public.gallery_categories FOR SELECT USING (TRUE);
CREATE POLICY "Admins manage gallery categories" ON public.gallery_categories FOR ALL USING (public.is_admin());
CREATE POLICY "Public can view gallery" ON public.gallery FOR SELECT USING (TRUE);
CREATE POLICY "Admins manage gallery" ON public.gallery FOR ALL USING (public.is_admin());

-- Profiles: authenticated active members can view directory; users can update own profile; admins manage all
CREATE POLICY "Authenticated members view profiles" ON public.profiles
  FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Users insert own profile" ON public.profiles
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() OR public.is_admin());
CREATE POLICY "Users update own profile" ON public.profiles
  FOR UPDATE TO authenticated USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY "Admins delete profiles" ON public.profiles
  FOR DELETE TO authenticated USING (public.is_admin());

-- User roles: authenticated can read, only super_admin/admin can write
CREATE POLICY "Authenticated read user roles" ON public.user_roles
  FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Admins manage user roles" ON public.user_roles
  FOR ALL TO authenticated USING (public.is_admin());

-- Payment submissions: members see own, finance/admin see all; members insert own; updates via RPC/admin
CREATE POLICY "Members view own submissions or finance/admin view all" ON public.payment_submissions
  FOR SELECT TO authenticated USING (member_id = public.current_profile_id() OR public.is_finance_or_admin());
CREATE POLICY "Members create own submissions" ON public.payment_submissions
  FOR INSERT TO authenticated WITH CHECK (member_id = public.current_profile_id());
CREATE POLICY "Finance/Admin update submissions" ON public.payment_submissions
  FOR UPDATE TO authenticated USING (public.is_finance_or_admin());

CREATE POLICY "Finance/Admin view approvals" ON public.payment_approvals
  FOR SELECT TO authenticated USING (public.is_finance_or_admin());

-- Contributions & Contribution Months: members view own, finance/admin view & manage all
CREATE POLICY "Members view own contributions or admin" ON public.contributions
  FOR SELECT TO authenticated USING (member_id = public.current_profile_id() OR public.is_finance_or_admin());
CREATE POLICY "Finance/Admin manage contributions" ON public.contributions
  FOR ALL TO authenticated USING (public.is_finance_or_admin());

CREATE POLICY "Members view own contribution months or admin" ON public.contribution_months
  FOR SELECT TO authenticated USING (member_id = public.current_profile_id() OR public.is_finance_or_admin());
CREATE POLICY "Finance/Admin manage contribution months" ON public.contribution_months
  FOR ALL TO authenticated USING (public.is_finance_or_admin());

-- Financial Transparency: all authenticated members can read summary/ledger/expenses/opening balances
CREATE POLICY "Authenticated view opening balances" ON public.opening_balances
  FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Finance/Admin manage opening balances" ON public.opening_balances
  FOR ALL TO authenticated USING (public.is_finance_or_admin());

CREATE POLICY "Authenticated view expenses" ON public.expenses
  FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Finance/Admin manage expenses" ON public.expenses
  FOR ALL TO authenticated USING (public.is_finance_or_admin());

CREATE POLICY "Authenticated view financial transactions" ON public.financial_transactions
  FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Finance/Admin manage financial transactions" ON public.financial_transactions
  FOR ALL TO authenticated USING (public.is_finance_or_admin());

-- Migration & Audit: strictly Admin / Super Admin
CREATE POLICY "Admins manage migration batches" ON public.migration_batches
  FOR ALL TO authenticated USING (public.is_admin());
CREATE POLICY "Admins manage migration records" ON public.migration_records
  FOR ALL TO authenticated USING (public.is_admin());
CREATE POLICY "Admins manage import error logs" ON public.import_error_logs
  FOR ALL TO authenticated USING (public.is_admin());
CREATE POLICY "Admins view audit logs" ON public.audit_logs
  FOR SELECT TO authenticated USING (public.is_finance_or_admin());
CREATE POLICY "Authenticated insert audit logs" ON public.audit_logs
  FOR INSERT TO authenticated WITH CHECK (TRUE);

-- Chat Groups, Members & Messages
CREATE POLICY "Members view authorized chat groups" ON public.chat_groups
  FOR SELECT TO authenticated USING (
    group_type <> 'admin' OR public.is_admin()
  );
CREATE POLICY "Admins manage chat groups" ON public.chat_groups
  FOR ALL TO authenticated USING (public.is_admin());

CREATE POLICY "Members view chat group memberships" ON public.chat_group_members
  FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Members join or admins manage memberships" ON public.chat_group_members
  FOR ALL TO authenticated USING (member_id = public.current_profile_id() OR public.is_admin());

CREATE POLICY "Members view messages in accessible groups" ON public.messages
  FOR SELECT TO authenticated USING (
    EXISTS (
      SELECT 1 FROM public.chat_groups g
      WHERE g.id = group_id AND (g.group_type <> 'admin' OR public.is_admin())
    )
  );
CREATE POLICY "Members send messages" ON public.messages
  FOR INSERT TO authenticated WITH CHECK (sender_id = public.current_profile_id());
CREATE POLICY "Senders or admins update messages" ON public.messages
  FOR UPDATE TO authenticated USING (sender_id = public.current_profile_id() OR public.is_admin());

CREATE POLICY "Members view attachments" ON public.message_attachments
  FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Members insert attachments" ON public.message_attachments
  FOR INSERT TO authenticated WITH CHECK (TRUE);

-- Documents, Announcements, Events
CREATE POLICY "Authenticated view documents" ON public.documents
  FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Authenticated upload documents" ON public.documents
  FOR INSERT TO authenticated WITH CHECK (uploaded_by = public.current_profile_id());
CREATE POLICY "Admins or uploaders manage documents" ON public.documents
  FOR DELETE TO authenticated USING (uploaded_by = public.current_profile_id() OR public.is_admin());

CREATE POLICY "Authenticated view announcements" ON public.announcements
  FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Admins manage announcements" ON public.announcements
  FOR ALL TO authenticated USING (public.is_admin());

CREATE POLICY "Authenticated view events" ON public.events
  FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Admins manage events" ON public.events
  FOR ALL TO authenticated USING (public.is_admin());

CREATE POLICY "Authenticated view event attendance" ON public.event_attendance
  FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Members manage own RSVP" ON public.event_attendance
  FOR ALL TO authenticated USING (member_id = public.current_profile_id());

-- Notifications
CREATE POLICY "Members view own notifications" ON public.notifications
  FOR SELECT TO authenticated USING (recipient_id = public.current_profile_id());
CREATE POLICY "Members update own notifications" ON public.notifications
  FOR UPDATE TO authenticated USING (recipient_id = public.current_profile_id());
CREATE POLICY "Authenticated create notifications" ON public.notifications
  FOR INSERT TO authenticated WITH CHECK (TRUE);
