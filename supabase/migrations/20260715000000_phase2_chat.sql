-- ============================================================
-- Phase 2 Chat Substrate Migration — ChatterBucks
-- Requirements: CHAT-01, CHAT-02, CHAT-04
-- Locked decisions: D-01..D-21 (see 02-CONTEXT.md)
-- ============================================================

-- ============================================================
-- Section 1: Extend messages table
-- Per D-12 (edit history), D-13 (soft-delete), D-04 (AI sentinel)
-- ============================================================

ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS edited_at  TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS is_ai      BOOLEAN NOT NULL DEFAULT FALSE;

-- Relax member_id to allow NULL for AI-authored messages (D-04 sentinel: member_id IS NULL + is_ai=TRUE)
ALTER TABLE public.messages ALTER COLUMN member_id DROP NOT NULL;

-- CHECK: AI messages have no member_id; human messages always have one
ALTER TABLE public.messages ADD CONSTRAINT messages_author_check
  CHECK ((is_ai = TRUE AND member_id IS NULL) OR (is_ai = FALSE AND member_id IS NOT NULL));

-- CHECK: body length <= 4000 characters (D-07 Claude's discretion; enforced in RPC too)
ALTER TABLE public.messages ADD CONSTRAINT messages_body_length_check
  CHECK (body IS NULL OR length(body) <= 4000);

-- ============================================================
-- Section 2: Create messages_history audit table (D-12)
-- Preserves original text before each edit — required for Phase 4 citation resolution
-- Pattern 6 from 02-RESEARCH.md
-- ============================================================

CREATE TABLE IF NOT EXISTS public.messages_history (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id           UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  body                 TEXT NOT NULL,            -- body BEFORE the edit
  edited_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  edited_by_member_id  UUID REFERENCES public.group_members(id) ON DELETE SET NULL
);

-- Index for efficient lookup: "all history rows for this message, newest-first"
CREATE INDEX IF NOT EXISTS messages_history_message_id_idx
  ON public.messages_history (message_id, edited_at DESC);

ALTER TABLE public.messages_history ENABLE ROW LEVEL SECURITY;

-- Members can read history of messages in their groups
CREATE POLICY "Members can read messages_history in their groups"
  ON public.messages_history FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.messages m
      JOIN public.group_members gm ON gm.group_id = m.group_id
      WHERE m.id = messages_history.message_id
        AND gm.user_id = (SELECT auth.uid())
    )
  );

-- ============================================================
-- Section 3: Realtime publication membership (Pitfall 1 blocker)
-- WITHOUT these two lines, postgres_changes events are NEVER delivered
-- even when subscriptions appear to succeed.
-- ============================================================

ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.attachments;

-- ============================================================
-- Section 4: Attach bump_group_updated_at trigger
-- Function created in Phase 1 (~line 274); trigger NOT attached there.
-- Attaching here so Groups list sort-by-recent-activity reflects chat.
-- ============================================================

DROP TRIGGER IF EXISTS on_message_inserted ON public.messages;
CREATE TRIGGER on_message_inserted
  AFTER INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.bump_group_updated_at();

-- ============================================================
-- Section 5: RLS policies on messages (Pitfall 2 blocker)
-- Without SELECT policy, Realtime broadcasts nothing despite publication being set.
-- D-15: sender-only UPDATE (defense-in-depth alongside SECURITY DEFINER RPCs)
-- ============================================================

-- SELECT: members can read messages in groups they belong to
CREATE POLICY "Members can read messages in their groups"
  ON public.messages FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.group_members
      WHERE group_id = messages.group_id
        AND user_id = (SELECT auth.uid())
    )
  );

-- UPDATE: sender-only (defense-in-depth — RPCs run as SECURITY DEFINER but this
-- policy also blocks direct UPDATE attempts from non-senders)
CREATE POLICY "Senders can update their own messages"
  ON public.messages FOR UPDATE
  USING (
    member_id IN (
      SELECT id FROM public.group_members
      WHERE user_id = (SELECT auth.uid())
    )
  );

-- Deliberately NO INSERT policy: inserts go exclusively through send_message SECURITY DEFINER RPC.
-- Deliberately NO DELETE policy: hard delete is FORBIDDEN per D-13 and expense_citations ON DELETE RESTRICT.
--   Soft-delete is an UPDATE on deleted_at, handled by the delete_message RPC (SECURITY DEFINER).

-- ============================================================
-- Section 6: RLS policies on attachments
-- SELECT mirrors messages scope (join through messages → group_members)
-- INSERT allows authenticated users to pre-create attachment rows before message row exists (D-08 upload flow)
-- ============================================================

-- Relax attachments.message_id to NULL (attachment created before message row in D-08 upload flow)
ALTER TABLE public.attachments ALTER COLUMN message_id DROP NOT NULL;

-- SELECT: members can read attachments for messages in their groups
CREATE POLICY "Members can read attachments in their groups"
  ON public.attachments FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.messages m
      JOIN public.group_members gm ON gm.group_id = m.group_id
      WHERE m.id = attachments.message_id
        AND gm.user_id = (SELECT auth.uid())
    )
  );

-- INSERT: authenticated users can pre-create attachment rows with message_id=NULL
-- (send_message RPC sets message_id after the message row exists)
CREATE POLICY "Authenticated users can insert attachments"
  ON public.attachments FOR INSERT
  WITH CHECK (
    (SELECT auth.uid()) IS NOT NULL
    AND message_id IS NULL
  );

-- ============================================================
-- Section 7: SECURITY DEFINER RPCs
-- All three RPCs follow Phase 1 pattern: SET search_path = '', derive caller from auth.uid(),
-- use fully-qualified public.table_name references. D-18.
-- ============================================================

-- send_message: validate membership, insert message, link pre-uploaded attachments
-- p_id: client-generated UUID for optimistic dedup (Realtime echo matched by this ID)
CREATE OR REPLACE FUNCTION public.send_message(
  p_id            UUID,
  p_group_id      UUID,
  p_body          TEXT,
  p_attachment_ids UUID[]
) RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_member_id UUID;
BEGIN
  -- Derive member from authenticated caller — never trust client-supplied member_id
  SELECT id INTO v_member_id
  FROM public.group_members
  WHERE group_id = p_group_id
    AND user_id = auth.uid();

  IF v_member_id IS NULL THEN
    RAISE EXCEPTION 'Not a member of this group';
  END IF;

  -- Reject truly empty messages (no body AND no attachments)
  IF p_body IS NULL AND (p_attachment_ids IS NULL OR array_length(p_attachment_ids, 1) IS NULL) THEN
    RAISE EXCEPTION 'Message must have a body or at least one attachment';
  END IF;

  -- Enforce body length limit (also enforced by CHECK constraint, but explicit for a better error message)
  IF p_body IS NOT NULL AND length(p_body) > 4000 THEN
    RAISE EXCEPTION 'Message body exceeds 4000 character limit';
  END IF;

  -- Insert the message row; created_at is server-side (prevents timestamp forgery, T-02-01-02)
  INSERT INTO public.messages (id, group_id, member_id, body, is_ai, created_at)
  VALUES (p_id, p_group_id, v_member_id, p_body, FALSE, now());

  -- Link any pre-uploaded attachment rows to this message
  IF p_attachment_ids IS NOT NULL AND array_length(p_attachment_ids, 1) > 0 THEN
    UPDATE public.attachments
    SET message_id = p_id
    WHERE id = ANY(p_attachment_ids)
      AND message_id IS NULL;  -- only link unlinked attachments (safety guard)
  END IF;

  RETURN p_id;
END;
$$;

-- update_message_body: validate sender, write to audit table first, then UPDATE
CREATE OR REPLACE FUNCTION public.update_message_body(
  p_message_id UUID,
  p_body       TEXT
) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_member_id        UUID;
  v_old_body         TEXT;
  v_group_id         UUID;
  v_caller_member_id UUID;
BEGIN
  -- Fetch the current message row (must exist and not be soft-deleted)
  SELECT member_id, body, group_id
  INTO v_member_id, v_old_body, v_group_id
  FROM public.messages
  WHERE id = p_message_id
    AND deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Message not found or deleted';
  END IF;

  -- Verify caller is the message author (T-02-01-03)
  SELECT id INTO v_caller_member_id
  FROM public.group_members
  WHERE user_id = auth.uid()
    AND group_id = v_group_id;

  IF v_caller_member_id IS DISTINCT FROM v_member_id THEN
    RAISE EXCEPTION 'Only the sender can edit this message';
  END IF;

  -- Enforce body length limit
  IF length(p_body) > 4000 THEN
    RAISE EXCEPTION 'Message body exceeds 4000 character limit';
  END IF;

  -- Write audit record FIRST (same transaction — edit cannot succeed without history row, T-02-01-09)
  INSERT INTO public.messages_history (message_id, body, edited_by_member_id)
  VALUES (p_message_id, v_old_body, v_caller_member_id);

  -- Update the message
  UPDATE public.messages
  SET body = p_body, edited_at = now()
  WHERE id = p_message_id;
END;
$$;

-- delete_message: soft-delete ONLY — never a hard DELETE (D-13, T-02-01-08)
-- expense_citations ON DELETE RESTRICT makes hard delete fail once Phase 4 adds citations
CREATE OR REPLACE FUNCTION public.delete_message(
  p_message_id UUID
) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_member_id        UUID;
  v_group_id         UUID;
  v_caller_member_id UUID;
BEGIN
  -- Fetch the current message row (must exist and not already be soft-deleted)
  SELECT member_id, group_id
  INTO v_member_id, v_group_id
  FROM public.messages
  WHERE id = p_message_id
    AND deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Message not found or already deleted';
  END IF;

  -- Verify caller is the message author (T-02-01-03)
  SELECT id INTO v_caller_member_id
  FROM public.group_members
  WHERE user_id = auth.uid()
    AND group_id = v_group_id;

  IF v_caller_member_id IS DISTINCT FROM v_member_id THEN
    RAISE EXCEPTION 'Only the sender can delete this message';
  END IF;

  -- Soft-delete via UPDATE on deleted_at — NEVER a hard DELETE
  UPDATE public.messages SET deleted_at = now() WHERE id = p_message_id;
END;
$$;

-- Grant execute to authenticated role
GRANT EXECUTE ON FUNCTION public.send_message(UUID, UUID, TEXT, UUID[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_message_body(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_message(UUID) TO authenticated;

-- ============================================================
-- Section 8: Storage bucket for chat images + RLS (D-08, D-11)
-- Bucket is PRIVATE (public=false): signed URLs required for display (Pitfall 10)
-- Path format: chat-images/{group_id}/{message_id}/photo.jpg
-- RLS uses storage.foldername(name)[1] = group_id for group-scoped access (T-02-01-05, T-02-01-06)
-- ============================================================

INSERT INTO storage.buckets (id, name, public) VALUES ('chat-images', 'chat-images', false) ON CONFLICT (id) DO NOTHING;

-- SELECT: members can view chat images in their groups (first path segment = group_id)
CREATE POLICY "Members can view chat images in their groups"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'chat-images'
    AND (storage.foldername(name))[1] IN (
      SELECT group_id::text FROM public.group_members WHERE user_id = (SELECT auth.uid())
    )
  );

-- INSERT: members can upload chat images to their groups
CREATE POLICY "Members can upload chat images to their groups"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'chat-images'
    AND (storage.foldername(name))[1] IN (
      SELECT group_id::text FROM public.group_members WHERE user_id = (SELECT auth.uid())
    )
  );

-- Deliberately NO UPDATE or DELETE policy: images are immutable (D-14)
-- Edit = caption-only; image itself stays in Storage until Phase 8+ purge cron
