-- ============================================================
-- Migration: fix search_path SET clause syntax (unquoted list)
-- Debug session: .planning/debug/search-path-syntax.md
-- Supersedes (in effect): 20260716000001_qualify_pgcrypto_calls.sql
-- ============================================================
--
-- WHAT: Re-emit CREATE OR REPLACE for the same four SECURITY DEFINER
--       functions previously patched in 20260716000001_qualify_pgcrypto_calls.sql,
--       with the ONLY change being the syntax of the attribute-level
--       `SET search_path` clause. Function bodies are preserved verbatim.
--
-- WHY:  The previous migration used
--         `SET search_path = 'extensions, public'`
--       which Postgres parses as a SINGLE quoted identifier literally
--       named `extensions, public` — not as a list of two schemas.
--       Evidence from pg_proc.proconfig showed:
--         ["search_path=\"extensions, public\""]
--       The escaped inner quotes confirm Postgres treated the whole
--       comma-separated list as one identifier, so pgcrypto's
--       `gen_random_bytes()` still could not be resolved and the RPC
--       kept failing with 42883.
--
-- HOW:  Change the clause to the canonical unquoted form using the
--       `TO` keyword:
--         `SET search_path TO extensions, public`
--       This makes each schema its own identifier in the list.
--       Expected proconfig after this migration:
--         ["search_path=extensions, public"]
--       (no escaped inner quotes).
--
-- Affected functions (same set as previous migration):
--   - public.generate_claim_link()                  (trigger fn)
--   - public.create_group_with_creator(TEXT, CHAR)  (RPC)
--   - public.revoke_placeholder_claim(UUID)         (RPC)
--   - public.rotate_group_invite(UUID)              (RPC)
--
-- The previous migration (20260716000001_qualify_pgcrypto_calls.sql)
-- is intentionally left in place as an append-only history record;
-- CREATE OR REPLACE here overrides its effect.
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 1. public.generate_claim_link() — trigger fn on group_members INSERT
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.generate_claim_link()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path TO extensions, public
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
SECURITY DEFINER SET search_path TO extensions, public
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
SECURITY DEFINER SET search_path TO extensions, public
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
SECURITY DEFINER SET search_path TO extensions, public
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
-- Re-apply GRANT EXECUTE for the three RPCs (defensive; CREATE OR
-- REPLACE preserves existing grants). generate_claim_link() is a
-- trigger fn and needs no grant.
-- ------------------------------------------------------------
GRANT EXECUTE ON FUNCTION public.create_group_with_creator(TEXT, CHAR) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_placeholder_claim(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rotate_group_invite(UUID) TO authenticated;

COMMIT;
