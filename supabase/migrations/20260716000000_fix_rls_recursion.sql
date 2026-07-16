-- ============================================================
-- Migration: fix RLS infinite recursion (42P17)
-- Session:   .planning/debug/phase1-rls-recursion.md
-- Date:      2026-07-16
-- ============================================================
--
-- WHAT
--   Six RLS policies shipped in 20260714000000_phase1_foundation.sql fail with
--   Postgres error 42P17 ("infinite recursion detected in policy for relation
--   \"group_members\"") when exercised by an authenticated (non-service-role)
--   client. This migration replaces them with policies that call three new
--   SECURITY DEFINER helper functions, which bypass RLS internally and thereby
--   break the recursion loop.
--
-- WHY
--   Two policies on public.group_members ("Members can view roster of their
--   groups" SELECT, "Members can add placeholders to their groups" INSERT) each
--   contain an EXISTS (SELECT ... FROM public.group_members ...) subquery. The
--   subquery re-enters the same RLS policy, which Postgres detects as recursion
--   and rejects. Four other policies on public.groups, public.users,
--   public.group_invites, and public.member_claim_links inherit the failure
--   because their USING clauses also SELECT from public.group_members.
--
-- HOW
--   1. Add three SECURITY DEFINER STABLE helpers with SET search_path = '':
--        - public.is_group_member(gid uuid)          -> boolean
--        - public.shares_group_with(target_user_id)  -> boolean
--        - public.is_member_id_in_my_groups(mid uuid) -> boolean
--      SECURITY DEFINER runs each helper as the function owner (postgres),
--      which bypasses RLS on its internal SELECTs, breaking the recursion.
--      STABLE lets the planner cache results within a single statement.
--      SET search_path = '' hardens the definer function against
--      search-path-based privilege-escalation attacks.
--   2. REVOKE ALL ... FROM public and GRANT EXECUTE ... TO authenticated so
--      only signed-in users can call the helpers (matching the RLS surface).
--   3. DROP + CREATE each of the six affected policies, preserving the exact
--      original policy name for greppability with the Phase 1 migration.
--
-- SCOPE
--   DDL only. No data mutation. Wrapped in BEGIN/COMMIT so a partial failure
--   leaves the database in the pre-migration state.
--
-- VERIFICATION
--   After `supabase db push`, a signed-in user with zero memberships hitting
--   GET /rest/v1/groups?select=id,name,settlement_currency,updated_at,group_members(count)
--   should receive HTTP 200 with body [] (was HTTP 500 with 42P17).
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 1. Helper functions
-- ------------------------------------------------------------

-- Is the current user a member of the given group?
-- SECURITY DEFINER bypasses RLS on the internal SELECT, breaking the recursion
-- loop that policies on public.group_members would otherwise trip.
CREATE OR REPLACE FUNCTION public.is_group_member(gid uuid)
  RETURNS boolean
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.group_members
    WHERE group_id = gid
      AND user_id = (SELECT auth.uid())
  );
$$;

REVOKE ALL ON FUNCTION public.is_group_member(uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.is_group_member(uuid) TO authenticated;

-- Does the current user share at least one group with the target user?
CREATE OR REPLACE FUNCTION public.shares_group_with(target_user_id uuid)
  RETURNS boolean
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.group_members gm_target
    JOIN public.group_members gm_self
      ON gm_self.group_id = gm_target.group_id
    WHERE gm_target.user_id = target_user_id
      AND gm_self.user_id = (SELECT auth.uid())
  );
$$;

REVOKE ALL ON FUNCTION public.shares_group_with(uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.shares_group_with(uuid) TO authenticated;

-- Does the given group_members.id row belong to a group the current user is a
-- member of? Used by the member_claim_links policy, which keys on
-- group_members.id (not group_id). Wraps is_group_member() so the outer SELECT
-- on public.group_members also runs with RLS disabled (SECURITY DEFINER),
-- avoiding a second-order recursion path.
CREATE OR REPLACE FUNCTION public.is_member_id_in_my_groups(mid uuid)
  RETURNS boolean
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.group_members gm
    WHERE gm.id = mid
      AND public.is_group_member(gm.group_id)
  );
$$;

REVOKE ALL ON FUNCTION public.is_member_id_in_my_groups(uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.is_member_id_in_my_groups(uuid) TO authenticated;

-- ------------------------------------------------------------
-- 2. Replace affected policies
-- ------------------------------------------------------------

-- public.users: "Users can view profiles of group co-members"
DROP POLICY IF EXISTS "Users can view profiles of group co-members" ON public.users;
CREATE POLICY "Users can view profiles of group co-members"
  ON public.users FOR SELECT
  USING (public.shares_group_with(id));

-- public.groups: "Members can view their groups"
DROP POLICY IF EXISTS "Members can view their groups" ON public.groups;
CREATE POLICY "Members can view their groups"
  ON public.groups FOR SELECT
  USING (public.is_group_member(id));

-- public.group_members: "Members can view roster of their groups"
DROP POLICY IF EXISTS "Members can view roster of their groups" ON public.group_members;
CREATE POLICY "Members can view roster of their groups"
  ON public.group_members FOR SELECT
  USING (public.is_group_member(group_id));

-- public.group_members: "Members can add placeholders to their groups"
DROP POLICY IF EXISTS "Members can add placeholders to their groups" ON public.group_members;
CREATE POLICY "Members can add placeholders to their groups"
  ON public.group_members FOR INSERT
  WITH CHECK (
    public.is_group_member(group_id)
    AND status = 'placeholder'
    AND user_id IS NULL
  );

-- public.group_invites: "Members can view invites for their groups"
DROP POLICY IF EXISTS "Members can view invites for their groups" ON public.group_invites;
CREATE POLICY "Members can view invites for their groups"
  ON public.group_invites FOR SELECT
  USING (public.is_group_member(group_id));

-- public.member_claim_links: "Members can view claim links for their groups"
DROP POLICY IF EXISTS "Members can view claim links for their groups" ON public.member_claim_links;
CREATE POLICY "Members can view claim links for their groups"
  ON public.member_claim_links FOR SELECT
  USING (public.is_member_id_in_my_groups(group_member_id));

COMMIT;
