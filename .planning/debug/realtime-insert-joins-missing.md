---
slug: realtime-insert-joins-missing
status: resolved
trigger: |
  P2-02 from 2026-07-19 code review. Realtime INSERT callback in lib/hooks/useMessages.ts prepends `payload.new as Message` into the cache without joining `group_members` or `attachments`. Result: Realtime-received messages from other users show no sender label (msg.group_members is undefined → display_name missing); image bubbles show no image until refetch.

  Concrete impact for Phase 2 Test 3 (two-client realtime send): Vivaswanth's messages appear in Jishnu's window as anonymous bubbles without the "V Vivaswanth" label. Image messages appear as broken/empty until the next refetch.

  Fix: on INSERT, follow up with a targeted SELECT `messages(*, group_members(id,user_id,display_name), attachments(*))` .eq('id', payload.new.id).single(), then merge the joined row into the infinite cache. Preferred over the invalidate-all approach (avoids list flash).

  User has explicitly authorized touching lib/hooks/useMessages.ts for this specific fix (previous "don't touch" scope now lifted).

created: 2026-07-19T09:00:00Z
updated: 2026-07-19T09:00:00Z
phase: 02-real-time-chat-substrate
surfaced_by: gsd-code-reviewer finding P2-02
---

# Debug Session: realtime-insert-joins-missing

## Symptoms

See trigger.

## Current Focus

- hypothesis: CONFIRMED — INSERT handler prepended bare payload.new to cache, missing joined group_members + attachments.
- next_action: DONE
- reasoning_checkpoint: null
- tdd_checkpoint: null

## Evidence

- timestamp: 2026-07-19T09:00:00Z
  finding: |
    lib/hooks/useMessages.ts lines 100-116: INSERT callback called
    `queryClient.setQueryData` with `payload.new as Message` directly.
    Realtime postgres_changes INSERT payload carries only scalar DB columns —
    no join data. The `Message` type requires `group_members` and `attachments`.
    The initial queryFn fetch used a full join SELECT; the INSERT path did not.

## Eliminated

- invalidateQueries approach (avoided to prevent list flash)
- touching useSendMessage.ts (constraint — off limits)
- touching supabase/migrations (constraint — off limits)

## Resolution

- root_cause: |
    Realtime INSERT callback used `payload.new as Message` directly without a
    follow-up SELECT. The postgres_changes INSERT payload contains only scalar
    columns — no `group_members` (needed for display_name) or `attachments`
    (needed for image bubbles). The queryFn SELECT string was not shared with
    the INSERT handler, so there was no obvious path to the joined shape.

- fix: |
    Extracted the select string into a `MESSAGES_SELECT` constant shared by
    both the queryFn and the INSERT handler. Made the INSERT callback async.
    On INSERT, performs `supabase.from('messages').select(MESSAGES_SELECT).eq('id', payload.new.id).single()`
    to hydrate the row, then merges it into the cache. If the follow-up SELECT
    fails, falls back to `queryClient.invalidateQueries`. Optimistic entries
    with the same UUID are replaced in-place (preserving `_sendState`) rather
    than prepended again.

- commit: 84bdfc4
- files_changed:
    - lib/hooks/useMessages.ts
    - lib/hooks/useMessages.test.ts
- tests: 483 passed (482 baseline + 1 new Test 11)
- tsc: 0 errors
- eslint: 0 warnings
