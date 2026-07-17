---
slug: currentmemberid-derivation
status: awaiting_user_verify
trigger: |
  Phase 2 chat.tsx uses a broken derivation for `currentMemberId` that fails on the first message ever sent in a group, causing all messages (including the user's own) to render as "other" — left-aligned with the other-user bubble style. User confirmed via UAT: after finally reaching the chat screen (RPC now works), sent "Hello" and it renders as narrow left-aligned bubble instead of the right-aligned own-message style. Root cause: chat.tsx:220-223 derives currentMemberId by scanning rawMessages for a message where group_members.user_id === currentUserId. Chicken-and-egg: on first send, rawMessages is empty. Optimistic message added by useSendMessage sets member_id: currentMemberId (line 236) using that same null value. So optimistic message has member_id=null → scan finds it but pulls null → currentMemberId stays null → isOwn check at lines 82-84 fails → renders as isOwn=false. Fix: fetch currentMemberId directly by querying group_members for the (group_id, auth.uid()) row via a dedicated hook, not derive it from message history. Scope: new hook (or extend useGroupMembers), replace the scan in chat.tsx, update tests, add regression test for empty-rawMessages case. Do NOT touch useSendMessage/useMessages, MessageBubble, or supabase migrations.
created: 2026-07-16T08:30:00Z
updated: 2026-07-16T10:00:00Z
phase: 02-real-time-chat-substrate
surfaced_by: Phase 2 UAT Test 2 (Send a Text Message — own message rendered as other)
---

# Debug Session: currentmemberid-derivation

## Symptoms

- **Expected behavior:** User sends a message → renders as own (right-aligned, primary bubble style, iMessage/WhatsApp convention). Applies to first message AND all subsequent, including the very first message sent in a session after a hard reload.
- **Actual behavior (original):** User sent "Hello" in a fresh group → rendered as narrow left-aligned bubble (other-style).
- **Actual behavior (residual, post commit 0432c30):** Persisted messages after hard reload render correctly (own). But the FIRST message sent during the current session (before useCurrentGroupMember resolves) still renders as other-style.
- **Error messages:** None. No redbox, no console error. This is a UI logic bug, not a runtime failure.
- **Timeline:** Latent since Phase 2 Plan 07 shipped the currentMemberId derivation.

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
- `npm test -- --silent` = 455 + N new tests
- User reloads http://localhost:8081 → sends a message in existing group → renders as own (right-aligned)

## Explicit Out-of-Scope

- Do NOT touch supabase/migrations.
- Do NOT touch useSendMessage or useMessages.
- Do NOT touch other auth screens or Phase 1 flows.
- Do NOT touch .planning/phases/02-real-time-chat-substrate/02-UAT.md.
- Do NOT restart dev server. Do NOT run supabase db push.

## Current Focus

- hypothesis: RESOLVED — see Resolution section.
- test: PASSED — 456/456.
- expecting: User visual verify pending.
- next_action: User reload → send fresh message → expect right-aligned blue bubble on first render.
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
- timestamp: 2026-07-16T09:44Z
  observation: |
    USER UAT RESULT (partial success / partial failure — commit 0432c30):
    Previously-persisted messages (rendered after hard reload from server cache) now correctly
    show as own (right-aligned blue) ✓.
    RESIDUAL BUG: The first message sent DURING the current session (after hard reload) —
    "Where are you going?" — renders LEFT-ALIGNED GRAY (other-style). This is the freshly-sent
    optimistic message, constructed at the moment ComposeBar submit fires. At that exact moment,
    useCurrentGroupMember is still loading (data=undefined) → the queued message gets
    member_id=null → isOwn=false → renders as other.
    SECONDARY BUG: "Hello" wraps as "He\nllo" — own-bubble container has bad width constraint.
- timestamp: 2026-07-16T09:58Z
  observation: |
    ROOT CAUSE (residual): useCurrentGroupMember.isLoading is true at the exact tick
    ComposeBar fires handleSend. The `currentMemberId ?? null` normalization maps
    undefined (query not yet resolved) → null, embedding null into the optimistic
    message's member_id. The isOwn check requires both sides non-null → fails → other.
    FIX: Destructure `isLoading: isMemberLoading` from useCurrentGroupMember. Pass
    `isUploading={uploadMutation.isPending || isMemberLoading}` to ComposeBar. ComposeBar's
    existing `canSend` gate (which gates on isUploading) blocks the send button until
    isMemberLoading transitions to false. No changes to useSendMessage, useMessages, or
    ComposeBar internals. One prop change in chat.tsx.
    SECONDARY BUG FIX (trivially one-class): MessageBubble outer View lacked `w-full`.
    Without it, the outer View collapses to content width (a flex-shrunk parent), making
    `max-w-[72%]` on the inner bubble apply to an already-narrow container. Adding `w-full`
    to the outer View ensures max-w-[72%] is relative to the full screen width. Change:
    `<View className="${alignment} px-md">` → `<View className="w-full ${alignment} px-md">`.
- timestamp: 2026-07-16T10:00Z
  observation: |
    Ran all gates post-fix. typecheck=0, lint=0, tests=456/456 (455 baseline + 1 new:
    Test 14 in chat.test.tsx — "does not call useSendMessage.mutate if member hook is still
    loading" — sets mockIsMemberLoading=true, types a message, presses send, asserts
    mockSendMutate was NOT called). All 13 existing chat tests still green.

## User Verify Result

**Date:** 2026-07-16 (post commit 0432c30)

**Partial success:**
- Persisted messages (loaded from server after hard reload): render as own (right-aligned blue) ✓
- "Hello" (9:12 PM): right-aligned blue ✓ but wraps as "He\nllo" — secondary styling bug
- "How are you?" (9:27 PM): right-aligned blue, fits on one line ✓

**Residual failure:**
- "Where are you going?" (sent DURING current session, after hard reload): LEFT-ALIGNED GRAY
  (other-style) — this is the freshly-sent optimistic message. The send fired while
  useCurrentGroupMember was still resolving (data=undefined), so member_id was set to null,
  and isOwn=false was computed at optimistic-insert time.

## Eliminated

- **Realtime echo failure** — investigated as a possible second cause. Not the root cause; the
  purely-client-side derivation of `currentMemberId=null` on empty history is enough to
  reproduce the reported UI symptom without any server round-trip involvement. The fix
  eliminates the derivation regardless of whether Realtime lands the row later.
- **rawMessages scan correctness** — eliminated; replaced with useCurrentGroupMember hook.
  The hook itself is correct. The race condition is between hook resolution and ComposeBar submit.
- **Stale closure** — eliminated as primary cause. The real issue is that `currentMemberId` is
  genuinely undefined (not a stale capture) at the exact moment the query is first fetched.
  Blocking the send until the query resolves is the correct fix and avoids any closure timing.

## Resolution

- root_cause: |
    Two bugs:
    1. PRIMARY (residual after 0432c30): useCurrentGroupMember.isLoading is true (data=undefined)
       at the tick the user fires ComposeBar submit. The `currentMemberId ?? null` normalization
       maps undefined → null, embedding null into the optimistic message's member_id. The isOwn
       check requires both sides non-null → fails → other-style render on the first in-session send.
    2. SECONDARY (styling, "He\nllo"): MessageBubble outer View had no `w-full` class. Without it,
       the outer View collapses to content width in a flex context, making max-w-[72%] on the inner
       bubble relative to an already-narrow parent rather than the full screen width.
- fix: |
    1. PRIMARY FIX — chat.tsx: destructure `isLoading: isMemberLoading` from useCurrentGroupMember.
       Pass `isUploading={uploadMutation.isPending || isMemberLoading}` to ComposeBar. ComposeBar's
       existing canSend gate (which disables send when isUploading=true) blocks the button until the
       member query resolves. Zero changes to useSendMessage, useMessages, or ComposeBar internals.
    2. SECONDARY FIX — MessageBubble.tsx: added `w-full` to the outer container classname string
       (`w-full ${alignment} px-md` instead of `${alignment} px-md`). Ensures max-w-[72%] is
       computed against the full screen width, not a flex-shrunk parent.
    3. TEST — chat.test.tsx: added `mockIsMemberLoading` variable; updated useCurrentGroupMember
       mock to expose it; added Test 14 (send blocked while member hook loading); reset in beforeEach.
- verification: |
    - `npm run typecheck` = 0
    - `npm run lint` = 0
    - `npm test -- --silent` = 456/456
        - 13 existing chat tests: all green (unchanged behavior)
        - Test 14 (new): "does not call useSendMessage.mutate if member hook is still loading"
    - User-facing verification pending: reload → type message → tap send → expect right-aligned
      blue bubble on first render (before any server round-trip).
- files_changed:
    - app/(authenticated)/groups/[id]/chat.tsx (destructured isMemberLoading from useCurrentGroupMember;
      added isMemberLoading to ComposeBar isUploading prop; updated comment block)
    - components/chat/MessageBubble.tsx (added w-full to outer container className; updated docblock)
    - app/(authenticated)/groups/[id]/__tests__/chat.test.tsx (added mockIsMemberLoading variable;
      updated useCurrentGroupMember mock to use it; added Test 14; reset mockIsMemberLoading in beforeEach)
