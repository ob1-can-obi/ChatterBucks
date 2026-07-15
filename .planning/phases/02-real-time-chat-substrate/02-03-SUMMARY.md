---
phase: 02-real-time-chat-substrate
plan: 03
subsystem: hooks
tags: [tanstack, realtime, hooks, optimistic, infinite-query, signed-urls, tdd]

# Dependency graph
requires:
  - phase: 02-real-time-chat-substrate
    plan: 01
    provides: types/database.types.ts, Phase 2 schema (messages, attachments, group_members rows)
  - phase: 02-real-time-chat-substrate
    plan: 02
    provides: queryKeys.messages(groupId), queryKeys.signedImageUrl(storagePath), mock-supabase channel/storage extensions
provides:
  - "lib/hooks/useMessages.ts — paginated InfiniteQuery + Realtime subscription + UUID dedup"
  - "lib/hooks/useMessages.ts:Message — composite type exported for downstream plans"
  - "lib/hooks/useMessages.ts:MessagesInfiniteData — InfiniteData<Message[], string | undefined>"
  - "lib/hooks/useSendMessage.ts — optimistic RPC mutation with onMutate/onError/onSuccess"
  - "lib/hooks/useSignedImageUrl.ts — cached signed URL for private chat-images bucket"
affects:
  - 02-04-PLAN.md (useUploadChatImage feeds attachmentId to useSendMessage)
  - 02-05-PLAN.md (MessageBubble consumes useMessages, useSendMessage._sendState, useSignedImageUrl)
  - 02-06-PLAN.md (ComposeBar calls useSendMessage.mutate with client UUID)
  - 02-07-PLAN.md (chat.tsx screen wires useMessages + useSendMessage + FlashList)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "First useInfiniteQuery in the codebase: newest-first cursor pagination (created_at DESC, getPreviousPageParam)"
    - "First Realtime subscription in the codebase: channel().on('postgres_changes').subscribe() + removeChannel cleanup"
    - "First optimistic mutation in the codebase: onMutate snapshot + cancelQueries + setQueryData, onError rollback + re-mark failed, onSuccess upgrade to sent"
    - "UUID round-trip invariant (CHAT-04): vars.id flows into optimistic bubble.id → RPC p_id → server messages.id → Realtime dedup"
    - "UPDATE handler preserves _sendState field (T-02-03-06): {...payload.new, _sendState: m._sendState}"
    - "Shared signed URL cache: queryKeys.signedImageUrl(path) with staleTime 3300s prevents N-bubble Storage storm"

key-files:
  created:
    - lib/hooks/useMessages.ts
    - lib/hooks/useMessages.test.ts
    - lib/hooks/useSendMessage.ts
    - lib/hooks/useSendMessage.test.ts
    - lib/hooks/useSignedImageUrl.ts
    - lib/hooks/useSignedImageUrl.test.ts
  modified:
    - types/database.types.ts (pre-existing bug: CLI output appended — stripped)
    - lib/hooks/useSendMessage.test.ts (as never cast for incompatible error mocks)
    - lib/hooks/useSignedImageUrl.test.ts (as never cast for incompatible error mock)

key-decisions:
  - "Message composite type exported from useMessages.ts (not a separate types/ file): single import point for downstream plans. Import: import type { Message, MessagesInfiniteData } from '@/lib/hooks/useMessages'"
  - "useSendMessage does NOT invalidate on onSuccess: Realtime INSERT echo deduped by UUID handles cache refresh. Only optimistic state is updated (sent→sent keeps same bubble, no flash)."
  - "UPDATE callback: {...payload.new, _sendState: m._sendState} — server never sends _sendState, spreading payload.new would wipe a 'failed' bubble the UI needs to show (T-02-03-06 threat mitigation)."
  - "useSignedImageUrl staleTime = 3300s (55 min): 5 minutes before Supabase's 3600s signed URL TTL. Prevents rendering a URL that just expired while avoiding unnecessary re-fetches."
  - "Test suite wrote 25 tests (10 + 8 + 7) vs plan's 23 expected — useSignedImageUrl Test 2 split into 3 (null, undefined, empty string) for defense-in-depth."
  - "TDD gate compliance: RED commits precede GREEN commits for all 3 hooks (verified in git log)."

# Metrics
duration: 38min
completed: 2026-07-15
tasks: 3 of 3
files: 6 created, 3 modified
---

# Phase 2 Plan 03: useMessages, useSendMessage, useSignedImageUrl — Summary

**One-liner:** Three TDD-shipped hooks — paginated Realtime-subscribed message feed with UUID dedup, optimistic RPC send with snapshot rollback, and shared signed-URL cache for the private chat-images bucket.

---

## What Was Built

### useMessages

**Canonical import:** `@/lib/hooks/useMessages`

**Exports:**
- `useMessages(groupId: string)` — `UseInfiniteQueryResult<MessagesInfiniteData, Error>`
- `Message` — composite type: `MessageRow & { group_members: Pick<...> | null; attachments: Pick<...>[]; _sendState?: 'sending' | 'sent' | 'failed' | 'queued' }`
- `MessagesInfiniteData` — `InfiniteData<Message[], string | undefined>`

**Key behaviors:**
- `useInfiniteQuery` with `ORDER BY created_at DESC, LIMIT 50` (newest-first for `inverted={true}` FlashList)
- `getPreviousPageParam`: returns `firstPage.at(-1)?.created_at` — the oldest item's timestamp is the cursor for loading older messages
- `enabled: Boolean(groupId)` — no fetch, no channel when groupId is empty
- Realtime `postgres_changes` subscription on `public.messages` filtered by `group_id=eq.{groupId}`
  - **INSERT**: dedup check `old.pages.flat().some(m => m.id === payload.new.id)` before prepending (Pitfall 3)
  - **UPDATE**: replaces message in-place while preserving `_sendState` from cache (T-02-03-06)
- Cleanup: `supabase.removeChannel(channel)` on unmount (T-02-03-05)

### useSendMessage

**Canonical import:** `@/lib/hooks/useSendMessage`

**Exports:**
- `useSendMessage(groupId: string)` — `UseMutationResult<string, Error, { id: string; body: string; attachmentIds?: string[] }, { snapshot: MessagesInfiniteData | undefined }>`

**vars shape:** `{ id: string, body: string, attachmentIds?: string[] }`

**UUID round-trip invariant (CHAT-04):**
1. Caller generates UUID client-side
2. `vars.id` written into optimistic bubble (`pages[0][0].id`)
3. `p_id: vars.id` passed to `send_message` RPC
4. Server stores it as `messages.id` PK
5. Realtime INSERT echo carries same UUID → `useMessages` INSERT handler deduplicates

**D-18 compliance:** Only `supabase.rpc('send_message', ...)` — never `supabase.from('messages').insert()`

**Send state transitions:**
- `onMutate` → `_sendState: 'sending'` (60% opacity bubble appears immediately)
- `onSuccess` → `_sendState: 'sent'`
- `onError` → rollback to snapshot → `_sendState: 'failed'` (red `!` icon, D-06)

### useSignedImageUrl

**Canonical import:** `@/lib/hooks/useSignedImageUrl`

**Exports:**
- `useSignedImageUrl(storagePath: string | null | undefined)` — `UseQueryResult<string | null, Error>`

**staleTime rationale:** 3300 * 1000ms (55 min) vs Supabase 3600s signed URL TTL. The 5-minute safety margin ensures no image bubble renders a URL that is about to expire. The shared cache key (`queryKeys.signedImageUrl(storagePath)`) means all N bubbles with the same path share one `createSignedUrl` call per hour (T-02-03-04 DoS mitigation).

**Private bucket:** Never calls `getPublicUrl()` — `chat-images` is private (D-11, Pitfall 10). Always `createSignedUrl(path, 3600)`.

---

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Stripped Supabase CLI upgrade message from database.types.ts**
- **Found during:** Final `npx tsc --noEmit` run
- **Issue:** `types/database.types.ts` had the Supabase CLI version upgrade notice appended after the `as const` block, making the file invalid TypeScript. This caused `npx tsc --noEmit` to fail with ~20 TS1434 errors. Pre-existing issue from Plan 02-01 type generation.
- **Fix:** Removed the two trailing lines (CLI output from `supabase gen types typescript`)
- **Files modified:** `types/database.types.ts`
- **Commit:** `0bb21d1`

**2. [Rule 1 - Bug] Test mock type incompatibility (as never casts)**
- **Found during:** `npx tsc --noEmit` after database.types.ts fix
- **Issue:** `mockRpc` and `mockCreateSignedUrl` variables typed from their first assignment; re-assigning in error tests with `{ data: null, error: ... }` was incompatible with the initial `{ data: string, error: null }` type. TS2322 errors.
- **Fix:** Added `as never` casts to error test mock re-assignments (standard Jest mock typing pattern)
- **Files modified:** `lib/hooks/useSendMessage.test.ts`, `lib/hooks/useSignedImageUrl.test.ts`
- **Commit:** `0bb21d1`

**3. [Minor] Test count: 25 instead of 23**
- **Found during:** Task 3 test writing
- **Issue:** Plan spec's Test 2 for useSignedImageUrl ("disabled for null/undefined/empty") was written as 3 separate tests (one each for null, undefined, and empty string) rather than a single test. This provides better diagnostic precision.
- **Fix:** No fix needed — more tests is better; all pass.

---

## TDD Gate Compliance

| Gate | Hook | RED commit | GREEN commit |
|------|------|-----------|-------------|
| RED | useMessages | `88ed656` | — |
| GREEN | useMessages | — | `a288fb5` |
| RED | useSendMessage | `114960a` | — |
| GREEN | useSendMessage | — | `fb8cbd4` |
| RED | useSignedImageUrl | `e946355` | — |
| GREEN | useSignedImageUrl | — | `e69863a` |

All three hooks followed the RED → GREEN commit sequence. REFACTOR was not needed (code was clean from the initial GREEN pass).

---

## Test Coverage Summary

| Hook | Tests | Behaviors Covered |
|------|-------|-------------------|
| useMessages | 10 | Query shape, disabled, cursor, channel lifecycle (subscribe/unsubscribe), INSERT dedup (Pitfall 3), INSERT new, UPDATE in-place, UPDATE no-op, no-channel-when-disabled |
| useSendMessage | 8 | RPC call args, optimistic bubble, snapshot capture, onSuccess upgrade, onError rollback+failed, cancelQueries, attachmentIds, UUID round-trip (CHAT-04) |
| useSignedImageUrl | 7 | Storage call shape + TTL, disabled for null/undefined/empty, shared cache dedup (staleTime), queryKey, error state |
| **Total** | **25** | All plan-required behaviors covered |

---

## Threat Model Coverage

| Threat ID | Status |
|-----------|--------|
| T-02-03-01 (spoofing via optimistic bubble) | Mitigated: optimistic values overwritten by Realtime UPDATE echo; UUID round-trip validated in Test 8 |
| T-02-03-02 (tampering via Realtime) | Accepted: RLS enforced server-side before broadcast |
| T-02-03-03 (signed URL info disclosure) | Mitigated: 1h TTL, in-memory cache only, per-object scope |
| T-02-03-04 (DoS via Storage storm) | Mitigated: staleTime 3300s + shared queryKey reduces N-calls to 1/hour |
| T-02-03-05 (memory leak on unmount) | Mitigated: removeChannel in useEffect cleanup, tested via Test 5 |
| T-02-03-06 (tampering: stale UPDATE overwrites failed bubble) | Mitigated: `{...payload.new, _sendState: m._sendState}` in UPDATE callback |

---

## Known Stubs

None. All three hooks connect to real Supabase infrastructure (via mocked supabase client in tests). No hardcoded data or placeholder values in hook implementations.

## Threat Flags

None. No new network endpoints, auth paths, file access patterns, or schema changes introduced by this plan. All access goes through the existing Supabase RPC / Realtime / Storage interfaces established in Plan 01.
