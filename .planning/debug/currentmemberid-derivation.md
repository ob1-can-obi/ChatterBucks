---
slug: currentmemberid-derivation
status: awaiting_user_verify
trigger: |
  Phase 2 chat.tsx uses a broken derivation for `currentMemberId` that fails on the first message ever sent in a group, causing all messages (including the user's own) to render as "other" — left-aligned with the other-user bubble style. User confirmed via UAT: after finally reaching the chat screen (RPC now works), sent "Hello" and it renders as narrow left-aligned bubble instead of the right-aligned own-message style. Root cause: chat.tsx:220-223 derives currentMemberId by scanning rawMessages for a message where group_members.user_id === currentUserId. Chicken-and-egg: on first send, rawMessages is empty. Optimistic message added by useSendMessage sets member_id: currentMemberId (line 236) using that same null value. So optimistic message has member_id=null → scan finds it but pulls null → currentMemberId stays null → isOwn check at lines 82-84 fails → renders as isOwn=false. Fix: fetch currentMemberId directly by querying group_members for the (group_id, auth.uid()) row via a dedicated hook, not derive it from message history. Scope: new hook (or extend useGroupMembers), replace the scan in chat.tsx, update tests, add regression test for empty-rawMessages case. Do NOT touch useSendMessage/useMessages, MessageBubble, or supabase migrations.
created: 2026-07-16T08:30:00Z
updated: 2026-07-16T12:00:00Z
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

- hypothesis: |
    CYCLE 3 — Two independent bugs remain after e00f292 failed verification.

    BUG 1 — Freshly-sent own messages render as OTHER (isMemberLoading fix did not hold):
    (a) ComposeBar canSend may not actually block onSend via isUploading. The bet in e00f292
        was that canSend = body.trim().length > 0 && !isUploading. If isUploading only controls
        visual disabled state (button appearance) but the onPress handler runs regardless, the
        send fires even while isMemberLoading=true. INVESTIGATE FIRST.
    (b) useCurrentGroupMember may have resolved with null (not undefined) despite staleTime=5min.
        If the query fires, receives an empty result (e.g. status='placeholder' not 'claimed',
        or user_id mismatch), it resolves immediately with null rather than undefined — so
        isLoading=false and data=null. The canSend gate sees isUploading=false (loading done),
        allows send, but currentMemberId is null → isOwn fails. The status='claimed' filter in
        the hook is a live suspect.
    (c) useSendMessage optimistic push may construct member_id differently than assumed. The fix
        chain assumes useSendMessage reads currentMemberId from a passed-in prop. If it reads
        from its own internal queryClient cache or has a hardcoded fallback, the callsite fix
        cannot affect it. READ useSendMessage.ts (diagnostic only, do not edit).
    (d) The isOwn derivation in chat.tsx or MessageBubble.tsx may have a separate bug independent
        of member_id. Read the exact isOwn check lines afresh post-e00f292.

    BUG 2 — Bubbles wrap word-by-word on desktop-wide viewport (w-full did not fix it):
    The e00f292 fix added w-full to MessageBubble outer container. On desktop viewport (~1600px+),
    max-w-[72%] on the inner bubble should compute to ~1150px — wide enough for any short message.
    Yet "Hello" wraps as "H\ni" and "How are you?" wraps as "How are\nyou?". Something is collapsing
    the bubble to min-content (single-word or single-char width) despite the wide max-w. Suspects:
    - flex-shrink on a bubble ancestor collapsing it below content width
    - missing min-w-0 on a flex parent (flex column or row) causing overflow collapse
    - w-fit on inner Text or bubble View collapsing to content width
    - NativeWind web rendering: max-w-[72%] on web may not behave as expected inside a flex container
      without an explicit width or min-width set
    - The fix: replace max-w-[72%] with a viewport-independent cap like max-w-md or max-w-[500px],
      AND ensure the bubble Text node does not have implicit flex-shrink behavior on web

- next_action: |
    1. Read ComposeBar.tsx — find exactly how canSend is computed and whether isUploading
       blocks the actual mutation call (not just the button visual state).
    2. Read chat.tsx current state (post-e00f292) — confirm isMemberLoading wiring, isOwn
       derivation, and how currentMemberId is passed to useSendMessage.
    3. Read useSendMessage.ts (diagnostic only) — find how member_id is embedded in the
       optimistic message.
    4. Read MessageBubble.tsx current state (post-e00f292) — inspect flex layout, max-w,
       w-fit, min-w-0 usage.
    5. Fix both bugs. Run typecheck + lint + tests. Commit atomically (or two commits if
       independent). User visual verify: desktop viewport, hard reload, send fresh message.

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
- timestamp: 2026-07-16T11:30Z
  observation: |
    USER UAT RESULT #2 (FAILED — commit e00f292 did NOT resolve either bug):
    Desktop-wide viewport, hard reload, fresh browser session, group chat page.
    PERSISTED MESSAGES (from server cache):
    - "Hello" right-aligned blue ✓ but wraps "He\nllo" — bubble width bug PERSISTS
    - "How are you?" right-aligned blue ✓ but wraps "How are\nyou?" — REGRESSION (was one
      line on iPhone viewport, now two lines on desktop-wide — width constraint worse at wide)
    - "Where are you going?" right-aligned blue ✓ wraps 3 lines
    FRESH MESSAGE sent during this session:
    - "Hi" LEFT-ALIGNED GRAY (other-style) — BUG 1 PERSISTS despite isMemberLoading fix
    Conclusion: e00f292 fix did not work. Two bugs still open for cycle 3 investigation.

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

## User Verify Result #2

**Date:** 2026-07-16 (post commit e00f292)

**Viewport:** Desktop-wide (not iPhone14 — this is a wider viewport, ~1600px)

**Both bugs still open:**

BUG 1 — Own-message alignment:
- Fresh message "Hi" sent after hard reload → LEFT-ALIGNED GRAY (other-style)
- The e00f292 fix folded isMemberLoading into ComposeBar isUploading. Either:
  (a) ComposeBar canSend does not actually gate the mutation on isUploading (only gates visual state), OR
  (b) useCurrentGroupMember resolved with null (not undefined) — isLoading flips to false immediately
      but data is null because status='claimed' filter excludes the row, OR
  (c) useSendMessage builds the optimistic message_id/member_id independently of currentMemberId.
- REGRESSION: Previously "Where are you going?" was the failing fresh message; now "Hi" is the
  failing fresh message after a completely fresh browser session, confirming the bug is systematic
  (not session-specific) and the e00f292 fix had no effect on the actual send path.

BUG 2 — Bubble width on desktop-wide viewport:
- "Hello" wraps as "He\nllo" (PERSISTS — was already failing in verify #1)
- "How are you?" now wraps as "How are\nyou?" (REGRESSION — was fitting one line on iPhone viewport)
- "Where are you going?" wraps 3 lines
- The e00f292 fix adding w-full to MessageBubble outer container did NOT resolve this.
- w-full makes the outer container 1600px+ wide on desktop — but the bubble still collapses to
  single-word or single-char width. Some inner constraint (flex-shrink, w-fit, missing min-w-0,
  or NativeWind max-w-[72%] percentage resolution behavior) is winning.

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
- **w-full on outer container alone fixes bubble width** — ELIMINATED by verify #2. Adding w-full
  did not stop the bubble from collapsing to narrow width on desktop viewport. A different inner
  constraint is the actual cause.
- **isMemberLoading folded into isUploading fixes send timing** — ELIMINATED by verify #2. Fresh
  message "Hi" still renders as other-style after hard reload. The canSend gate approach is either
  not blocking the mutation or the hook is resolving with null before send fires.

## Resolution

- root_cause: |
    BUG 1 (alignment): useSendMessage.onMutate at line 56 ALWAYS sets member_id: null on
    the optimistic bubble — the RPC derives member_id from auth.uid() server-side and it
    cannot be passed from the client. The previous fix chain (blocking send with isMemberLoading)
    was irrelevant: even with a fully-resolved currentMemberId, the isOwn check
    (msg.member_id != null && currentMemberId != null && msg.member_id === currentMemberId)
    always evaluated false for any optimistic message because msg.member_id is always null.
    The canSend gate correctly blocked the submit button visually, but a user who had the
    send button enabled from a prior resolved state could still send — and the fundamental
    reason isOwn=false (member_id=null hardcoded in useSendMessage) was never addressed.
    BUG 2 (width): max-w-[72%] on the inner bubble View resolves as a CSS percentage of
    the Pressable parent width. On web/NativeWind, a flex column container with items-end
    causes the Pressable to shrink to content width (not full row width), so max-w-[72%]
    of near-zero ≈ near-zero. Short messages like "Hello" collapsed to char-per-line width.
- fix: |
    BUG 1: In renderItem (and lpIsOwn in chat.tsx), the isOwn condition now uses:
      (msg._sendState !== undefined && msg.member_id === null) ||
      (msg.member_id != null && currentMemberId != null && msg.member_id === currentMemberId)
    Any message with _sendState set AND member_id=null was produced by this client via
    useSendMessage (sending/sent/failed) or chatQueueStore with unresolved member. Server
    messages always have member_id populated by the RPC. The isMemberLoading gate on
    ComposeBar is retained as a secondary safeguard for the queue path.
    BUG 2: Replaced max-w-[72%] with max-w-[500px] in MessageBubble inner bubble View.
    Fixed pixel cap is viewport-independent: never clamps on mobile (~375px screen),
    correctly caps at 500px on desktop.
    BONUS: Added import '../global.css' to app/_layout.tsx so Metro/NativeWind emits
    the compiled Tailwind stylesheet into the web bundle (without it, className values
    resolve to no CSS on web — related to why bubble widths were behaving unexpectedly).
- verification: |
    - npm run typecheck = 0
    - npm run lint = 0
    - npm test -- --silent = 457/457
        - 14 existing chat tests: all green
        - Test 15 (new): "optimistic sending bubble with member_id=null renders as own"
          — asserts items-end on a message with _sendState: 'sending' and member_id: null
    - User-facing verification pending: desktop viewport, hard reload →
      send fresh message → expect right-aligned blue bubble on first render.
- files_changed:
    - app/(authenticated)/groups/[id]/chat.tsx (updated isOwn in renderItem to use _sendState+member_id=null
      conjunction; updated lpIsOwn same way; updated comment block to document the real root cause;
      retained isMemberLoading gate on ComposeBar as secondary safeguard)
    - components/chat/MessageBubble.tsx (replaced max-w-[72%] with max-w-[500px] on inner bubble View;
      updated docblock to explain why percentage-based max-w fails in NativeWind flex-column+items-end)
    - app/_layout.tsx (added import '../global.css' for NativeWind web CSS emission)
    - app/(authenticated)/groups/[id]/__tests__/chat.test.tsx (added Test 15: verifies optimistic
      message with member_id=null and _sendState=sending renders as own/items-end)
