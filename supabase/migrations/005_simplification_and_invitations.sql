-- PSSMx Expols (Police Secondary School Minna, 2014 Set)
-- Migration 005: Simplification, Opening Balance, Financial Adjustments,
-- Member Invitations, and Account Lifecycle Management

-- ==========================================
-- 1. CLEANUP OBSOLETE MIGRATION ARTIFACTS
--    (Preserve all genuine operational data!)
-- ==========================================
DROP FUNCTION IF EXISTS public.rollback_migration_batch(UUID);
DROP FUNCTION IF EXISTS public.claim_imported_profile(TEXT, TEXT);

ALTER TABLE IF EXISTS public.contributions DROP COLUMN IF EXISTS migration_batch_id;
ALTER TABLE IF EXISTS public.contribution_months DROP COLUMN IF EXISTS migration_batch_id;
ALTER TABLE IF EXISTS public.expenses DROP COLUMN IF EXISTS migration_batch_id;
ALTER TABLE IF EXISTS public.financial_transactions DROP COLUMN IF EXISTS migration_batch_id;
ALTER TABLE IF EXISTS public.profiles DROP COLUMN IF EXISTS migration_batch_id;

DROP TABLE IF EXISTS public.import_error_logs CASCADE;
DROP TABLE IF EXISTS public.migration_records CASCADE;
DROP TABLE IF EXISTS public.migration_batches CASCADE;

-- ==========================================
-- 2. GRANULAR PERMISSIONS & ACCOUNT LIFECYCLE
-- ==========================================
ALTER TABLE public.user_roles
  ADD COLUMN IF NOT EXISTS permissions JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS suspension_reason TEXT,
  ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS suspended_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS restored_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS restored_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS created_by_admin UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.account_status_history (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  action TEXT NOT NULL CHECK (action IN ('suspended', 'restored', 'deleted', 'created_by_admin')),
  reason TEXT,
  performed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_account_status_history_profile ON public.account_status_history(profile_id, created_at DESC);

ALTER TABLE public.account_status_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins view account status history" ON public.account_status_history;
CREATE POLICY "Admins view account status history" ON public.account_status_history
  FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "Admins insert account status history" ON public.account_status_history;
CREATE POLICY "Admins insert account status history" ON public.account_status_history
  FOR INSERT TO authenticated WITH CHECK (public.is_admin());

-- ==========================================
-- 3. OPENING BALANCES & FINANCIAL ADJUSTMENTS
-- ==========================================
ALTER TABLE public.opening_balances
  ADD COLUMN IF NOT EXISTS previous_amount NUMERIC(14, 2),
  ADD COLUMN IF NOT EXISTS correction_reason TEXT,
  ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS public.financial_adjustments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  entry_type TEXT NOT NULL CHECK (entry_type IN ('income', 'expense')),
  title TEXT NOT NULL,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  category TEXT NOT NULL,
  entry_date DATE NOT NULL,
  description TEXT,
  source_or_vendor TEXT,
  reference TEXT,
  receipt_url TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_financial_adjustments_date ON public.financial_adjustments(entry_date DESC);

ALTER TABLE public.financial_adjustments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated view financial adjustments" ON public.financial_adjustments;
CREATE POLICY "Authenticated view financial adjustments" ON public.financial_adjustments
  FOR SELECT TO authenticated USING (TRUE);

DROP POLICY IF EXISTS "Finance/Admin insert financial adjustments" ON public.financial_adjustments;
CREATE POLICY "Finance/Admin insert financial adjustments" ON public.financial_adjustments
  FOR INSERT TO authenticated WITH CHECK (public.is_finance_or_admin());

-- Consistent ledger calculation:
-- Current Available Balance = Opening Balance + Approved Contribution Income + Other Recorded Income - Total Recorded Expenses
CREATE OR REPLACE FUNCTION public.get_financial_summary()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_opening_id UUID := NULL;
  v_opening_amount NUMERIC(14,2) := 0;
  v_opening_date DATE := NULL;
  v_opening_desc TEXT := NULL;
  v_opening_created_at TIMESTAMPTZ := NULL;
  v_approved_contributions NUMERIC(14,2) := 0;
  v_other_income NUMERIC(14,2) := 0;
  v_total_expenses NUMERIC(14,2) := 0;
  v_current_balance NUMERIC(14,2) := 0;
  v_outstanding_count INTEGER := 0;
BEGIN
  SELECT id, amount, effective_date, description, created_at
    INTO v_opening_id, v_opening_amount, v_opening_date, v_opening_desc, v_opening_created_at
    FROM public.opening_balances
    WHERE is_active = TRUE
    ORDER BY created_at DESC
    LIMIT 1;

  v_opening_amount := COALESCE(v_opening_amount, 0);

  SELECT COALESCE(SUM(amount), 0) INTO v_approved_contributions
    FROM public.financial_transactions
    WHERE transaction_type = 'income'
      AND source IN ('platform_contribution', 'imported_contribution');

  SELECT COALESCE(SUM(amount), 0) INTO v_other_income
    FROM public.financial_transactions
    WHERE transaction_type = 'income'
      AND source NOT IN ('platform_contribution', 'imported_contribution');

  SELECT COALESCE(SUM(amount), 0) INTO v_total_expenses
    FROM public.financial_transactions
    WHERE transaction_type = 'expense';

  v_current_balance := v_opening_amount + v_approved_contributions + v_other_income - v_total_expenses;

  SELECT COUNT(*) INTO v_outstanding_count
    FROM public.contribution_months
    WHERE status IN ('unpaid', 'rejected');

  RETURN jsonb_build_object(
    'opening_balance_id', v_opening_id,
    'opening_balance', v_opening_amount,
    'opening_date', v_opening_date,
    'opening_description', v_opening_desc,
    'opening_created_at', v_opening_created_at,
    'total_approved_contributions', v_approved_contributions,
    'total_approved_income', v_approved_contributions + v_other_income,
    'other_income', v_other_income,
    'total_expenses', v_total_expenses,
    'current_balance', v_current_balance,
    'monthly_contribution_income', v_approved_contributions,
    'outstanding_months_count', v_outstanding_count,
    'outstanding_contributions_amount', v_outstanding_count * 1000
  );
END;
$$;

-- ==========================================
-- 4. MEMBER INVITATIONS
-- ==========================================
CREATE TABLE IF NOT EXISTS public.member_invitations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email TEXT NOT NULL,
  first_name TEXT,
  last_name TEXT,
  personal_message TEXT,
  token TEXT UNIQUE NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'expired', 'revoked')),
  invited_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  accepted_at TIMESTAMPTZ,
  revoked_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_member_invitations_email ON public.member_invitations(LOWER(email));
CREATE INDEX IF NOT EXISTS idx_member_invitations_status ON public.member_invitations(status);

ALTER TABLE public.member_invitations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage member invitations" ON public.member_invitations;
CREATE POLICY "Admins manage member invitations" ON public.member_invitations
  FOR ALL TO authenticated USING (public.is_admin());


-- Update get_public_stats() so the landing page displays Current Available Balance
-- (Opening Balance + Approved Contributions + Other Recorded Income - Total Recorded Expenses)
CREATE OR REPLACE FUNCTION public.get_public_stats()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_members INTEGER;
  v_fin JSONB;
  v_activities INTEGER;
  v_years INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_members
    FROM public.profiles
    WHERE account_status = 'active' AND COALESCE(is_deleted, FALSE) = FALSE;

  v_fin := public.get_financial_summary();

  SELECT (SELECT COUNT(*) FROM public.events) + (SELECT COUNT(*) FROM public.announcements) INTO v_activities;
  v_years := GREATEST(1, EXTRACT(YEAR FROM NOW())::INTEGER - 2014);

  RETURN jsonb_build_object(
    'registered_members', v_members,
    'total_approved_contributions', COALESCE((v_fin->>'monthly_contribution_income')::NUMERIC, 0),
    'current_available_balance', COALESCE((v_fin->>'current_balance')::NUMERIC, 0),
    'community_activities', v_activities,
    'years_of_friendship', v_years
  );
END;
$$;
