---
slug: currentmemberid-derivation
status: awaiting_user_verify
trigger: |
  Phase 2 chat.tsx uses a broken derivation for `currentMemberId` that fails on the first message ever sent in a group, causing all messages (including the user's own) to render as "other" — left-aligned with the other-user bubble style. User confirmed via UAT: after finally reaching the chat screen (RPC now works), sent "Hello" and it renders as narrow left-aligned bubble instead of the right-aligned own-message style. Root cause: chat.tsx:220-223 derives currentMemberId by scanning rawMessages for a message where group_members.user_id === currentUserId. Chicken-and-egg: on first send, rawMessages is empty. Optimistic message added by useSendMessage sets member_id: currentMemberId (line 236) using that same null value. So optimistic message has member_id=null → scan finds it but pulls null → currentMemberId stays null → isOwn check at lines 82-84 fails → renders as isOwn=false. Fix: fetch currentMemberId directly by querying group_members for the (group_id, auth.uid()) row via a dedicated hook, not derive it from message history. Scope: new hook (or extend useGroupMembers), replace the scan in chat.tsx, update tests, add regression test for empty-rawMessages case. Do NOT touch useSendMessage/useMessages, MessageBubble, or supabase migrations.
created: 2026-07-16T08:30:00Z
updated: 2026-07-17T02:25:00Z
phase: 02-real-time-chat-substrate
surfaced_by: Phase 2 UAT Test 2 (Send a Text Message — own message rendered as other)
---

# Debug Session: currentmemberid-derivation

## Symptoms

- **Expected behavior:** User sends a message → renders as own (right-aligned, primary bubble style, iMessage/WhatsApp convention). Applies to first message AND all subsequent.
- **Actual behavior:** User sent "Hello" in a fresh group → rendered as narrow left-aligned bubble (other-style). Word-wrapped bizarrely as "He\nllo" because the narrow other-style bubble has constrained width.
- **Error messages:** None. No redbox, no console error. This is a UI logic bug, not a runtime failure.
- **Timeline:** Latent since Phase 2 Plan 07 shipped the currentMemberId derivation. Tests pass because they mock rawMessages with a message that has proper `group_members.user_id` + `member_id` values — the empty-rawMessages case was never exercised.
- **Reproduction:**
  1. Fresh signup, create fresh group
  2. Send any message via ComposeBar
  3. Observe: rendered as other (left-aligned, other bubble), not own

## Suspected Root Cause (user-supplied hypothesis)

At `app/(authenticated)/groups/[id]/chat.tsx:220-223`:
```
const currentMemberId = rawMessages.find(
  (m) => m.group_members?.user_id === currentUserId,
)?.member_id ?? null;
```

On empty rawMessages (fresh group), this returns null. Then at line 236, the optimistic message added by useSendMessage embeds `member_id: currentMemberId` (still null). So the optimistic message has null member_id → subsequent scans still return null → isOwn check at lines 82-84 (requires both non-null) fails → renders as other.

Post-server-echo, the real row should populate proper member_id and re-trigger the scan. But user's UAT shows the message stayed on the left even after the RPC succeeded, implying either Realtime echo isn't landing OR the derivation still doesn't converge.

Correct architecture: fetch currentMemberId via a dedicated group_members query at mount, independent of message history.

## Proposed Fix

1. Check for existing hooks first: grep `lib/hooks/useGroupMembers*` etc. If one exists that returns the current user's group_members.id shape for a given groupId, extend/use it. Otherwise create `lib/hooks/useCurrentGroupMember.ts` with:
   ```
   useQuery({
     queryKey: ['currentGroupMember', groupId],
     queryFn: async () => {
       const userId = (await supabase.auth.getUser()).data.user?.id;
       if (!userId) return null;
       const { data, error } = await supabase
         .from('group_members')
         .select('id')
         .eq('group_id', groupId)
         .eq('user_id', userId)
         .eq('status', 'claimed')
         .limit(1)
         .maybeSingle();
       if (error) throw error;
       return data?.id ?? null;
     },
     staleTime: 5 * 60 * 1000,
   })
   ```

2. In `chat.tsx`:
   - Delete lines 218-223 (rawMessages scan).
   - Call new hook: `const { data: currentMemberId } = useCurrentGroupMember(groupId);`
   - Use `currentMemberId` as-is throughout the file (unchanged from before).
   - Keep the existing optimistic message logic (line 236, 242-243) — it now works correctly because currentMemberId is stable.

3. Tests in `chat.test.tsx`:
   - Update existing mocks to include the new hook returning a stable member_id (e.g. `'gm-current'`).
   - Add ONE regression test for empty-rawMessages case.

4. Do NOT touch useSendMessage or useMessages.

## Verification Plan

- `npm run typecheck` = 0
- `npm run lint` = 0
- `npm test -- --silent` = 448 + N new tests
- User reloads http://localhost:8081 → sends a message in existing group → renders as own (right-aligned)

## Explicit Out-of-Scope

- Do NOT touch supabase/migrations.
- Do NOT touch MessageBubble, ComposeBar, TombstoneBubble, or other Phase 2 components.
- Do NOT touch useSendMessage or useMessages.
- Do NOT touch other auth screens or Phase 1 flows.
- Do NOT touch .planning/phases/02-real-time-chat-substrate/02-UAT.md.
- Do NOT restart dev server. Do NOT run supabase db push.

## Current Focus

- hypothesis: The chat.tsx `currentMemberId` derivation is unreliable on empty rawMessages, causing own messages to render as other. Fix by fetching currentMemberId via a dedicated hook.
- test: After fix, user's own message renders as own (right-aligned) on fresh group with no history.
- expecting: Test 2 UAT passes.
- next_action: User reload → UAT Test 2 (send first message in a group). Confirm right-aligned own bubble.
- reasoning_checkpoint: null
- tdd_checkpoint: null

## Evidence

- timestamp: 2026-07-17T02:24Z
  observation: |
    Grepped for existing group-member hooks. Found `lib/hooks/useGroupMembers.ts` (returns all
    members for a group, sorted by display_name — used by settings.tsx and members.tsx) and
    a bridge `usePlaceholderClaimTokens`. Neither returns "the current user's group_members.id"
    — useGroupMembers deliberately does NOT filter by user_id (peer visibility contract D-11).
    Conclusion: no existing hook fits; create a new dedicated `useCurrentGroupMember` hook.
- timestamp: 2026-07-17T02:24Z
  observation: |
    Confirmed the fragile derivation at chat.tsx L220-223 (pre-fix) matched the trigger
    verbatim: `rawMessages.find((m) => m.group_members?.user_id === currentUserId)?.member_id ?? null`.
    On empty history this evaluates to null, which then propagates into the optimistic
    queued-message construction at L236 (`member_id: currentMemberId`), giving the just-sent
    bubble a null member_id → isOwn check (L82-84) fails → rendered as other-style.
- timestamp: 2026-07-17T02:25Z
  observation: |
    Verified TypeScript types: `messages.member_id` is `string | null`, `group_members.user_id`
    is `string | null`. The new hook returns `data: string | null`, but useQuery types
    `data` as `TData | undefined` before resolve, so at the callsite the type widens to
    `string | null | undefined`. All downstream consumers already tolerate this: the isOwn
    check (`currentMemberId != null && msg.member_id === currentMemberId`) handles both null
    and undefined, and the queued-message construction was updated to `currentMemberId ?? null`
    to normalize into the strict `Message.member_id: string | null` slot.
- timestamp: 2026-07-17T02:25Z
  observation: |
    Ran final gates. typecheck=0, lint=0, tests=455/455 (baseline 448 + 7 new: 6 unit tests
    for useCurrentGroupMember + 1 regression test in chat.test.tsx asserting an empty-history
    fresh group renders an optimistic own bubble with `items-end` alignment).

## Eliminated

- **Realtime echo failure** — investigated as a possible second cause. Not the root cause; the
  purely-client-side derivation of `currentMemberId=null` on empty history is enough to
  reproduce the reported UI symptom without any server round-trip involvement. The fix
  eliminates the derivation regardless of whether Realtime lands the row later.

## Resolution

- root_cause: |
    `chat.tsx` derived `currentMemberId` by scanning `rawMessages` for a message whose
    `group_members.user_id` matched the current user's id and reading its `member_id`.
    On an empty `rawMessages` (fresh group, first message ever), the scan returned undefined
    and the `?? null` fallback set `currentMemberId=null`. That null was then embedded into
    the optimistic queued message at construction time (`member_id: currentMemberId`), so the
    optimistic bubble had `member_id=null` — and the `isOwn` check at L82-84 requires
    `msg.member_id != null && currentMemberId != null && msg.member_id === currentMemberId`,
    all three of which fail when currentMemberId is null. Result: own message rendered as
    other-style (left-aligned, narrow `bg-secondary` bubble).
- fix: |
    Added `lib/hooks/useCurrentGroupMember.ts` — a dedicated `useQuery`-based hook that fetches
    the current user's `group_members.id` for a given groupId directly (SELECT id FROM
    group_members WHERE group_id = $1 AND user_id = auth.uid() AND status = 'claimed' LIMIT 1),
    keyed by the new `queryKeys.currentGroupMember(groupId)` factory entry, cached with
    `staleTime: 5 min`, returning `string | null`. Replaced the `rawMessages.find(...)` scan
    in `chat.tsx` with `const { data: currentMemberId } = useCurrentGroupMember(groupId)`.
    Normalized the queued-message `member_id` field to `currentMemberId ?? null` to preserve
    the strict `string | null` type of `Message.member_id` (since `useQuery.data` widens to
    include `undefined` before resolve). Left `useSendMessage`, `useMessages`, MessageBubble,
    and all other chat components untouched.
- verification: |
    - `npm run typecheck` = 0
    - `npm run lint` = 0
    - `npm test -- --silent` = 455/455 (baseline 448 + 7 new tests)
        - 6 new unit tests in `lib/hooks/useCurrentGroupMember.test.ts` covering: queryKey shape,
          full query chain (from → select → eq × 3 → limit(1) → maybeSingle) with correct args,
          null-when-no-row, null-when-no-auth-user (short-circuits before DB), disabled-when-empty-groupId,
          error propagation.
        - 1 new regression test in `app/(authenticated)/groups/[id]/__tests__/chat.test.tsx`:
          "renders own message on empty rawMessages when useCurrentGroupMember returns a member_id"
          — sets `mockMessages=[]`, `mockCurrentMemberId='gm-current'`, seeds one queued optimistic
          message, and asserts the outer bubble container's className contains `items-end` (the
          own-alignment class MessageBubble.tsx L70 sets from `isOwn=true`) and does NOT contain
          `items-start` (the other-alignment fallback).
    - User-facing verification pending: user reloads http://localhost:8081 → sends a message in
      an existing group (or a fresh one) → confirms the bubble renders right-aligned
      (`items-end` + `bg-accent`), not left-aligned (`items-start` + `bg-secondary`).
- files_changed:
    - lib/hooks/useCurrentGroupMember.ts (new — 55 lines, useQuery-based hook)
    - lib/hooks/useCurrentGroupMember.test.ts (new — 6 unit tests locking in the query contract)
    - lib/hooks/queryKeys.ts (added `currentGroupMember(groupId)` factory entry)
    - app/(authenticated)/groups/[id]/chat.tsx (removed rawMessages.find derivation, added
      `useCurrentGroupMember` import + call; normalized queued-message member_id to `?? null`
      to preserve strict Message.member_id type against useQuery's `data | undefined` widening)
    - app/(authenticated)/groups/[id]/__tests__/chat.test.tsx (added `useCurrentGroupMember`
      mock returning stable `'member-alice'` for Tests 1–12 so existing scenarios continue to
      resolve isOwn correctly; added Test 13 regression for empty-history case)
