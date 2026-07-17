-- ============================================================
-- Migration: qualify pgcrypto calls (fix 42883 gen_random_bytes not found)
-- Debug session: .planning/debug/pgcrypto-search-path.md
-- ============================================================
--
-- WHAT: Rewrite four SECURITY DEFINER functions from Phase 1 so their
--       search_path can resolve pgcrypto's gen_random_bytes(). Body is
--       preserved verbatim; ONLY the SET search_path clause changes.
--
-- WHY:  Phase 1 migration (20260714000000_phase1_foundation.sql) installs
--       pgcrypto without an explicit `WITH SCHEMA extensions`, so the
--       extension may live in either `extensions` (modern Supabase) or
--       `public` (older behavior). All four functions below were hardened
--       with `SET search_path = ''`, which forces every non-schema-
--       qualified name to fail resolution. That includes bare
--       gen_random_bytes(24) — Postgres raises 42883 the moment the
--       function body executes. The client sees HTTP 404 + code 42883
--       from PostgREST.
--
-- HOW:  For each of the four affected functions, CREATE OR REPLACE with
--       `SET search_path = 'extensions, public'`. This is defensive
--       across both possible install schemas without weakening the
--       SECURITY DEFINER hardening (search_path is still explicit and
--       scoped to trusted schemas only, not the caller-controlled
--       default).
--
--       CREATE OR REPLACE preserves existing GRANTs on the function
--       object, but Phase 1's original GRANT EXECUTE statements are
--       re-applied at the bottom of this migration as a safety net.
--
-- Affected functions (line numbers from Phase 1 migration):
--   - public.generate_claim_link()                  (line 250; gen_random_bytes at 260)
--   - public.create_group_with_creator(TEXT, CHAR)  (line 290; gen_random_bytes at 319)
--   - public.revoke_placeholder_claim(UUID)         (line 363; gen_random_bytes at 397)
--   - public.rotate_group_invite(UUID)              (line 406; gen_random_bytes at 427)
--
-- NOT modified: public.claim_placeholder(TEXT) — has `SET search_path = ''`
-- but does not call gen_random_bytes, so is unaffected by this bug.
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 1. public.generate_claim_link() — trigger fn on group_members INSERT
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.generate_claim_link()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = 'extensions, public'
AS $$
BEGIN
  IF new.status = 'placeholder' THEN
    INSERT INTO public.member_claim_links (group_member_id, token)
    VALUES (
      new.id,
      encode(gen_random_bytes(24), 'base64')  -- ~32-char URL-safe token, 192 bits entropy
    );
  END IF;
  RETURN new;
END;
$$;

-- ------------------------------------------------------------
-- 2. public.create_group_with_creator(TEXT, CHAR) — RPC
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_group_with_creator(
  p_name TEXT,
  p_settlement_currency CHAR(3)
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = 'extensions, public'
AS $$
DECLARE
  v_group_id UUID;
  v_creator_display_name TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not signed in';
  END IF;

  SELECT display_name INTO v_creator_display_name FROM public.users WHERE id = auth.uid();
  IF v_creator_display_name IS NULL THEN
    RAISE EXCEPTION 'Profile row missing for authenticated user';
  END IF;

  INSERT INTO public.groups (name, settlement_currency, created_by)
  VALUES (p_name, p_settlement_currency, auth.uid())
  RETURNING id INTO v_group_id;

  INSERT INTO public.group_members (group_id, user_id, display_name, status, claimed_at)
  VALUES (v_group_id, auth.uid(), v_creator_display_name, 'claimed', now());

  -- Also create the reusable invite link (D-09/D-10)
  INSERT INTO public.group_invites (group_id, token, created_by)
  VALUES (v_group_id, encode(gen_random_bytes(24), 'base64'), auth.uid());

  RETURN v_group_id;
END;
$$;

-- ------------------------------------------------------------
-- 3. public.revoke_placeholder_claim(UUID) — D-15 wrong-hands recovery
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.revoke_placeholder_claim(p_member_id UUID)
RETURNS TEXT  -- returns new token
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = 'extensions, public'
AS $$
DECLARE
  v_group_id UUID;
  v_is_member BOOLEAN;
  v_new_token TEXT;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;

  SELECT group_id INTO v_group_id FROM public.group_members WHERE id = p_member_id;
  IF v_group_id IS NULL THEN RAISE EXCEPTION 'Member not found'; END IF;

  -- Caller must be a member of the same group (peer model per D-11)
  SELECT EXISTS(
    SELECT 1 FROM public.group_members
    WHERE group_id = v_group_id AND user_id = auth.uid()
  ) INTO v_is_member;
  IF NOT v_is_member THEN RAISE EXCEPTION 'Not a member of this group'; END IF;

  -- Step 1: revoke any active links for this member
  UPDATE public.member_claim_links SET revoked_at = now()
    WHERE group_member_id = p_member_id AND revoked_at IS NULL AND claimed_at IS NULL;
  UPDATE public.member_claim_links SET revoked_at = now()
    WHERE group_member_id = p_member_id AND claimed_at IS NOT NULL AND revoked_at IS NULL;

  -- Step 2: reset the placeholder
  UPDATE public.group_members
  SET user_id = NULL, status = 'placeholder', claimed_at = NULL
  WHERE id = p_member_id;

  -- Step 3: generate new claim link
  v_new_token := encode(gen_random_bytes(24), 'base64');
  INSERT INTO public.member_claim_links (group_member_id, token)
  VALUES (p_member_id, v_new_token);

  RETURN v_new_token;
END;
$$;

-- ------------------------------------------------------------
-- 4. public.rotate_group_invite(UUID) — D-10 revoke-and-rotate
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rotate_group_invite(p_group_id UUID)
RETURNS TEXT  -- returns new token
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = 'extensions, public'
AS $$
DECLARE
  v_is_member BOOLEAN;
  v_new_token TEXT;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;

  SELECT EXISTS(
    SELECT 1 FROM public.group_members
    WHERE group_id = p_group_id AND user_id = auth.uid()
  ) INTO v_is_member;
  IF NOT v_is_member THEN RAISE EXCEPTION 'Not a member of this group'; END IF;

  -- Revoke current active link
  UPDATE public.group_invites SET revoked_at = now() WHERE group_id = p_group_id AND revoked_at IS NULL;

  -- Generate new one
  v_new_token := encode(gen_random_bytes(24), 'base64');
  INSERT INTO public.group_invites (group_id, token, created_by)
  VALUES (p_group_id, v_new_token, auth.uid());

  RETURN v_new_token;
END;
$$;

-- ------------------------------------------------------------
-- Re-apply GRANT EXECUTE (Phase 1 lines 684, 686, 687).
-- CREATE OR REPLACE preserves existing GRANTs; these are re-applied
-- defensively to keep this migration self-contained if ever replayed
-- against a schema where Phase 1's grants got dropped.
-- generate_claim_link() is a trigger fn and needs no grant.
-- ------------------------------------------------------------
GRANT EXECUTE ON FUNCTION public.create_group_with_creator(TEXT, CHAR) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_placeholder_claim(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rotate_group_invite(UUID) TO authenticated;

COMMIT;
