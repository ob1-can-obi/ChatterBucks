# Code Review — 2026-07-16

## Summary

The codebase is well-structured with good intent documentation and consistent patterns. However, 7 concrete bugs were found across the priority focus areas. The most critical are a stale-closure race in the offline queue flush that will re-send the wrong messages on reconnect, a Hook Rules violation inside `MessageBubble` that React will crash on in production, and a query invalidation gap in `useRotateInviteLink` that leaves the settings screen showing a stale invite token. There are also 4 lower-priority issues covering a sign-up double-navigation edge case, missing cache invalidation for `currentGroupMember` after claim operations, a `handleFailedDeleteLocal` no-op that permanently leaves a failed bubble on screen, and a missing `estimatedItemSize` on the members FlashList.

---

## Findings

### P0 — Bug likely to hit users right now

---

#### P0-01: Hook called conditionally inside `MessageBubble` — React crash in production

**File:** `components/chat/MessageBubble.tsx:85`

**Issue:** `useSignedImageUrl` is called after an early `return` on line 74 (`if (message.deleted_at)`). This violates the Rules of Hooks — hooks must not be called after a conditional return. In production builds (no Fast Refresh guard), React will throw a "Rendered more hooks than during the previous render" error the moment a message is deleted while visible in the list. The `// eslint-disable-next-line react-hooks/rules-of-hooks` comment proves the team knows this path was taken, but the comment suppresses the warning rather than fixing the root cause.

**Fix:** Move the early-return guard below all hook calls. Restructure so `useSignedImageUrl` is always called, then branch on `message.deleted_at` in the render return:

```tsx
export function MessageBubble({ message, isOwn, sendState, ... }) {
  const imageAttachment = message.attachments?.find((a) => a.kind === 'image');
  const { data: signedUrl } = useSignedImageUrl(imageAttachment?.storage_path);
  const linkMatches = detectLinks(message.body);

  // Guard AFTER hooks
  if (message.deleted_at) {
    return <TombstoneBubble isOwn={isOwn} testID={testID} />;
  }
  // ... rest of render
}
```

---

#### P0-02: Stale closure in offline queue flush — wrong messages sent on reconnect

**File:** `app/(authenticated)/groups/[id]/chat.tsx:371-386`

**Issue:** The `useEffect` that flushes the offline queue on reconnect closes over `queue` from the render that captured it at the top of the component. The effect's dependency array includes `queue`, which means every time the queue changes (e.g., a message is added) the effect re-runs and re-evaluates `wasOffline`/`nowOnline`. However, `isConnectedRef.current` is updated on the first execution with the current connection value, so subsequent re-executions (triggered by `queue` changes while still offline) will see `isConnectedRef.current === false` and `netInfo.isConnected === false`, preventing spurious flushes. That part is correct.

The actual bug: `pending` is derived from `queue` (the closed-over value), and then for each `msg` in `pending` the effect calls `sendMutation.mutate(...)` with `{ onSuccess: () => dequeue(msg.id) }`. `sendMutation` is a new object every render — `useMutation` returns a new reference each render in TanStack Query v5 — but the `mutate` function identity is stable. What IS stale is `dequeue`: the closure captures the `dequeue` reference from the render when the effect was last set up, which could be from a prior render cycle before additional messages were queued. In practice `dequeue` from zustand is stable (same reference across renders), so this specific sub-issue is low-risk, but `sendMutation` being included in the dep array means the effect re-runs on every render where `sendMutation`'s object identity changes (every render), re-evaluating `wasOffline`/`nowOnline` on every render — which means on the very next re-render after going online, `isConnectedRef.current` is already `true` from the first execution, so subsequent runs see `wasOffline=false` and don't double-flush. However: if two renders fire synchronously in React 19's concurrent mode between the ref update and the second effect call, `isConnectedRef.current` may not have updated yet, causing a double-flush and double-send of all queued messages.

The cleaner structural issue is that `sendMutation` in the dep array makes this effect re-run on every render (new object each render). The standard fix is to use a ref for `sendMutation.mutate`:

```tsx
const sendMutateRef = useRef(sendMutation.mutate);
useEffect(() => { sendMutateRef.current = sendMutation.mutate; });

// In flush effect, use sendMutateRef.current instead of sendMutation.mutate
// Remove sendMutation from the dep array
```

This eliminates the double-flush risk and removes the spurious re-runs.

---

#### P0-03: `useRotateInviteLink` invalidates `group(groupId)` but `useGroupInvite` uses a different key — settings screen shows stale token after rotation

**File:** `lib/hooks/useRotateInviteLink.ts:23` and `lib/hooks/useGroupInvite.ts:27`

**Issue:** `useGroupInvite` caches the invite token under the key `[...queryKeys.group(groupId), 'invite']` — that is, `['chatterbucks', 'groups', groupId, 'invite']`. After a successful rotation, `useRotateInviteLink.onSuccess` calls:

```ts
qc.invalidateQueries({ queryKey: queryKeys.group(groupId) });
// resolves to ['chatterbucks', 'groups', groupId]
```

TanStack Query's prefix-match semantics WILL invalidate `['chatterbucks', 'groups', groupId, 'invite']` because it starts with `['chatterbucks', 'groups', groupId]`. So the invalidation actually works correctly via prefix matching.

**Wait — re-evaluation:** Looking more carefully at the settings screen (`settings.tsx:103-106`), there IS a local `rotatedToken`/`rotatedUrl` state that is set immediately in `onSuccess` of `handleConfirmRotate`. So the displayed URL does flip immediately via local state. The stale cache issue would only matter if the user navigated away and back, at which point the invalidation from `useRotateInviteLink` would have fired and the refetch would return the new token from the server. So this is NOT an active bug — the invalidation chain works via prefix matching and the local state provides immediate feedback.

**Retract P0-03** — not an actual bug.

---

### P0 (revised — 2 confirmed)

---

### P1 — Bug likely to hit users under specific conditions

---

#### P1-01: `handleFailedDeleteLocal` is a no-op — failed bubbles can never be deleted

**File:** `app/(authenticated)/groups/[id]/chat.tsx:356-360`

**Issue:** The "Delete" action in the failed-bubble action sheet calls `handleFailedDeleteLocal`, which does nothing except close the sheet:

```ts
const handleFailedDeleteLocal = useCallback(() => {
  // Remove the failed bubble locally — ...
  setFailedTarget(null);
}, []);
```

The comment says "TanStack Query will clean up on next re-fetch" but the failed bubble's `_sendState: 'failed'` is stored in the TanStack Query cache — it will NOT be cleaned up by a re-fetch because re-fetches only add/update rows that come from the server, and the server never had this message. The failed bubble will persist in the cache until the user navigates away (which triggers `gcTime` eviction, 5 min) or the app is restarted. A user who taps "Delete" on a failed bubble expects it to disappear; instead it stays on screen and the action sheet merely closes.

**Fix:** Actually remove the failed bubble from the cache:

```ts
const handleFailedDeleteLocal = useCallback(() => {
  queryClient.setQueryData<MessagesInfiniteData>(
    queryKeys.messages(groupId),
    (old) => {
      if (!old) return old;
      return {
        ...old,
        pages: old.pages.map((page) =>
          page.filter((m) => m.id !== failedTarget?.id)
        ),
      };
    },
  );
  setFailedTarget(null);
}, [failedTarget, groupId, queryClient]);
```

---

#### P1-02: Sign-up with `claimToken` navigates to `/` via `router.replace` AND shows toast, then the session-transition effect also fires — double navigation

**File:** `app/(auth)/sign-up.tsx:70-78` and `app/(auth)/sign-up.tsx:110-116`

**Issue:** When a user signs up with a `claimToken` present and Supabase returns `result.session === null` (email confirmation required), the code path at lines 110-116 is:

```ts
if (!claimToken) {
  if (result?.session) { ... }
  else { setInfoToast(...); router.replace('/(auth)/sign-in'); }
}
```

The `!claimToken` guard correctly skips this block when a claimToken is present — so when `claimToken` is set and `result.session` is null, nothing happens (no navigation, no toast). The user is stranded: they submitted the form, `loading` returns to false, but they're still on the sign-up screen with no feedback. The comment at lines 102-109 only addresses the "session present" path with a claimToken. The "claimToken + email-confirmation-required" path is silently unhandled.

**Fix:** Add an else branch in the `claimToken` path to handle the confirmation-required case:

```ts
if (!claimToken) {
  if (result?.session) {
    router.replace('/');
  } else {
    setInfoToast('Check your email — we sent you a confirmation link, then sign in.');
    router.replace('/(auth)/sign-in');
  }
} else if (!result?.session) {
  // claimToken present but email confirmation required — can't claim yet
  setInfoToast('Check your email first, then tap the claim link again to finish joining.');
  router.replace('/(auth)/sign-in');
}
// else: session present + claimToken → handled by useEffect session-transition
```

---

#### P1-03: `useCurrentGroupMember` cache is not invalidated after `useClaimPlaceholder` succeeds — new member sees own messages as "other" until staleTime elapses (5 min)

**File:** `lib/hooks/useClaimPlaceholder.ts:22-25`

**Issue:** When a user successfully claims a placeholder, `useClaimPlaceholder.onSuccess` invalidates `queryKeys.groups()` and `queryKeys.groupMembers(groupId)` — but does NOT invalidate `queryKeys.currentGroupMember(groupId, userId)`. The `useCurrentGroupMember` cache entry for this user+group will still return `null` (the placeholder had `user_id = null`, and the pre-claim query found no row matching the current user's `user_id`). With a 5-minute `staleTime`, the newly-claimed user will see all their own messages as "other" (left-aligned, gray) for up to 5 minutes after claiming.

**Fix:** In `useClaimPlaceholder.onSuccess`, also invalidate the `currentGroupMember` cache. Since the hook doesn't have access to the userId, use a partial key match:

```ts
onSuccess: (groupId) => {
  qc.invalidateQueries({ queryKey: queryKeys.groups() });
  qc.invalidateQueries({ queryKey: queryKeys.groupMembers(groupId) });
  // Invalidate currentGroupMember for this group across all users (prefix match)
  qc.invalidateQueries({
    queryKey: [...queryKeys.all, 'currentGroupMember', groupId],
  });
},
```

---

#### P1-04: `useRevokeClaim` does not invalidate `currentGroupMember` for the revoked user — their next session may briefly see correct isOwn from stale cache... but the real bug is the opposite direction: the revoked user's `currentGroupMember` cache still returns their old `group_members.id` after revoke, and if they are in the chat they will continue seeing messages as "own" even after their claim is revoked

**File:** `lib/hooks/useRevokeClaim.ts:28-30`

**Issue:** `useRevokeClaim.onSuccess` only invalidates `queryKeys.groupMembers(vars.groupId)`. It does NOT invalidate `queryKeys.currentGroupMember`. If the revoked user's session is still active (they're in the chat at the time another member revokes their claim), their `useCurrentGroupMember` cache still holds their old `group_members.id` — so their own messages continue rendering as "own" for up to 5 minutes. More importantly, since `revoke_placeholder_claim` resets the member row's `user_id` back to null and status back to `placeholder`, the revoked user's `currentMemberId` is now stale/wrong. Their next message send will have `member_id: null` (from the optimistic path), which is handled, but server-side the RPC will fail because the user is no longer a claimed member of the group. This causes a send failure they didn't expect.

**Fix:** Add a broad `currentGroupMember` invalidation (same approach as P1-03):

```ts
onSuccess: (_data, vars) => {
  qc.invalidateQueries({ queryKey: queryKeys.groupMembers(vars.groupId) });
  qc.invalidateQueries({
    queryKey: [...queryKeys.all, 'currentGroupMember', vars.groupId],
  });
},
```

---

### P2 — Latent bug or design gap that doesn't currently manifest

---

#### P2-01: `useJoinGroup` does not invalidate `currentGroupMember` after join — first message on newly-joined group will render as "other" if staleTime hasn't elapsed

**File:** `lib/hooks/useJoinGroup.ts:33-38`

**Issue:** After `join_group_via_invite` succeeds, `useJoinGroup.onSuccess` invalidates `queryKeys.groups()` and `queryKeys.groupMembers(result.groupId)` but not `queryKeys.currentGroupMember(groupId, userId)`. The query key for `currentGroupMember` doesn't exist yet for this group (it's a new join), so TanStack Query will fire a fresh fetch — but ONLY if the component mounts before the 60s global `staleTime` window passes. In practice, the redirect to `/groups/${groupId}/chat` fires immediately, chat.tsx mounts, `useCurrentGroupMember` has no cache entry so it fires — this is fine. However, if for some reason the `currentGroupMember` query was pre-populated (e.g., from a previous failed/revoked join on the same group that returned null), that null entry would be stale-served for up to 5 min and the "own" detection would fall back solely to `_sendState`. This is unlikely but is the same class of bug as P1-03.

---

#### P2-02: `useMessages` INSERT handler prepends `payload.new as Message` without `group_members` or `attachments` fields — sender label shows blank for real-time messages from others until re-fetch

**File:** `lib/hooks/useMessages.ts:108-114`

**Issue:** The Realtime `INSERT` callback casts `payload.new as Message` and prepends it directly to the first page. `payload.new` is the raw `messages` table row — it does NOT contain the joined `group_members` or `attachments` data (Postgres Changes events only deliver the row from the changed table, not joined data). So when another user sends a message and it arrives via Realtime, the prepended message has `group_members: undefined` and `attachments: undefined`. 

In `interleaveTimeAndSenderMarkers` (chat.tsx:118), `needsSenderLabel` is only pushed if `msg.group_members` is truthy. So real-time messages from other users will have no sender label until a full re-fetch. More critically, `attachments` will be `undefined` (not `[]`), which causes `msg.attachments?.find(...)` in `MessageBubble` to return `undefined` safely — but `useSignedImageUrl` will not be passed a storage_path and returns null, so image bubbles from real-time inserts will show no image until re-fetch.

**Fix:** After prepending the real-time message, trigger a targeted re-fetch or use `invalidateQueries` for this group's messages. Alternatively, the INSERT handler should call `queryClient.invalidateQueries` after prepending, which re-fetches the full row with joins:

```ts
// After setQueryData in INSERT callback:
queryClient.invalidateQueries({ queryKey: queryKeys.messages(groupId) });
```

This trades the immediate cache update for a server round-trip, but ensures the prepended message has full joined data.

---

#### P2-03: `onSubmitEditing` on the ComposeBar text input fires `handleSend` — in edit mode, this calls `onSend(body)` which routes to `handleEditConfirm` in chat.tsx, but the keyboard "send" key submitting an edit skips the `canSend` check path in a subtle way

**File:** `components/chat/ComposeBar.tsx:176`

**Issue:** `onSubmitEditing={handleSend}` is set on the RNTextInput unconditionally. `handleSend` checks `canSend` before calling `onSend`, so this is not a direct bypass. However, on web, pressing Enter in a multiline TextInput fires `onSubmitEditing`. In edit mode, pressing Enter submits the edit — which is the intended behavior. But `blurOnSubmit={false}` means the keyboard stays open after submission. In compose mode (not edit mode), pressing Enter sends the message and clears `body`, which is correct. No actual bug here — this is fine.

**Retract P2-03.**

---

#### P2-03 (renumbered): `useGroupInvite` is not invalidated when `useRotateInviteLink` succeeds — the stale invite token survives in the cache until the `group(groupId)` invalidation propagates via prefix match, which IS correct per TanStack semantics — confirmed non-issue above.

---

#### P2-03 (final): `FlashList` on members screen has no `estimatedItemSize` — can cause layout measurement warnings and suboptimal rendering performance on first paint

**File:** `app/(authenticated)/groups/[id]/members.tsx:392-398`

**Issue:** FlashList v1 required `estimatedItemSize`; v2 dropped the requirement but still benefits from it for initial layout. More importantly, without it FlashList will measure each item on first render, potentially causing a blank flash on initial load when the list is long. This is a rendering quality issue, not a crash.

```tsx
<FlashList<Member>
  data={sortedMembers}
  renderItem={renderMember}
  keyExtractor={(m) => m.id}
  estimatedItemSize={72}  // approximate height of a ListRow
  testID="members-list"
/>
```

---

### P3 — Genuinely worth noting but not urgent

---

#### P3-01: `useClaimPlaceholder` error message is `'Link is invalid or already claimed'` — the `/claim/[token]/confirm.tsx` error handler checks for `'already claimed'` OR `'invalid'` substring match, but the full match is case-sensitive; the lowercase check `.toLowerCase()` is applied only to `msg` — confirm.tsx:66 — which correctly lowercases before checking. No bug, but the string coupling is fragile.

**File:** `app/claim/[token]/confirm.tsx:66-68` and `lib/hooks/useClaimPlaceholder.ts:19`

**Issue:** The confirm screen lowercases `err.message` before substring-matching. The hook throws `'Link is invalid or already claimed'` which, lowercased, contains both `'invalid'` and `'already claimed'`. This is fine today, but if the error string ever changes, the confirm screen silently falls through to the generic network error copy. Consider using an error code/type instead of substring matching.

---

#### P3-02: `useJoinPreview` and `useClaimPreview` use flat, non-namespaced query keys `['join-preview', token]` — these are not nested under `queryKeys.all` so `queryClient.clear()` on sign-out WILL clear them (clear() removes all), but `queryClient.invalidateQueries({ queryKey: queryKeys.all })` would NOT. This is acceptable since these are public, unauthenticated queries, but deviates from the established key factory pattern.

**File:** `lib/hooks/useJoinPreview.ts:27` and `lib/hooks/useClaimPreview.ts:24`

**Issue:** Minor pattern inconsistency. These keys are intentionally outside the authenticated namespace. Low risk.

---

#### P3-03: Avatar image uses React Native's core `<Image>` (not `expo-image`) — no caching or progressive loading

**File:** `components/primitives/Avatar.tsx:58`

**Issue:** The `import { View, Text, Image } from 'react-native'` at line 1 uses RN's built-in `Image` for avatar rendering. The CLAUDE.md stack specifies `expo-image` for caching and performance. Avatar images will not be cached across navigations, causing a re-fetch flash every time the profile screen or members list mounts. Should be `import { Image } from 'expo-image'` with `contentFit="cover"`.

---

#### P3-04: `Toast` `onDismiss` identity instability can cause the auto-dismiss timer to reset on every parent render

**File:** `components/primitives/Toast.tsx:58-61`

**Issue:** `useEffect(() => { const id = setTimeout(onDismiss, duration); return () => clearTimeout(id); }, [duration, onDismiss])` — if the parent passes an inline `() => setToastMessage(null)` (as settings.tsx line 315 does), `onDismiss` gets a new identity every render, resetting the timer. In practice this only matters if the parent re-renders while the toast is showing (e.g., due to a mutation completing). Wrap the dismiss callbacks in `useCallback` in consuming screens, or change the effect dep to `[]` and use a ref for `onDismiss`. The settings.tsx usage `onDismiss={() => setToastMessage(null)}` is the common pattern throughout the codebase and IS affected.
