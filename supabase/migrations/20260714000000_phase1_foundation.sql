-- ============================================================
-- Phase 1 Foundation Migration — ChatterBucks
-- Requirements: AUTH-01, AUTH-05, GRP-01..06
-- Locked decisions: D-01..D-21 (see 01-CONTEXT.md)
-- Money-safety, RLS, group_members.id indirection all locked here
-- ============================================================

-- Extensions needed
CREATE EXTENSION IF NOT EXISTS "pgcrypto";  -- gen_random_bytes, gen_random_uuid

-- ============================================================
-- Section 1: public.users — profile mirror of auth.users
-- Per D-02 (display_name required at signup) + AUTH-05
-- ============================================================

CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- Section 2: public.groups — per D-18 sort by updated_at
-- Requirement: GRP-01
-- ============================================================

CREATE TABLE IF NOT EXISTS public.groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  settlement_currency CHAR(3) NOT NULL CHECK (settlement_currency ~ '^[A-Z]{3}$'),
  created_by UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS groups_updated_at_idx ON public.groups (updated_at DESC);
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- Section 3: public.group_members — the load-bearing indirection layer
-- Per D-13, Shared Pattern 4 (RESEARCH.md lines 529-563)
-- Requirements: GRP-03, GRP-04, GRP-05
-- ============================================================

CREATE TABLE IF NOT EXISTS public.group_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  user_id UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,  -- NULLABLE for placeholders (D-13)
  display_name TEXT NOT NULL CHECK (length(trim(display_name)) > 0),
  status TEXT NOT NULL DEFAULT 'placeholder' CHECK (status IN ('claimed', 'placeholder')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  claimed_at TIMESTAMPTZ NULL,

  -- Only uniqueness is on (group_id, user_id). Multiple NULLs are distinct in Postgres,
  -- so unlimited placeholders per group are allowed (Pitfall 4).
  -- Do NOT add UNIQUE (group_id, display_name) — "two Bobs" is a valid trip scenario.
  UNIQUE (group_id, user_id)
);

CREATE INDEX IF NOT EXISTS group_members_group_id_idx ON public.group_members (group_id);
CREATE INDEX IF NOT EXISTS group_members_user_id_idx ON public.group_members (user_id) WHERE user_id IS NOT NULL;

ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- Section 4: public.group_invites — reusable group link (D-09, D-10)
-- Requirement: GRP-02
-- ============================================================

CREATE TABLE IF NOT EXISTS public.group_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at TIMESTAMPTZ NULL,
  created_by UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT
);

-- Only one active (non-revoked) invite per group at a time (D-10)
CREATE UNIQUE INDEX IF NOT EXISTS group_invites_active_per_group_idx
  ON public.group_invites (group_id)
  WHERE revoked_at IS NULL;

ALTER TABLE public.group_invites ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- Section 5: public.member_claim_links — per-placeholder claim link (D-09, D-13)
-- Requirement: GRP-04
-- Per Shared Pattern 5 (RESEARCH.md lines 572-606)
-- ============================================================

CREATE TABLE IF NOT EXISTS public.member_claim_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_member_id UUID NOT NULL REFERENCES public.group_members(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at TIMESTAMPTZ NULL,
  claimed_at TIMESTAMPTZ NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS member_claim_links_active_per_member_idx
  ON public.member_claim_links (group_member_id)
  WHERE revoked_at IS NULL AND claimed_at IS NULL;

ALTER TABLE public.member_claim_links ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- Section 6: SKELETON TABLES (Phase 2+ fills these in)
-- CONTEXT.md line 99-100: front-loaded to avoid migration cost later
-- ============================================================

-- messages (Phase 2 — CHAT-04 stable UUID PK)
CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),  -- stable UUID per CHAT-04 convention
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.group_members(id) ON DELETE RESTRICT,
  body TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

-- attachments (Phase 2 — CHAT-02 receipt/bill photos)
CREATE TABLE IF NOT EXISTS public.attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  storage_path TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('image', 'link')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.attachments ENABLE ROW LEVEL SECURITY;

-- expenses skeleton — RESERVED FX COLUMNS per CONTEXT.md line 99
-- Money columns as bigint (integer minor units); fx_rate columns as numeric(20,10)
CREATE TABLE IF NOT EXISTS public.expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  description TEXT,
  amount_original BIGINT NOT NULL,           -- integer minor units, original currency (Phase 8)
  currency_original CHAR(3) NOT NULL,        -- ISO 4217 (Phase 8)
  amount_group_currency BIGINT NOT NULL,     -- integer minor units, group settle-up currency
  fx_rate_used NUMERIC(20,10),               -- rate is not a monetary amount, hence numeric scale allowed
  fx_rate_date DATE,
  created_by_member_id UUID REFERENCES public.group_members(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  version INT NOT NULL DEFAULT 1             -- optimistic concurrency for Phase 6 (AI-08)
);
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

-- expense_payments skeleton (Phase 3 — LEDG-09 multi-payer)
CREATE TABLE IF NOT EXISTS public.expense_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_id UUID NOT NULL REFERENCES public.expenses(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.group_members(id) ON DELETE RESTRICT,  -- NOT user_id (Shared Pattern 7)
  amount_cents BIGINT NOT NULL                                                       -- integer minor units
);
ALTER TABLE public.expense_payments ENABLE ROW LEVEL SECURITY;

-- expense_shares skeleton (Phase 3 — LEDG-04/05/11 splits summing exactly)
CREATE TABLE IF NOT EXISTS public.expense_shares (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_id UUID NOT NULL REFERENCES public.expenses(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.group_members(id) ON DELETE RESTRICT,
  share_cents BIGINT NOT NULL
);
ALTER TABLE public.expense_shares ENABLE ROW LEVEL SECURITY;

-- expense_citations skeleton (Phase 4 — AI-03 server-verified citations)
CREATE TABLE IF NOT EXISTS public.expense_citations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_id UUID NOT NULL REFERENCES public.expenses(id) ON DELETE CASCADE,
  message_id UUID NOT NULL REFERENCES public.messages(id) ON DELETE RESTRICT,
  source_text TEXT
);
ALTER TABLE public.expense_citations ENABLE ROW LEVEL SECURITY;

-- expense_history — audit skeleton (CONTEXT.md line 100, Pitfall 11)
-- Used in Phase 1 ONLY for placeholder rename/delete audit rows
CREATE TABLE IF NOT EXISTS public.expense_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_id UUID REFERENCES public.expenses(id) ON DELETE CASCADE,  -- NULL for non-expense audit (placeholder rename/delete)
  group_id UUID REFERENCES public.groups(id) ON DELETE CASCADE,
  changed_by_member_id UUID REFERENCES public.group_members(id) ON DELETE SET NULL,
  change_kind TEXT NOT NULL,
  change_data JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.expense_history ENABLE ROW LEVEL SECURITY;

-- settlements skeleton (Phase 3 — LEDG-12 record settle-up)
CREATE TABLE IF NOT EXISTS public.settlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  from_member_id UUID NOT NULL REFERENCES public.group_members(id) ON DELETE RESTRICT,
  to_member_id UUID NOT NULL REFERENCES public.group_members(id) ON DELETE RESTRICT,
  amount_cents BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.settlements ENABLE ROW LEVEL SECURITY;

-- fx_rates skeleton (Phase 8 — FX-01..03)
CREATE TABLE IF NOT EXISTS public.fx_rates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  base_currency CHAR(3) NOT NULL,
  quote_currency CHAR(3) NOT NULL,
  rate NUMERIC(20,10) NOT NULL,
  rate_date DATE NOT NULL,
  UNIQUE (base_currency, quote_currency, rate_date)
);
ALTER TABLE public.fx_rates ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- Section 7: TRIGGERS + FUNCTIONS
-- ============================================================

-- handle_new_user() — RESEARCH.md lines 506-525 verbatim, with Pitfall 3 OAuth handling
-- Fires on auth.users INSERT. Never RAISE EXCEPTION for handleable states (would block signup).
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.users (id, display_name, avatar_url)
  VALUES (
    new.id,
    COALESCE(
      new.raw_user_meta_data ->> 'display_name',
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name',
      split_part(new.email, '@', 1)
    ),
    new.raw_user_meta_data ->> 'avatar_url'
  );
  RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

-- generate_claim_link() — RESEARCH.md lines 586-606 verbatim
-- Fires when group_members is INSERTed with status='placeholder'; creates the member_claim_links row.
CREATE OR REPLACE FUNCTION public.generate_claim_link()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = ''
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

DROP TRIGGER IF EXISTS on_placeholder_member_created ON public.group_members;
CREATE TRIGGER on_placeholder_member_created
  AFTER INSERT ON public.group_members
  FOR EACH ROW EXECUTE PROCEDURE public.generate_claim_link();

-- bump_group_updated_at() — RESEARCH.md lines 684-695 verbatim
-- Function only in Phase 1; trigger attaches in Phase 2 when messages start flowing.
CREATE OR REPLACE FUNCTION public.bump_group_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE public.groups SET updated_at = now() WHERE id = new.group_id;
  RETURN new;
END;
$$;

-- ============================================================
-- Section 8: SECURITY DEFINER RPCs (called from client via supabase.rpc)
-- ============================================================

-- create_group_with_creator() — RESEARCH.md lines 1013-1041 verbatim
-- Atomically: INSERT group + INSERT creator as claimed member. Called by client (Plan 05).
CREATE OR REPLACE FUNCTION public.create_group_with_creator(
  p_name TEXT,
  p_settlement_currency CHAR(3)
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = ''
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

-- claim_placeholder() — RESEARCH.md lines 1083-1116 verbatim (with Pitfall 5 race guard)
-- Race-safe: WHERE status='placeholder' AND user_id IS NULL. Returns NULL on contention.
CREATE OR REPLACE FUNCTION public.claim_placeholder(p_token TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_member_id UUID;
  v_group_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;

  -- Find the active, unclaimed link
  SELECT group_member_id INTO v_member_id
  FROM public.member_claim_links
  WHERE token = p_token
    AND revoked_at IS NULL
    AND claimed_at IS NULL;

  IF v_member_id IS NULL THEN RETURN NULL; END IF;

  -- First-come-first-claim guard (Pitfall 5)
  UPDATE public.group_members
  SET user_id = auth.uid(), status = 'claimed', claimed_at = now()
  WHERE id = v_member_id AND status = 'placeholder' AND user_id IS NULL
  RETURNING group_id INTO v_group_id;

  IF v_group_id IS NULL THEN RETURN NULL; END IF;

  -- Mark link as consumed in same transaction
  UPDATE public.member_claim_links SET claimed_at = now() WHERE group_member_id = v_member_id AND claimed_at IS NULL;

  RETURN v_group_id;
END;
$$;

-- revoke_placeholder_claim() — D-15 wrong-hands recovery (revoke-and-rotate)
CREATE OR REPLACE FUNCTION public.revoke_placeholder_claim(p_member_id UUID)
RETURNS TEXT  -- returns new token
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = ''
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

-- rotate_group_invite() — D-10 revoke-and-rotate reusable invite link
CREATE OR REPLACE FUNCTION public.rotate_group_invite(p_group_id UUID)
RETURNS TEXT  -- returns new token
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = ''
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

-- get_claim_link_preview() — Public preview for /claim/:token page (D-07)
-- SECURITY DEFINER so an unauthenticated user can look up placeholder+group name from a token.
-- Returns only display-safe fields.
CREATE OR REPLACE FUNCTION public.get_claim_link_preview(p_token TEXT)
RETURNS TABLE (
  placeholder_display_name TEXT,
  group_name TEXT,
  is_claimed BOOLEAN,
  is_revoked BOOLEAN
)
LANGUAGE sql
SECURITY DEFINER SET search_path = ''
AS $$
  SELECT
    gm.display_name AS placeholder_display_name,
    g.name AS group_name,
    (mcl.claimed_at IS NOT NULL) AS is_claimed,
    (mcl.revoked_at IS NOT NULL) AS is_revoked
  FROM public.member_claim_links mcl
  JOIN public.group_members gm ON gm.id = mcl.group_member_id
  JOIN public.groups g ON g.id = gm.group_id
  WHERE mcl.token = p_token;
$$;

-- get_group_invite_preview() — Public preview for /join/:token page (D-07)
CREATE OR REPLACE FUNCTION public.get_group_invite_preview(p_token TEXT)
RETURNS TABLE (
  group_name TEXT,
  inviter_display_name TEXT,
  is_revoked BOOLEAN
)
LANGUAGE sql
SECURITY DEFINER SET search_path = ''
AS $$
  SELECT
    g.name AS group_name,
    u.display_name AS inviter_display_name,
    (gi.revoked_at IS NOT NULL) AS is_revoked
  FROM public.group_invites gi
  JOIN public.groups g ON g.id = gi.group_id
  JOIN public.users u ON u.id = gi.created_by
  WHERE gi.token = p_token;
$$;

-- join_group_via_invite() — Accept a reusable invite (D-09)
-- If user is already a member, idempotent (no-op, returns group_id). Otherwise inserts claimed member.
CREATE OR REPLACE FUNCTION public.join_group_via_invite(p_token TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_group_id UUID;
  v_display_name TEXT;
  v_already_member BOOLEAN;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;

  SELECT group_id INTO v_group_id FROM public.group_invites
    WHERE token = p_token AND revoked_at IS NULL;
  IF v_group_id IS NULL THEN RETURN NULL; END IF;

  SELECT EXISTS(
    SELECT 1 FROM public.group_members
    WHERE group_id = v_group_id AND user_id = auth.uid()
  ) INTO v_already_member;
  IF v_already_member THEN RETURN v_group_id; END IF;  -- D-12: idempotent deep-link

  SELECT display_name INTO v_display_name FROM public.users WHERE id = auth.uid();
  INSERT INTO public.group_members (group_id, user_id, display_name, status, claimed_at)
  VALUES (v_group_id, auth.uid(), v_display_name, 'claimed', now());

  RETURN v_group_id;
END;
$$;

-- rename_placeholder() / delete_placeholder() — D-17 with audit trail (Pitfall 11)
CREATE OR REPLACE FUNCTION public.rename_placeholder(p_member_id UUID, p_new_name TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_group_id UUID;
  v_old_name TEXT;
  v_actor_member_id UUID;
  v_is_member BOOLEAN;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF length(trim(p_new_name)) = 0 THEN RAISE EXCEPTION 'Name is required.'; END IF;

  SELECT group_id, display_name INTO v_group_id, v_old_name FROM public.group_members
    WHERE id = p_member_id AND status = 'placeholder';
  IF v_group_id IS NULL THEN RAISE EXCEPTION 'Placeholder not found or already claimed'; END IF;

  SELECT id INTO v_actor_member_id FROM public.group_members
    WHERE group_id = v_group_id AND user_id = auth.uid();
  IF v_actor_member_id IS NULL THEN RAISE EXCEPTION 'Not a member of this group'; END IF;

  UPDATE public.group_members SET display_name = p_new_name WHERE id = p_member_id;

  INSERT INTO public.expense_history (group_id, changed_by_member_id, change_kind, change_data)
  VALUES (v_group_id, v_actor_member_id, 'placeholder_renamed',
    jsonb_build_object('member_id', p_member_id, 'old_name', v_old_name, 'new_name', p_new_name));
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_placeholder(p_member_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_group_id UUID;
  v_display_name TEXT;
  v_actor_member_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;

  SELECT group_id, display_name INTO v_group_id, v_display_name FROM public.group_members
    WHERE id = p_member_id AND status = 'placeholder';
  IF v_group_id IS NULL THEN RAISE EXCEPTION 'Placeholder not found or already claimed'; END IF;

  SELECT id INTO v_actor_member_id FROM public.group_members
    WHERE group_id = v_group_id AND user_id = auth.uid();
  IF v_actor_member_id IS NULL THEN RAISE EXCEPTION 'Not a member of this group'; END IF;

  -- Audit BEFORE delete (Pitfall 11)
  INSERT INTO public.expense_history (group_id, changed_by_member_id, change_kind, change_data)
  VALUES (v_group_id, v_actor_member_id, 'placeholder_deleted',
    jsonb_build_object('member_id', p_member_id, 'display_name', v_display_name));

  DELETE FROM public.group_members WHERE id = p_member_id;
END;
$$;

-- ============================================================
-- Section 9: RLS POLICIES (RESEARCH.md lines 1121-1201 verbatim + additions)
-- ============================================================

-- public.users
CREATE POLICY "Users can view own profile"
  ON public.users FOR SELECT
  USING (id = (SELECT auth.uid()));

CREATE POLICY "Users can view profiles of group co-members"
  ON public.users FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.group_members gm1
      JOIN public.group_members gm2 ON gm1.group_id = gm2.group_id
      WHERE gm1.user_id = (SELECT auth.uid())
        AND gm2.user_id = public.users.id
    )
  );

CREATE POLICY "Users can update own profile"
  ON public.users FOR UPDATE
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

-- public.groups
CREATE POLICY "Members can view their groups"
  ON public.groups FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.group_members
      WHERE group_members.group_id = groups.id
        AND group_members.user_id = (SELECT auth.uid())
    )
  );

-- Note: creation goes through create_group_with_creator RPC (SECURITY DEFINER), no INSERT policy on groups needed for the client.
-- But we allow authenticated INSERT as a fallback (matches RESEARCH.md line 1155 for direct testing)
CREATE POLICY "Authenticated users can create groups"
  ON public.groups FOR INSERT
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL);

-- public.group_members
CREATE POLICY "Members can view roster of their groups"
  ON public.group_members FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.group_members gm
      WHERE gm.group_id = group_members.group_id
        AND gm.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "Members can add placeholders to their groups"
  ON public.group_members FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.group_members gm
      WHERE gm.group_id = group_members.group_id
        AND gm.user_id = (SELECT auth.uid())
    )
    AND status = 'placeholder'
    AND user_id IS NULL
  );

-- UPDATE handled via SECURITY DEFINER RPCs (rename_placeholder, claim_placeholder, revoke_placeholder_claim).
-- No general UPDATE policy is provided to prevent bypassing the audit-trail RPCs.

-- DELETE handled via delete_placeholder RPC (which writes to expense_history first)

-- public.group_invites
CREATE POLICY "Members can view invites for their groups"
  ON public.group_invites FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.group_members gm
      WHERE gm.group_id = group_invites.group_id
        AND gm.user_id = (SELECT auth.uid())
    )
  );

-- Invite creation goes through create_group_with_creator RPC; rotation through rotate_group_invite RPC.
-- No client INSERT/UPDATE policy needed.

-- public.member_claim_links
CREATE POLICY "Members can view claim links for their groups"
  ON public.member_claim_links FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.group_members gm
      JOIN public.group_members target ON target.group_id = gm.group_id
      WHERE gm.user_id = (SELECT auth.uid())
        AND target.id = member_claim_links.group_member_id
    )
  );

-- Preview + claim + revoke all go through SECURITY DEFINER RPCs. No client INSERT/UPDATE/DELETE needed.

-- Skeleton tables (messages, attachments, expenses, expense_payments, expense_shares, expense_citations, expense_history, settlements, fx_rates):
-- RLS ENABLED with NO policies = default-deny. Phase 2+ adds policies as needed.

-- ============================================================
-- Section 10: DATA API GRANTS (Pitfall 2 — 2026-05-30 default)
-- Only tables the Phase 1 client touches get grants
-- ============================================================

GRANT SELECT, UPDATE ON public.users TO authenticated;
GRANT SELECT, INSERT ON public.groups TO authenticated;
GRANT SELECT, INSERT ON public.group_members TO authenticated;
GRANT SELECT ON public.group_invites TO authenticated;
GRANT SELECT ON public.member_claim_links TO authenticated;

-- RPC execution grants
GRANT EXECUTE ON FUNCTION public.create_group_with_creator(TEXT, CHAR) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_placeholder(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_placeholder_claim(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rotate_group_invite(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_group_via_invite(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rename_placeholder(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_placeholder(UUID) TO authenticated;
-- Preview functions are anon-callable for signed-out preview per D-07
GRANT EXECUTE ON FUNCTION public.get_claim_link_preview(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_group_invite_preview(TEXT) TO anon, authenticated;

-- ============================================================
-- Section 11: STORAGE BUCKET (AUTH-05 avatars)
-- ============================================================

INSERT INTO storage.buckets (id, name, public)
VALUES ('avatars', 'avatars', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Anyone can view avatars"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'avatars');

CREATE POLICY "Users can upload their own avatar"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid()::text)
  );

CREATE POLICY "Users can update their own avatar"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid()::text)
  );

CREATE POLICY "Users can delete their own avatar"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid()::text)
  );
