---
phase: 02-real-time-chat-substrate
plan: 01
subsystem: database
tags: [supabase, postgres, migration, rls, realtime, rpc, storage, security-definer, audit-trail]

# Dependency graph
requires:
  - phase: 01-foundation-auth-groups-onboarding
    provides: messages/attachments skeleton tables, expense_citations FK, bump_group_updated_at function, group_members.id indirection, Phase 1 storage bucket pattern
provides:
  - messages table Phase 2 extensions (deleted_at, edited_at, is_ai, messages_author_check, messages_body_length_check)
  - messages_history audit table with index and SELECT RLS scoped to group membership
  - attachments.message_id nullable (pre-send image-upload flow)
  - Realtime publication membership for public.messages and public.attachments
  - on_message_inserted AFTER INSERT trigger wiring bump_group_updated_at
  - RLS SELECT policy on messages scoped to group_members
  - RLS UPDATE policy on messages scoped to sender (member_id)
  - RLS SELECT + INSERT policies on attachments
  - send_message SECURITY DEFINER RPC (client-generated UUID, group-membership-validated, sets member_id server-side)
  - update_message_body SECURITY DEFINER RPC (writes audit row to messages_history before UPDATE)
  - delete_message SECURITY DEFINER RPC (soft-delete only — UPDATE deleted_at, never hard DELETE)
  - chat-images private storage bucket with group-scoped SELECT + INSERT policies
  - types/database.types.ts regenerated to include all Phase 2 tables, columns, and RPC types
affects:
  - 02-02-PLAN.md (scaffolding depends on types file for type safety)
  - 02-03-PLAN.md (useMessages hook depends on SELECT RLS + Realtime publication)
  - 02-04-PLAN.md (useEditMessage / useDeleteMessage / useUploadChatImage depend on RPCs + storage bucket)
  - 02-05-PLAN.md (MessageBubble depends on is_ai, deleted_at, edited_at columns)
  - 04-AI-extraction (send_message RPC is the write path AI participant uses; messages_history is citation audit)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - SECURITY DEFINER RPC pattern with SET search_path = '' (no search path injection, auth.uid() always resolves)
    - Soft-delete-only pattern via UPDATE deleted_at = now() — hard DELETE forbidden by no-policy default-deny + ON DELETE RESTRICT FK from expense_citations
    - Audit-before-update pattern in update_message_body (INSERT to messages_history INSIDE same transaction, before the UPDATE)
    - Attachment-first upload flow (attachment row inserted with message_id=NULL, then send_message RPC back-fills message_id)
    - Group-scoped storage path pattern (chat-images/{group_id}/{message_id}/photo.jpg) enforced via RLS on storage.foldername(name)[1]

key-files:
  created:
    - supabase/migrations/20260715000000_phase2_chat.sql
  modified:
    - types/database.types.ts

key-decisions:
  - "Soft-delete-only for messages: no DELETE RLS policy + delete_message RPC uses UPDATE deleted_at only. The expense_citations.message_id ON DELETE RESTRICT FK would hard-fail any real DELETE once Phase 4 exists — soft-delete avoids that and preserves citation integrity."
  - "SECURITY DEFINER RPCs for all three mutations (send, edit, delete): client cannot supply member_id, created_at, or is_ai — all server-derived. Defense-in-depth RLS UPDATE policy is a backstop, not the primary enforcement."
  - "Attachment-before-message upload flow (message_id=NULL then back-fill): allows image upload to complete before the message row exists, enabling optimistic image preview in ComposeBar while the send is in flight."
  - "messages_history audit-row written INSIDE the same transaction as the UPDATE in update_message_body — edit cannot succeed without the history row also landing (atomicity guarantee for D-12 audit trail)."
  - "chat-images bucket is private (public=false) — signed URLs required per render. Eliminates world-readable receipt images, scoped via RLS on first path segment (group_id)."

patterns-established:
  - "RPC-only mutation pattern: all message state changes go through SECURITY DEFINER RPCs, never direct INSERT/UPDATE from client. Downstream hook authors (02-03, 02-04) MUST call supabase.rpc() not supabase.from('messages').insert()."
  - "Realtime publication registration: any new table that downstream plans subscribe to via postgres_changes MUST be added to supabase_realtime publication in its own migration — subscription succeeds silently without it but fires zero events."
  - "Soft-delete rendering: consumers check deleted_at IS NOT NULL to render tombstone UI (TombstoneBubble). Hard-deleted rows should never exist — treat their absence as a data-integrity violation."
  - "Group-scoped storage path: all chat-images uploads use path {group_id}/{message_id}/filename. RLS enforces this. Hooks MUST construct paths in this exact order."

requirements-completed: [CHAT-01, CHAT-02, CHAT-04]

# Metrics
duration: 16min
completed: 2026-07-15
---

# Phase 2 Plan 01: DB Migration — Chat Substrate Summary

**Phase 2 SQL migration landed: messages extended with is_ai/deleted_at/edited_at, messages_history audit table, Realtime publication, 3 SECURITY DEFINER RPCs (send/edit/soft-delete), chat-images private bucket, and regenerated types**

## Performance

- **Duration:** 16 min
- **Started:** 2026-07-15T13:12:34-05:00
- **Completed:** 2026-07-15T13:28:38-05:00
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments

- Wrote and committed `supabase/migrations/20260715000000_phase2_chat.sql` with all 8 required sections (schema extensions, audit table, Realtime publication, trigger, RLS policies, storage bucket, SECURITY DEFINER RPCs).
- User ran `supabase db push` manually — migration applied to live Supabase project (project ref `zafuvmjkzgfixnzqgeex`).
- Regenerated `types/database.types.ts` (795 lines, 70 lines net new) to include `messages_history` table, new messages columns (`is_ai`, `deleted_at`, `edited_at`), and RPC types for `send_message`, `update_message_body`, `delete_message`.

## Task Commits

Each task was committed atomically:

1. **Task 1: Write Phase 2 SQL migration** - `23c22bb` (feat)
2. **Task 2: Push migration + regenerate types** - `1b009c2` (feat)

**Plan metadata:** *(docs commit follows below)*

## Files Created/Modified

- `supabase/migrations/20260715000000_phase2_chat.sql` — Full Phase 2 migration: ALTER TABLE messages (add deleted_at/edited_at/is_ai/member_id nullable + CHECK constraints), CREATE TABLE messages_history + index + RLS, ALTER PUBLICATION supabase_realtime ADD TABLE public.messages/attachments, CREATE TRIGGER on_message_inserted, RLS policies on messages/attachments, SECURITY DEFINER RPCs (send_message/update_message_body/delete_message), storage bucket + RLS.
- `types/database.types.ts` — Regenerated Supabase types after db push. Now includes: `messages_history` table Row/Insert/Update types; updated `messages.Row` with `deleted_at`, `edited_at`, `is_ai`; updated `attachments.Row` with nullable `message_id`; RPC types for `send_message`, `update_message_body`, `delete_message`.

## Decisions Made

- **Soft-delete-only enforced structurally:** No DELETE RLS policy on `public.messages` means direct client DELETE is 403 (default-deny). `delete_message` RPC does `UPDATE deleted_at = now()`. The `expense_citations.message_id ON DELETE RESTRICT` FK from Phase 1 provides a second enforcement layer starting in Phase 4.
- **SECURITY DEFINER for all three RPCs:** Member ID, created_at timestamp, and is_ai flag are all server-derived. Client cannot supply these values even indirectly. Defense-in-depth: RLS UPDATE policy on messages is also present as a backstop.
- **Attachment-before-message flow:** `attachments.message_id` relaxed to nullable so image upload can complete before the message row exists. `send_message` RPC back-fills `message_id` for any attachment UUIDs passed in `p_attachment_ids`.
- **Audit row written atomically inside update_message_body:** INSERT to `messages_history` happens in the same plpgsql function body as the UPDATE — the edit cannot succeed if the audit row fails (single transaction).

## Deviations from Plan

None - plan executed exactly as written. `supabase db push` was run manually by the user (as noted in the objective) — this is the expected flow for a migration plan and does not constitute a deviation.

## Issues Encountered

- **`supabase db push` required manual execution by user:** The executor could not run `supabase db push` interactively (requires TTY/confirmation in non-CI mode). User ran it manually and confirmed success. Types were regenerated after push.
- **No `/* eslint-disable */` header in regenerated types:** The Supabase CLI version used by the project emits types without a leading eslint-disable comment. The plan acceptance criteria notes this is acceptable — the key gate is that the file does not start with a stderr warning line, which it does not (starts with `export type Json = ...`).

## User Setup Required

None — `supabase db push` already executed by user. No additional external service configuration required.

## Next Phase Readiness

**Ready:** All three SECURITY DEFINER RPCs (`send_message`, `update_message_body`, `delete_message`) are live and type-safe. Downstream hooks in Plans 02-03 and 02-04 can call `supabase.rpc('send_message', ...)` with full TypeScript inference.

**Ready:** `public.messages` and `public.attachments` are members of `supabase_realtime` publication. Plan 02-03's `useMessages` hook can subscribe to `postgres_changes` and will receive events.

**Ready:** `chat-images` private storage bucket exists with group-scoped RLS. Plan 02-04's `useUploadChatImage` hook can insert to the bucket.

**Ready:** `types/database.types.ts` updated — all downstream plans (02-02 through 02-07) have type safety for new columns and tables.

**Invariants all downstream plans MUST respect:**
1. Never hard-DELETE from `public.messages` — only soft-delete via `delete_message` RPC.
2. Never INSERT to `public.messages` directly — only via `send_message` RPC.
3. Never UPDATE `public.messages.body` directly — only via `update_message_body` RPC (preserves audit trail).
4. All chat-image uploads MUST use path pattern `{group_id}/{message_id}/filename` — RLS enforces this at the storage layer.
5. Check `deleted_at IS NOT NULL` before rendering message body; render TombstoneBubble for soft-deleted messages.

---
*Phase: 02-real-time-chat-substrate*
*Completed: 2026-07-15*
