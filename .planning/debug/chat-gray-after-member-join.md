---
slug: chat-gray-after-member-join
status: resolved
trigger: |
  Chat regression: Jishnu's own messages render as OTHER (gray, left-aligned) in his own view after a second member (Vivaswanth) joined the group via invite link during Test 3 setup. Browser 2 (Vivaswanth's incognito session on same origin) renders correctly — Vivaswanth's own message is right-aligned blue, Jishnu's messages are correctly on the left. Only Jishnu's view is broken.

  Details from [Image #32]:
  - Browser 1: localhost:8081/groups/d8fe067f-a536-4a74-b23a-b42a9a4aac1f/chat, iPhone 14 Pro Max viewport, Jishnu's session
  - All messages shown as OTHER (gray, left-aligned) with sender labels ("J Jishnu" and "V Vivaswanth")
  - Jishnu's messages from prior days now render on the LEFT (should be right, they're his own)
  - Vivaswanth's message "I am good. How are you" also on LEFT (correct — Vivaswanth is other from Jishnu's POV)
  - Previously worked correctly after commit 0fe69c6 fix; broke after Vivaswanth joined

created: 2026-07-19T06:00:00Z
updated: 2026-07-19T08:00:00Z
phase: 02-real-time-chat-substrate
surfaced_by: Phase 2 UAT Test 3 setup — second user joined group via invite, own-messages regression appeared in first user's view
---

# Debug Session: chat-gray-after-member-join

## Symptoms

See trigger above.

## Current Focus

RESOLVED — see Resolution below.

## Evidence

- timestamp: 2026-07-19T07:00:00Z
  type: code-trace
  finding: |
    queryKeys.currentGroupMember(groupId) produced ['chatterbucks','currentGroupMember',groupId]
    — no userId segment. The QueryClient is a module-scope singleton in app/_layout.tsx
    (const queryClient = new QueryClient(...)) that persists for the entire browser session,
    including across sign-out/sign-in cycles.

- timestamp: 2026-07-19T07:05:00Z
  type: code-trace
  finding: |
    useCurrentGroupMember had staleTime: 5 * 60 * 1000 (5 min). With no userId in the queryKey,
    if a second user (Vivaswanth) signed in on the same browser (not incognito), their
    useCurrentGroupMember queryFn ran and wrote 'gm-vivaswanth' to key
    ['chatterbucks','currentGroupMember',groupId]. When Jishnu re-signed-in, the 5-minute
    staleTime had not elapsed, so the hook returned the stale 'gm-vivaswanth' without refetch.
    All of Jishnu's server-persisted messages (member_id='gm-jishnu') failed the isOwn equality
    check against 'gm-vivaswanth' and rendered as gray/left-aligned (other style).

- timestamp: 2026-07-19T07:10:00Z
  type: code-trace
  finding: |
    No mutation in the codebase explicitly invalidates queryKeys.currentGroupMember(groupId).
    No Realtime subscription on group_members table. The only Realtime channel watches messages.
    useJoinGroup.onSuccess and useClaimPlaceholder.onSuccess only invalidate groups() and
    groupMembers(groupId) — not currentGroupMember. So the stale contaminated entry persisted
    until either staleTime elapsed + window focus, or a page reload.

- timestamp: 2026-07-19T07:15:00Z
  type: confirmed-root-cause
  finding: |
    QueryClient singleton + non-user-scoped queryKey + 5-min staleTime = cross-user cache
    contamination. Second root cause: no queryClient.clear() on SIGNED_OUT means stale data
    from any previous user's session can bleed into the next user's session during the staleTime
    window.

## Eliminated

- Hypothesis B (queryKey collision between separate browser contexts / incognito): eliminated.
  Incognito has isolated localStorage and a separate JS runtime. No shared in-memory QueryClient.
- Hypothesis C (Realtime INSERT on group_members stomped currentGroupMember cache): eliminated.
  No Realtime subscription on group_members exists anywhere in the codebase.
- Hypothesis D (isOwn check regression in 0fe69c6/e00f292/0432c30): eliminated.
  The isOwn logic in renderItem is correct — the bug was in the value of currentMemberId, not
  in how it was compared.
- RLS returning wrong row: eliminated. The DB query filters by user_id explicitly and RLS
  further scopes to the caller's groups. The query is correct.

## Resolution

- root_cause: |
    The queryKey for useCurrentGroupMember was group-scoped but not user-scoped
    (['chatterbucks','currentGroupMember',groupId]). The module-scope singleton QueryClient
    in app/_layout.tsx persists across sign-out/sign-in cycles within the same browser session.
    When a second user (Vivaswanth) logged in to test the join flow on the same browser,
    his useCurrentGroupMember queryFn wrote 'gm-vivaswanth' to the shared cache key.
    When Jishnu re-logged-in, the 5-minute staleTime kept the contaminated 'gm-vivaswanth'
    value cached. All of Jishnu's messages (member_id='gm-jishnu') compared unequal to
    currentMemberId ('gm-vivaswanth') and rendered as gray/other.
- fix: |
    1. Added userId to queryKey: currentGroupMember(groupId, userId) →
       ['chatterbucks','currentGroupMember',groupId,userId]. Each user now gets an isolated
       cache slot — cross-user contamination is structurally impossible.
    2. Added queryClient.clear() on SIGNED_OUT in initAuthStateListener (lib/auth.ts).
       Ensures the next user always starts with a completely clean cache.
    3. useCurrentGroupMember now reads userId from useAuthStore (synchronous, no network call)
       and gates the query on Boolean(userId) so no empty-userId entries are written before
       auth hydrates.
    4. Six regression tests added: Test 16 (chat.test.tsx) for the two-member scenario,
       plus userId-scoping and disabled-when-no-userId tests in useCurrentGroupMember.test.ts
       and queryKeys.test.ts.
- commit: 9993a34
- verification: npm run typecheck=0, npm run lint=0, npm test=476 passed (470+6)
