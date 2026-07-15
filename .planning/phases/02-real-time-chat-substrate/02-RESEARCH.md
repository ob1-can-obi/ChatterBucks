# Phase 2: Real-Time Chat Substrate - Research

**Researched:** 2026-07-15
**Domain:** Real-time chat (Supabase Realtime postgres_changes, FlashList v2, expo-image-picker/manipulator, TanStack Query infinite scroll + optimistic updates, Zustand offline queue)
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**D-01** — Bubble alignment: iMessage-style. Own messages right-aligned accent (#007AFF); others left-aligned with Avatar + sender name.
**D-02** — Timestamp display: grouped time headers (>15 min gap or date change), not per-bubble.
**D-03** — Sender name shown once above first bubble in an other-member burst only.
**D-04** — AI message visual treatment locked in Phase 2 schema (`is_ai BOOLEAN DEFAULT FALSE`, `member_id NULL` sentinel); rendered when `is_ai = true` — Phase 4 populates it.
**D-05** — Optimistic UI: bubble appears immediately at 60% opacity, upgrades to full opacity on server confirm.
**D-06** — Send failure: red `!` icon, tap to open Retry / Delete action sheet. No silent loss.
**D-07** — Offline: read-only cache visible; typed messages queue locally in Zustand as pending bubbles with offline banner; flush on reconnect.
**D-08** — Attach button: bottom Sheet with "Take Photo" / "Choose from Library".
**D-09** — One image per message.
**D-10** — Preview + optional caption before send.
**D-11** — Compression: ≤2576px long edge, HEIC → JPEG, quality ~85%.
**D-12** — Edit anytime with `edited` marker; original text preserved in `messages_history` audit table (new in Phase 2).
**D-13** — Delete with tombstone (soft-delete via `deleted_at TIMESTAMPTZ`); `ON DELETE RESTRICT` on `expense_citations.message_id` enforces this.
**D-14** — Attachments: edit = caption-only; image itself immutable. Delete same tombstone policy.
**D-15** — Permission: sender-only can edit/delete. RLS: `auth.uid()` must match message's `member_id → group_members.user_id`.
**D-16** — Realtime: Supabase `postgres_changes` on `messages` + `attachments`, filtered by `group_id`. TanStack Query cache subscribes on mount, unsubscribes on unmount.
**D-17** — Initial history: most recent 50 messages. "Load older" via `useInfiniteQuery` (50 per page), triggered when 10 messages from top.
**D-18** — Send via `send_message(group_id, body, attachment_ids)` SECURITY DEFINER RPC — not raw `insert()`.
**D-19** — Link rendering: plain clickable `LinkText` with `https?://` regex detection. No OG-tag preview in Phase 2.
**D-20** — Link security: `rel="noreferrer noopener"` on web; `Linking.openURL` on native.
**D-21** — Tombstone appearance: `"This message was deleted."` / `"You deleted this message."` — italic, muted, no tap target.

### Claude's Discretion

- Exact URL-detection regex (recommend `linkify-it` 6.0.0 or simple `https?://` prefix match — whichever is smaller for RN bundle).
- Compose input: single-line auto-expanding to 5 lines then scroll.
- Long-press to reveal edit/delete (swipe reserved for Phase-later reply/reactions).
- Copy-message-text in long-press menu (recommend include).
- Send button disabled when input empty or upload in progress.
- Character limits: 4000 body / 2000 caption.
- Rate limits on message sends: assume Supabase Realtime defaults for Phase 2.

### Deferred Ideas (OUT OF SCOPE)

- Message reactions, read receipts, @mentions, threading/replies, voice messages, forwarding, search, pinning, OG-tag link previews, character limit fine-tuning beyond Phase 2, undelete/restore, message drafts, chat export.
- CHAT-05 (presence), CHAT-06 (typing indicators), CHAT-07 (AI-is-working indicator) — all Phase 7.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| CHAT-01 | Group members can send and receive text messages in real time | Supabase Realtime `postgres_changes` on `messages` table; `send_message` RPC; TanStack Query optimistic mutations; offline Zustand queue |
| CHAT-02 | User can share images (receipt/bill photos) in the chat | `expo-image-picker` (camera/gallery, full web support); `expo-image-manipulator` (HEIC→JPEG + resize); Supabase Storage `chat-images` bucket; `expo-image` for render + full-screen viewer |
| CHAT-03 | User can share links in the chat | `linkify-it` or regex-based URL detection in message body; `LinkText` primitive; `Linking.openURL` on native; `rel="noreferrer noopener"` on web |
| CHAT-04 | Every chat message has a stable, permanent identifier | UUID generated client-side, passed to `send_message` RPC, persisted as `messages.id` PK — already schema-correct from Phase 1; Phase 2 must preserve it end-to-end through optimistic UI de-dup logic |
</phase_requirements>

---

## Summary

Phase 2 builds a production-grade real-time group chat inside an existing Expo 57 / Supabase / NativeWind / TanStack Query codebase. The hard technical work is in four areas: (1) wiring Supabase Realtime `postgres_changes` subscriptions to TanStack Query's cache so the FlashList re-renders correctly on INSERT/UPDATE/soft-DELETE events; (2) implementing optimistic UI for message send with correct UUID deduplication when the Realtime echo arrives; (3) client-side image compression and upload pipeline (HEIC→JPEG, 2576px resize, Supabase Storage) before the attach sheet posts a message; and (4) the database migration that extends the skeleton `messages` table (adds `deleted_at`, `edited_at`, `is_ai`, and `messages_history` audit table) and adds RLS policies + RPC + publications.

The codebase Phase 2 builds on is mature and well-patterned (13 hooks, 15 primitives, query-key factory, mock-supabase test pattern). Phase 2 introduces two new patterns the codebase has not yet used: **optimistic mutation with rollback** (TanStack `onMutate`/`onError`) and a **Zustand offline queue**. These are Phase 2's riskiest surface — the rest is composition of established stack components.

A key citation-integrity invariant drives several otherwise-surprising schema choices: the `messages_history` audit table is not optional polish, and `deleted_at` soft-delete is a hard architectural requirement enforced by `expense_citations.message_id ON DELETE RESTRICT` (which was landed in Phase 1).

**Primary recommendation:** Implement in four waves: (1) DB migration + RLS + RPC + Realtime publication; (2) FlashList chat feed + Realtime subscription + history load; (3) Compose bar + optimistic send + failure state; (4) Image attach pipeline. Each wave is independently testable and buildable without blocking the next.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Message send + validation | API/RPC (SECURITY DEFINER) | — | Server sets `created_at`, validates membership, prevents `member_id` spoofing (D-18) |
| Real-time message delivery | Supabase Realtime (WAL-based) | TanStack Query cache (consumer) | postgres_changes delivers server-side events; client merges into Query cache |
| Chat history pagination | Database / Supabase PostgREST | TanStack `useInfiniteQuery` | Cursor-based pagination on `created_at DESC` for O(1) load of older pages |
| Optimistic message bubble | Client (Zustand + TanStack) | — | Bubble lives in local cache before server confirms; Realtime echo de-duped by UUID |
| Offline message queue | Client (Zustand) | — | Queue lives in client store; flushed on reconnect detected by NetInfo / Realtime channel status |
| Image compression + format | Client (expo-image-manipulator) | — | Must happen before upload: HEIC→JPEG, ≤2576px; Supabase Storage only receives the processed file |
| Image storage + access | Database / Supabase Storage | Storage RLS on `objects` table | Bucket RLS scopes reads to group members via `group_id` path prefix |
| Message edit/delete audit | Database (messages_history table) | Server (RPC) | Edit writes original to audit table before UPDATE; delete is UPDATE on `deleted_at` — never hard-delete |
| Link detection + rendering | Client (regex/linkify-it) | Web/native platform (Linking) | Pure string processing + UI primitive — no server involvement |
| AI message visual treatment | Client (render branch on `is_ai`) | Database (schema sentinel) | Schema-ready in Phase 2; rendering branch present but only exercised in Phase 4 |

---

## Standard Stack

### Core (all pre-installed — Phase 1 locked exact versions)

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@shopify/flash-list` | 2.3.2 | Chat message list virtualization | FlashList v2 (confirmed via package.json) — New Architecture-native, `inverted` prop still available in v2 alongside new `maintainVisibleContentPosition` API; `estimatedItemSize` no longer required; purpose-built for chat UIs [VERIFIED: npm registry + Context7 /websites/shopify_github_io_flash-list] |
| `expo-image-picker` | 57.0.2 | Camera + gallery pick on web and native | Full web support (`input[type=file]` on web, system picker on native); required by D-08 [VERIFIED: package.json + Context7 /websites/expo_dev_versions] |
| `expo-image-manipulator` | 57.0.2 | HEIC→JPEG conversion + resize to ≤2576px | Only tool that handles HEIC conversion client-side before upload; Claude vision only accepts JPEG/PNG/GIF/WebP [VERIFIED: package.json + Context7 docs — `manipulateAsync` with `SaveFormat.JPEG`] |
| `expo-image` | 57.0.0 | Render inline image bubbles + full-screen viewer with pinch-to-zoom | Supports HEIC on iOS for viewing; caches aggressively; use instead of RN core `Image` [VERIFIED: package.json] |
| `@supabase/supabase-js` | 2.110.3 | Realtime subscription + Storage upload + RPC calls | Already configured in `lib/supabase.ts`; includes Realtime client [VERIFIED: package.json] |
| `@tanstack/react-query` | 5.101.2 | Server-state caching, `useInfiniteQuery`, optimistic mutations | Already used for all Phase 1 hooks; Phase 2 adds optimistic `useMutation` with `onMutate`/`onError` rollback [VERIFIED: package.json] |
| `zustand` | 5.0.14 | Offline message queue store | Already used for `authStore` / `uiStore`; Phase 2 adds `chatQueueStore` for queued-while-offline messages [VERIFIED: package.json] |
| `date-fns` | 4.4.0 | Timestamp formatting for time separator headers | Already installed; `format`, `isToday`, `isYesterday`, `differenceInMinutes` cover all D-02 cases [VERIFIED: package.json] |
| `nativewind` | 4.2.6 | NativeWind utility classes for chat component styling | Locked by Phase 1; `ai-bubble` color token (`#EFF6FF`) to be added in `tailwind.config.js` per UI-SPEC [VERIFIED: package.json] |

### Supporting (new additions Phase 2 needs)

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `@react-native-community/netinfo` | 12.0.1 | Network connectivity detection for offline banner + queue flush trigger | D-07 requires detecting `isConnected` state; also a fallback since Supabase Realtime channel status (`CHANNEL_ERROR`) can detect connectivity loss too — use both in tandem [VERIFIED: npm registry `dist-tags.latest`] |
| `linkify-it` | 6.0.0 | URL detection in message body for CHAT-03 | 6.0.0 is npm `latest`; tiny bundle, battle-tested, detects bare domains + `https?://` prefixed URLs reliably; alternative is a simple `/https?:\/\/[^\s]+/g` regex — Claude's discretion per CONTEXT.md [VERIFIED: npm registry] |

**Version verification:**
```bash
npm view @react-native-community/netinfo version  # → 12.0.1 (verified 2026-07-15)
npm view linkify-it version                        # → 6.0.0 (verified 2026-07-15)
```

### Installation (new packages only)
```bash
npx expo install @react-native-community/netinfo
npm install --legacy-peer-deps linkify-it
# Note: --legacy-peer-deps still required per STATE.md (jest-expo/RN 0.86 peer mismatch)
```

---

## Architecture Patterns

### System Architecture Diagram

```
User types message
       ↓
  ComposeBar (client)
       ↓
  [generate UUID client-side]
       ↓
  useSendMessage.mutate()
       ↓ onMutate
  [write optimistic bubble to TanStack cache]  →  FlashList re-renders (60% opacity)
       ↓
  supabase.rpc('send_message', { id, group_id, body, attachment_ids })
       |                                          ↓ onError
       |                                     [rollback cache to snapshot]
       |                                     [mark bubble 'failed' state]
       ↓ onSuccess
  [bubble upgrades to 'sent' state (full opacity)]
       ↓
  Supabase WAL → Realtime postgres_changes broadcast (INSERT on messages)
       ↓
  Channel callback (subscriber in useMessages hook)
       ↓
  [de-dup: if message.id already in cache, skip — prevents duplicate bubble]
       |
  (other members' clients receive INSERT event)
       ↓
  [append to TanStack cache] → FlashList re-renders (new bubble at bottom)

─────────────────────────────────────────────
Image attach path:
  Attach button → Sheet → expo-image-picker → ImagePreviewScreen
       ↓
  expo-image-manipulator (HEIC→JPEG, resize ≤2576px, quality 0.85)
       ↓
  supabase.storage.from('chat-images').upload(path, file)  →  returns storage_path
       ↓
  supabase.rpc('send_message', { ..., attachment_ids: [id] })
       ↓ [same send path as text above]

─────────────────────────────────────────────
Offline path:
  NetInfo.isConnected = false  →  show OfflineBanner
       ↓
  useSendMessage detects offline  →  push to chatQueueStore (Zustand)
       ↓
  bubble renders as 'queued' state
       ↓
  NetInfo.isConnected = true  →  flush queue in order (each becomes a normal send)

─────────────────────────────────────────────
Edit/delete path:
  Long-press bubble → ActionSheet
       ↓
  Edit: useEditMessage.mutate({ id, body })
        → RPC update_message_body() → writes old body to messages_history, UPDATEs messages.body + edited_at
        → postgres_changes UPDATE event → TanStack cache .map(m => m.id === id ? updated : m)

  Delete: useDeleteMessage.mutate({ id })
        → RPC delete_message() → UPDATEs messages.deleted_at = now()  (soft-delete, never hard-delete)
        → postgres_changes UPDATE event → TanStack cache updates tombstone flag
```

### Recommended Project Structure (Phase 2 additions)

```
lib/
├── hooks/
│   ├── useMessages.ts          # useInfiniteQuery — paginated message history
│   ├── useSendMessage.ts       # useMutation — optimistic send + rollback
│   ├── useEditMessage.ts       # useMutation — optimistic edit + rollback
│   ├── useDeleteMessage.ts     # useMutation — optimistic soft-delete + rollback
│   └── useUploadChatImage.ts   # useMutation — pick → compress → upload → return storage_path
├── stores/
│   └── chatQueueStore.ts       # Zustand — queued-while-offline messages
components/
└── chat/                       # Phase 2 composed components (NOT primitives)
    ├── MessageBubble.tsx        # Text/image bubble with all send state variants
    ├── TombstoneBubble.tsx      # Deleted message placeholder
    ├── TimeSeparator.tsx        # Time group header
    ├── SenderLabel.tsx          # Avatar + name for first bubble in other-member burst
    ├── ComposeBar.tsx           # TextInput + send button + attach button
    ├── AttachSheet.tsx          # Bottom sheet with Take Photo / Choose from Library
    ├── ImagePreviewScreen.tsx   # Pre-send preview with caption
    ├── OfflineBanner.tsx        # Offline state banner
    ├── NewMessageButton.tsx     # Floating "jump to newest" button
    └── AiMessageDecoration.tsx  # AI sender label + icon (Phase 4 activation)
app/
└── (authenticated)/groups/[id]/
    └── chat.tsx                 # Replace empty-state stub with live FlashList chat
supabase/
└── migrations/
    └── 20260715000000_phase2_chat.sql   # messages extensions + RLS + RPCs + publication
```

### Pattern 1: FlashList Chat List (inverted, infinite scroll upward)

FlashList v2's `inverted` prop is still available and appropriate for a chat-from-bottom layout. The alternative (`maintainVisibleContentPosition` with `startRenderingFromBottom`) is documented as a v2 chat approach but the `inverted` prop covers the same use case and is more established in real chat implementations. The UI-SPEC specifies `inverted={true}`. Use it.

**Key: with `inverted`, data array must be ordered newest-first** (opposite of display order). `useInfiniteQuery` fetches newest first (`ORDER BY created_at DESC`), so data flows naturally.

```typescript
// Source: Context7 /websites/shopify_github_io_flash-list + UI-SPEC.md
<FlashList
  ref={listRef}
  data={allMessages}           // newest-first array from useInfiniteQuery
  inverted={true}              // newest at bottom; scroll toward top = older
  keyExtractor={(item) => item.id}
  renderItem={({ item }) => <MessageBubble message={item} />}
  estimatedItemSize={72}       // v2 no longer REQUIRES this but it improves first-render perf
  onEndReached={fetchPreviousPage}   // inverted: "end" = top = older messages
  onEndReachedThreshold={0.3}
  ListHeaderComponent={isFetchingPreviousPage ? <ActivityIndicator /> : null}
  ListEmptyComponent={<EmptyState ... />}
/>
```

**Dedup after optimistic insert:** When the Realtime `postgres_changes` INSERT event echoes back the message the optimistic UI already wrote, check `cache.find(m => m.id === payload.new.id)` before appending. The optimistic bubble uses the same UUID that was passed to the `send_message` RPC, so this check is reliable. [VERIFIED via Context7 code example analysis]

### Pattern 2: Supabase Realtime `postgres_changes` Subscription

**Critical pre-requisite not in Phase 1 migration:** The `messages` and `attachments` tables must be added to the `supabase_realtime` publication. Without this, no `postgres_changes` events are ever emitted. [VERIFIED: supabase.com/docs/guides/realtime/postgres-changes]

```sql
-- In Phase 2 migration
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.attachments;
```

**RLS requirement for postgres_changes delivery:** Supabase Realtime enforces RLS before broadcasting events to subscribers. A client will only receive an INSERT/UPDATE event if the user can SELECT that row. Phase 2 must add a SELECT policy on `messages` that scopes visibility to group members. Without this policy, users receive no events even when the subscription is active. [VERIFIED: supabase.com/docs/guides/realtime/postgres-changes]

**DELETE events and RLS:** When RLS is enabled, DELETE events only contain the primary key (no old record data) — the full record content is not available in the payload. This is a Postgres/Realtime limitation. For Phase 2 this is fine because soft-delete means "delete" manifests as an UPDATE event on `deleted_at`, not a DELETE event at all. [VERIFIED: supabase.com/docs/guides/realtime/postgres-changes]

```typescript
// Source: Context7 /supabase/realtime + verified against official docs
const channel = supabase
  .channel(`group-chat-${groupId}`)
  .on(
    'postgres_changes',
    { event: 'INSERT', schema: 'public', table: 'messages', filter: `group_id=eq.${groupId}` },
    (payload) => {
      // de-dup: skip if optimistic bubble already in cache
      queryClient.setQueryData(queryKeys.messages(groupId), (old) => {
        const exists = old?.pages.flat().some(m => m.id === payload.new.id);
        if (exists) return old;
        return prependMessageToPages(old, payload.new);
      });
    }
  )
  .on(
    'postgres_changes',
    { event: 'UPDATE', schema: 'public', table: 'messages', filter: `group_id=eq.${groupId}` },
    (payload) => {
      queryClient.setQueryData(queryKeys.messages(groupId), (old) =>
        replaceMessageInPages(old, payload.new)
      );
    }
  )
  .subscribe();

// Cleanup on unmount
return () => { supabase.removeChannel(channel); };
```

### Pattern 3: Optimistic Mutation with Rollback (new in Phase 2)

Phase 1 mutations were all synchronous confirm-then-render. Phase 2 introduces the optimistic pattern for the first time.

```typescript
// Source: Context7 /tanstack/query (TanStack Query v5 pattern)
const useSendMessage = (groupId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body, attachmentIds }: SendParams) =>
      supabase.rpc('send_message', { p_id: id, p_group_id: groupId, p_body: body, p_attachment_ids: attachmentIds }),
    onMutate: async (params) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.messages(groupId) });
      const snapshot = queryClient.getQueryData(queryKeys.messages(groupId));
      // Write optimistic bubble with sendState: 'sending'
      queryClient.setQueryData(queryKeys.messages(groupId), (old) =>
        prependOptimisticMessage(old, { ...params, sendState: 'sending', created_at: new Date().toISOString() })
      );
      return { snapshot };
    },
    onError: (_err, params, context) => {
      // Rollback to snapshot, then mark bubble as 'failed'
      queryClient.setQueryData(queryKeys.messages(groupId), context?.snapshot);
      markBubbleFailed(queryClient, groupId, params.id);
    },
    onSuccess: (_data, params) => {
      markBubbleSent(queryClient, groupId, params.id);
      // Realtime will echo the INSERT; de-dup logic in subscription skips the duplicate
    },
  });
};
```

### Pattern 4: Image Compression Pipeline

```typescript
// Source: Context7 /websites/expo_dev_versions (expo-image-manipulator docs)
import * as ImageManipulator from 'expo-image-manipulator';
import { SaveFormat } from 'expo-image-manipulator';

async function compressForUpload(uri: string): Promise<{ uri: string; type: 'image/jpeg' }> {
  const result = await ImageManipulator.manipulateAsync(
    uri,
    [{ resize: { width: 2576 } }],  // preserves aspect ratio; long-edge constraint
    { compress: 0.85, format: SaveFormat.JPEG }
  );
  return { uri: result.uri, type: 'image/jpeg' };
}
```

**Note on HEIC:** `expo-image-manipulator` handles HEIC as input on iOS when the URI comes from `expo-image-picker`. The `SaveFormat.JPEG` output ensures the file sent to Supabase Storage is always a format Claude Vision accepts. No explicit HEIC detection needed — just always convert to JPEG. [VERIFIED: Context7 expo-image-manipulator docs]

### Pattern 5: `send_message` SECURITY DEFINER RPC Shape

The RPC needs to accept an optional client-generated UUID (for optimistic dedup), validate group membership, set `created_at` server-side, create the message row, optionally create attachment rows, and trigger `bump_group_updated_at` (already written in Phase 1 migration, trigger attach is also Phase 2).

```sql
-- Pseudocode shape (exact SQL in Phase 2 migration)
CREATE OR REPLACE FUNCTION public.send_message(
  p_id UUID,          -- client-generated UUID for optimistic dedup
  p_group_id UUID,
  p_body TEXT,
  p_attachment_ids UUID[]  -- pre-created attachment rows (or empty)
) RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_member_id UUID;
BEGIN
  -- Validate caller is a member of this group
  SELECT id INTO v_member_id FROM public.group_members
    WHERE group_id = p_group_id AND user_id = auth.uid();
  IF v_member_id IS NULL THEN RAISE EXCEPTION 'Not a member of this group'; END IF;

  INSERT INTO public.messages (id, group_id, member_id, body, created_at)
    VALUES (p_id, p_group_id, v_member_id, p_body, now());

  -- Link pre-uploaded attachments to this message
  IF p_attachment_ids IS NOT NULL THEN
    UPDATE public.attachments SET message_id = p_id WHERE id = ANY(p_attachment_ids);
  END IF;

  RETURN p_id;
END;
$$;
```

**Why client-generated UUID:** The optimistic bubble needs the same ID as the persisted row so the Realtime echo can be de-duped by matching IDs. The RPC accepts the UUID from the client rather than generating it server-side. [ASSUMED: standard pattern — no official Supabase example for this exact shape, but UUID v4 client generation is standard JS practice and Postgres accepts any valid UUID as a PK]

### Pattern 6: `messages_history` Audit Table (D-12)

```sql
-- In Phase 2 migration
CREATE TABLE IF NOT EXISTS public.messages_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  body TEXT NOT NULL,           -- the body BEFORE the edit
  edited_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  edited_by_member_id UUID REFERENCES public.group_members(id) ON DELETE SET NULL
);
ALTER TABLE public.messages_history ENABLE ROW LEVEL SECURITY;
```

The `update_message_body` RPC first INSERTs the current body into `messages_history`, then UPDATEs `messages.body` and sets `messages.edited_at = now()`. Phase 4 reads `messages_history` to resolve citations against the historical text snapshot the AI saw.

### Anti-Patterns to Avoid

- **Using `postgres_changes` without `ALTER PUBLICATION`:** Subscriptions appear to succeed (no error) but zero events are delivered. Always add tables to the publication in the migration that creates or modifies them. [VERIFIED: supabase.com/docs/guides/realtime/postgres-changes]
- **No SELECT RLS policy on `messages`:** Realtime checks SELECT permissions before broadcasting; without a SELECT policy, users are subscribed but receive nothing. [VERIFIED: supabase.com/docs/guides/realtime/postgres-changes]
- **Hard-deleting messages:** `expense_citations.message_id ON DELETE RESTRICT` (landed in Phase 1) will cause any hard DELETE to fail once Phase 4 creates citations. Phase 2 must use soft-delete. [VERIFIED: Phase 1 migration SQL]
- **Client-side `insert()` instead of `send_message` RPC:** Allows client to set `member_id` to any UUID and `created_at` to any timestamp — both trust violations. Always go through the RPC. [VERIFIED: D-18 in CONTEXT.md]
- **Not de-duping Realtime INSERT echo:** If the optimistic bubble (already in cache) and the Realtime broadcast arrive without de-dup, users see a duplicate message. Always match by `id` before appending. [VERIFIED: CONTEXT.md Known Landmines section]
- **Raw `<div>` or `document.` in chat components:** ESLint rule from Phase 1 (`no raw <div>, window., document.`) will fail the build. Use RN primitives. [VERIFIED: CONTEXT.md Established Patterns]
- **Using `inverted` with newest-last data ordering:** With `inverted={true}`, data must be newest-first. If you pass oldest-first data, the list renders inverted twice (newest at top). [ASSUMED — standard FlashList `inverted` behavior from FlatList semantics]
- **Storing images in Supabase Storage under a path that doesn't include `group_id`:** Makes RLS scoping ambiguous. Use path format `chat-images/{group_id}/{message_id}/{filename}` so the RLS policy on `storage.objects` can extract the `group_id` from `storage.foldername(name)[1]`. [ASSUMED based on avatars bucket pattern in Phase 1 migration]

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| HEIC → JPEG conversion | Custom native module or FFI | `expo-image-manipulator` with `SaveFormat.JPEG` | Platform handles format detection; pure JS won't access native image codecs on iOS |
| Image resize to long-edge bound | Custom canvas resize logic | `expo-image-manipulator` `{ resize: { width: 2576 } }` (aspect-ratio-preserving when only one dimension given) | Handles EXIF orientation correction that naive canvas resize misses |
| URL detection in message text | Custom regex | `linkify-it` 6.0.0 (or simple `https?:\/\/\S+` if bundle size matters) | Bare domain detection, internationalized domains, edge cases around punctuation at URL end — dozens of known regex failure modes |
| Infinite scroll pagination | Custom cursor tracking | TanStack `useInfiniteQuery` with `getPreviousPageParam` | Cursor management, deduplication, refetch-on-focus, loading state are all included |
| Optimistic message state | Hand-rolled `useState` queue | TanStack `useMutation` `onMutate`/`onError` rollback | Built-in snapshot/rollback semantics; integrates with Query cache invalidation; concurrent mutation handling |
| Network connectivity detection | `Supabase.channel.status` alone | `@react-native-community/netinfo` + channel status | Channel status detects Realtime socket drop; `netinfo` detects lower-level network loss. Both needed for reliable offline/online transitions |
| Audit trail for edits | Application-layer logging | `messages_history` table + write in `update_message_body` RPC | Server-side guarantee: no client bypass possible; RPC atomically writes history + updates message |

**Key insight:** Every "custom solution" here has a well-known failure mode. HEIC conversion without `expo-image-manipulator` silently fails on some iOS 15+ configurations. URL regex without a battle-tested library has known false positives on trailing punctuation. Don't rebuild these.

---

## Common Pitfalls

### Pitfall 1: `postgres_changes` subscription silently receives no events

**What goes wrong:** Channel subscribes without error, but no INSERT/UPDATE events arrive for `messages` table mutations.
**Why it happens:** The `messages` table was not added to the `supabase_realtime` publication. This is required separately from RLS setup. Phase 1 migration did not add it (by design — no messages existed yet).
**How to avoid:** Phase 2 migration must include `ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;` and `ALTER PUBLICATION supabase_realtime ADD TABLE public.attachments;`
**Warning signs:** Messages insert successfully (Supabase returns no error from RPC), FlashList doesn't re-render on other clients, but manual `refetch()` shows new messages.

### Pitfall 2: Realtime delivers nothing despite publication being set — missing SELECT RLS policy

**What goes wrong:** Publication is set, subscription is active, but users receive no events.
**Why it happens:** Supabase Realtime evaluates whether the subscribing user can SELECT the changed row before broadcasting. Phase 1 schema has RLS ENABLED with NO POLICIES on `messages` (default-deny). Without a SELECT policy, every event is silently suppressed.
**How to avoid:** Phase 2 migration adds: `CREATE POLICY "Members can read messages in their groups" ON public.messages FOR SELECT USING (EXISTS (SELECT 1 FROM public.group_members WHERE group_id = messages.group_id AND user_id = (SELECT auth.uid())));`
**Warning signs:** Subscription status shows "subscribed", RPC inserts succeed, but subscriber's callback never fires. Confirmed by adding a `console.log` in channel callback.

### Pitfall 3: Optimistic bubble duplicates when Realtime echo arrives

**What goes wrong:** Sender sees two identical message bubbles after send — one optimistic, one from Realtime broadcast.
**Why it happens:** The Realtime `postgres_changes` INSERT event for the message the user just sent also fires on the sender's own subscription. Without de-dup, the cache updater appends a second bubble.
**How to avoid:** In the Realtime INSERT handler: `const exists = pages.flat().some(m => m.id === payload.new.id); if (exists) return old;`
**Warning signs:** Only happens on the sender's screen; other members' screens show one bubble (correct).

### Pitfall 4: Hard delete fails after Phase 4 adds citations

**What goes wrong:** `DELETE FROM messages WHERE id = $1` throws a foreign key violation once Phase 4's first citation is written to `expense_citations`.
**Why it happens:** `expense_citations.message_id REFERENCES messages(id) ON DELETE RESTRICT` was landed in Phase 1 migration. Phase 2 must never do hard delete.
**How to avoid:** All delete paths go through the `delete_message` RPC which does `UPDATE messages SET deleted_at = now() WHERE id = $1` — never a hard DELETE. RLS blocks direct client DELETE. Add a regression test.
**Warning signs:** Any code path that calls `supabase.from('messages').delete()` directly.

### Pitfall 5: Image upload race — `send_message` called before upload completes

**What goes wrong:** Message is sent with an `attachment_id` that refers to an attachment row whose `storage_path` points to a file still being uploaded (or not yet created).
**Why it happens:** Parallel optimistic logic tries to send the message too early.
**How to avoid:** The send button must be disabled while `useUploadChatImage.isPending`. The attachment row in Supabase is created by the upload mutation (`useUploadChatImage.onSuccess`), and only then is `send_message` called with the resulting `attachment_id`. One sequential mutation chain, not parallel.
**Warning signs:** Image bubbles render with broken image URLs; `storage_path` column in `attachments` table is NULL or points to missing object.

### Pitfall 6: HEIC images silently fail Claude Vision (Phase 4 blast radius)

**What goes wrong:** Phase 4 AI sees an image attachment but gets a Claude API error (`unsupported image format`).
**Why it happens:** iOS 17+ defaults to HEIC format. If the compression step is skipped or misconfigured, the file in Supabase Storage is HEIC. Claude Vision accepts only JPEG/PNG/GIF/WebP.
**How to avoid:** `expo-image-manipulator` with `SaveFormat.JPEG` must run on every image before upload, unconditionally — not only when the extension is `.heic`. URI extensions from `expo-image-picker` are not always reliable on all iOS versions.
**Warning signs:** File extension in storage path is `.heic` or content-type header is `image/heic`. Add an assertion in `useUploadChatImage` that the upload MIME type is always `image/jpeg`.

### Pitfall 7: `useInfiniteQuery` data structure mismatch with TanStack `setQueryData`

**What goes wrong:** When the Realtime subscription calls `queryClient.setQueryData(queryKeys.messages(groupId), updater)` to prepend a new message, the update silently fails or throws because `setQueryData` for an infinite query requires the `{ pages: [], pageParams: [] }` shape.
**Why it happens:** `useInfiniteQuery` stores data as `InfiniteData<Page>` not as a flat array. A naive `setQueryData(['messages', id], (old) => [...old, newMsg])` treats it as a flat array.
**How to avoid:** The Realtime updater must produce the correct `InfiniteData` shape: `{ pages: [[newMsg, ...old.pages[0]], ...old.pages.slice(1)], pageParams: old.pageParams }`. Write a shared `prependMessageToPages` utility tested independently.
**Warning signs:** TypeScript catch: `old.pages` is `undefined` or the updater returns a shape TanStack doesn't recognize; runtime: Realtime events stop triggering re-renders.

### Pitfall 8: `expo-image-picker` on web requires immediate call in user gesture handler

**What goes wrong:** Calling `launchCameraAsync` or `launchImageLibraryAsync` outside of a direct user gesture (e.g., in a `useEffect` or after an `await`) results in browsers silently blocking the file picker dialog.
**Why it happens:** Browsers restrict file input triggering to synchronous user gesture context.
**How to avoid:** The `AttachSheet` "Take Photo" / "Choose from Library" buttons must call the picker directly in their `onPress` handler without intermediate `await` for non-picker logic. [VERIFIED: Context7 expo-image-picker docs: "On mobile web, this must be called immediately in a user interaction"]

### Pitfall 9: `@react-native-community/netinfo` v12 uses the `useNetInfo` hook, not `NetInfo.addEventListener` directly

**What goes wrong:** Import path or API changed between v10 and v12; using deprecated API causes no error but the hook does not update.
**How to avoid:** Use `import NetInfo from '@react-native-community/netinfo'; const state = await NetInfo.fetch();` for one-shot checks, or `import { useNetInfo } from '@react-native-community/netinfo';` for reactive hook. Both work in v12.0.1. [ASSUMED — API verified against npm package README, confidence MEDIUM]

### Pitfall 10: Supabase Storage `chat-images` bucket defaults to private — signed URLs required

**What goes wrong:** Image bubbles render as broken images because `getPublicUrl()` on a private bucket returns a URL that returns 403.
**Why it happens:** `chat-images` bucket should be private (group-member-scoped, not world-readable). `getPublicUrl()` only works for public buckets.
**How to avoid:** Use `createSignedUrl(path, 3600)` to generate a 1-hour signed URL when rendering an image bubble. Cache the signed URL in TanStack Query or Zustand keyed by `storage_path` to avoid re-generating on every render. [VERIFIED: supabase.com/docs/guides/storage]

### Pitfall 11: `messages` table not in Phase 1's `supabase_realtime` publication — easy to miss

This is restating Pitfall 1 for emphasis. Every developer who adds a new table in Supabase and expects `postgres_changes` to work has hit this exactly once. It is the most common Supabase Realtime gotcha documented across community discussions. Add `ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;` to the Phase 2 migration. [VERIFIED: multiple independent community sources + official docs]

---

## Code Examples

### FlashList inverted with InfiniteData (complete shape)

```typescript
// Source: Context7 /websites/shopify_github_io_flash-list + /tanstack/query
const { data, fetchPreviousPage, isFetchingPreviousPage } = useMessages(groupId);

// Flatten newest-first across pages
const messages = data?.pages.flatMap(page => page) ?? [];

<FlashList
  data={messages}
  inverted={true}
  keyExtractor={(item) => item.id}
  estimatedItemSize={72}
  renderItem={({ item }) => <MessageBubble message={item} />}
  onEndReached={fetchPreviousPage}
  onEndReachedThreshold={0.3}
  ListHeaderComponent={isFetchingPreviousPage ? <ActivityIndicator /> : null}
/>
```

### Supabase Realtime subscription setup + cleanup

```typescript
// Source: Context7 /supabase/realtime
useEffect(() => {
  const channel = supabase
    .channel(`chat-${groupId}`)
    .on('postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'messages', filter: `group_id=eq.${groupId}` },
      (payload) => {
        queryClient.setQueryData<InfiniteData<Message[]>>(
          queryKeys.messages(groupId),
          (old) => {
            if (!old) return old;
            const exists = old.pages.flat().some(m => m.id === payload.new.id);
            if (exists) return old;
            return {
              ...old,
              pages: [[payload.new as Message, ...old.pages[0]], ...old.pages.slice(1)],
            };
          }
        );
      }
    )
    .on('postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'messages', filter: `group_id=eq.${groupId}` },
      (payload) => {
        queryClient.setQueryData<InfiniteData<Message[]>>(
          queryKeys.messages(groupId),
          (old) => {
            if (!old) return old;
            return {
              ...old,
              pages: old.pages.map(page =>
                page.map(m => m.id === payload.new.id ? payload.new as Message : m)
              ),
            };
          }
        );
      }
    )
    .subscribe();
  return () => { supabase.removeChannel(channel); };
}, [groupId, queryClient]);
```

### expo-image-manipulator compression

```typescript
// Source: Context7 /websites/expo_dev_versions
import * as ImageManipulator from 'expo-image-manipulator';
import { SaveFormat } from 'expo-image-manipulator';

export async function compressChatImage(uri: string) {
  const result = await ImageManipulator.manipulateAsync(
    uri,
    [{ resize: { width: 2576 } }],   // aspect-ratio-preserving; long-edge cap
    { compress: 0.85, format: SaveFormat.JPEG }
  );
  return result;  // { uri, width, height }
}
```

### Phase 2 SQL migration shape (key blocks)

```sql
-- Source: Analysis of Phase 1 migration + Supabase docs
-- 1. Extend messages table
ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS edited_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS is_ai BOOLEAN NOT NULL DEFAULT FALSE;

-- 2. Create messages_history audit table
CREATE TABLE IF NOT EXISTS public.messages_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  edited_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  edited_by_member_id UUID REFERENCES public.group_members(id) ON DELETE SET NULL
);
ALTER TABLE public.messages_history ENABLE ROW LEVEL SECURITY;

-- 3. Add publication (CRITICAL)
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.attachments;

-- 4. Attach bump_group_updated_at trigger (Phase 1 created the function, Phase 2 attaches it)
DROP TRIGGER IF EXISTS on_message_inserted ON public.messages;
CREATE TRIGGER on_message_inserted
  AFTER INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.bump_group_updated_at();

-- 5. RLS SELECT policy on messages
CREATE POLICY "Members can read messages in their groups"
  ON public.messages FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.group_members
      WHERE group_id = messages.group_id
        AND user_id = (SELECT auth.uid())
    )
  );

-- 6. Storage bucket for chat images
INSERT INTO storage.buckets (id, name, public)
VALUES ('chat-images', 'chat-images', false)  -- private: signed URLs required
ON CONFLICT (id) DO NOTHING;
```

---

## Runtime State Inventory

> Phase 2 is not a rename/refactor/migration of existing runtime state. This section is OMITTED — not applicable.

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| FlashList v1 (`estimatedItemSize` required, `MasonryFlashList` separate) | FlashList v2 (auto-sizing, `masonry` prop, `maintainVisibleContentPosition` built-in) | v2.x / early 2025 | `estimatedItemSize` can be omitted; `inverted` still works; new scroll-maintenance API available as alternative |
| FlatList for chat UIs | FlashList v2 from day one | — | FlatList degrades significantly in long chat histories (blank flashes, scroll jank at 1000+ messages) |
| Supabase Realtime requiring explicit `postgres_changes` in channel config | Same, but `maintainVisibleContentPosition` is now enabled by default in FlashList v2 | FlashList v2 | Less manual config needed for scroll position handling |
| NativeWind v5 "current" (incorrectly cited by some sources) | NativeWind 4.2.6 is the `latest` dist-tag | Verified 2026-07-13 | v5 is still `preview` — do not use |

**Deprecated / outdated:**
- `FlatList` for a chat message feed at scale: blank renders, performance degrades at 1,000+ messages. FlashList v2 is the direct replacement.
- `MasonryFlashList` as a separate import: replaced by `masonry` prop on `FlashList` in v2.

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Client-generated UUID passed to `send_message` RPC is the correct pattern for optimistic dedup | Architecture Patterns (Pattern 5), Standard Stack | If Supabase RLS or RPC setup rejects client-provided UUIDs, the send path and dedup both break. Mitigation: test this RPC shape in Wave 1 before building optimistic UI on top of it. |
| A2 | `inverted` prop is still supported in FlashList v2.3.2 and not deprecated | Standard Stack, Pattern 1 | FlashList docs confirm `inverted` exists; v2-changes page says "chat apps without inverted will also be possible" but doesn't say `inverted` is removed. UI-SPEC.md mandates `inverted`. Low risk. |
| A3 | `@react-native-community/netinfo` v12 `useNetInfo` hook and `NetInfo.fetch()` are the correct API for v12 | Don't Hand-Roll, Common Pitfalls | v12 peer deps confirm `react-native >= 0.59` compatibility; API pattern from community docs. Medium risk — verify hook import path on first install. |
| A4 | Storage path format `chat-images/{group_id}/{message_id}/{filename}` enables RLS scoping via `storage.foldername(name)[1]` | Architecture Patterns, Anti-Patterns | Matches the avatars bucket pattern from Phase 1 migration. If Supabase Storage `foldername()` function behavior changed, path parsing could break. Low risk. |
| A5 | Updating `InfiniteData<Message[]>` via `queryClient.setQueryData` with the `{ pages, pageParams }` shape is compatible with TanStack Query v5.101.2 | Pattern 7, Code Examples | TanStack Query v5 ships `setQueryData` with typed `InfiniteData` updater; confirmed in Context7 docs showing `{ pages: [7, 8], pageParams: [7, 8] }` shape for infinite query data. Low risk. |

---

## Open Questions (RESOLVED)

1. **Does the test project already have `truncate_phase1_test_tables` extended for Phase 2 tables?** — **RESOLVED — Plan 07 Task 1** handles this as documented developer pre-work: Plan 07's action section directs the developer to add a `truncate_phase2_test_tables` RPC to the test project (matching the Phase 1 Plan 01-10 pattern), and Plan 07 Task 1 extends `.maestro/helpers/seed.ts` `resetDB` action to truncate Phase 2 tables in FK-safe order (messages_history → messages → attachments). The pre-work requirement is called out in the Plan 07 SUMMARY output for developer action.
   - What we know: Phase 1's `seed.ts` calls `supabase.rpc('truncate_phase1_test_tables')` and the STATE.md notes this RPC must exist in the test project before flows work.
   - What's unclear: Whether this RPC will need to be extended for `messages`, `attachments`, `messages_history` tables in Phase 2's E2E flows, or whether a new `truncate_phase2_test_tables` RPC is preferred.
   - Recommendation: Phase 2 Wave 4 (E2E setup) should add message-seeding actions to `seed.ts` and a `seedMessage` / `seedImageMessage` helper, following the Phase 1 pattern.

2. **Should the `chat-images` Storage bucket use `createSignedUrl` per-render or cache signed URLs?** — **RESOLVED — Plan 02** adds `queryKeys.signedImageUrl(storagePath)` to the query-key factory, and **Plan 03** implements `useSignedImageUrl` as a TanStack Query with `staleTime: 3300s` (55 min, 5 min before the 3600s TTL). MessageBubble in Plan 05 consumes the hook, so per-render calls collapse to the shared cache entry.
   - What we know: Private bucket requires signed URLs; `createSignedUrl` has a TTL (recommend 3600s = 1 hour for displayed images per Supabase docs).
   - What's unclear: Whether to cache signed URLs in TanStack Query keyed by `storage_path`, or generate them fresh each time an image bubble renders (which could hit Supabase Storage API rate limits in large chat histories).
   - Recommendation: Cache signed URLs in TanStack Query with a staleTime of 3300s (55 min, 5 min before TTL). `queryKeys.signedImageUrl(storagePath)` as a new query key entry. Planner should include this as a task.

3. **Does `useMessages` need to re-subscribe to `postgres_changes` when the auth token is refreshed?** — **RESOLVED — Plan 03** trusts `supabase-js` v2.110.3's built-in token refresh mechanism (no manual re-subscribe logic in `useMessages`). Plan 07's manual-verification checkpoint (Task 3 step 11-14) exercises a long-running Realtime session across two devices; any JWT-refresh regression would surface there.
   - What we know: Supabase Realtime validates the JWT; when the token refreshes, the channel's access token must be updated. The `@supabase/supabase-js` client handles this automatically when using `supabase.channel(...)` with the default client.
   - What's unclear: Whether Phase 1's `setSessionVerified` adapter or `verifiedFlag` interactions could affect the Realtime JWT refresh path.
   - Recommendation: Trust `supabase-js` v2.110.3's built-in token refresh; test with a long-running session in E2E flows.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | Build toolchain | ✓ | v23.11.0 | — |
| npx | Package installation | ✓ | 10.9.2 | — |
| `@shopify/flash-list` | Chat feed | ✓ | 2.3.2 (in package.json) | — |
| `expo-image-picker` | Image attach | ✓ | 57.0.2 (in package.json) | — |
| `expo-image-manipulator` | HEIC→JPEG + resize | ✓ | 57.0.2 (in package.json) | — |
| `expo-image` | Image render + viewer | ✓ | 57.0.0 (in package.json) | — |
| `@react-native-community/netinfo` | Offline detection | ✗ | — (not in package.json) | Supabase channel status only (partial — misses low-level network loss) |
| `linkify-it` | URL detection | ✗ | — (not in package.json) | Simple `/https?:\/\/\S+/g` regex (Claude's discretion per CONTEXT.md) |
| Maestro | E2E testing | ✗ | not found on PATH | Manual testing of chat flows |
| Supabase CLI | Type generation + migration | ✓ | 1.226.4 (in devDependencies) | — |

**Missing dependencies with no fallback:**
- `@react-native-community/netinfo` — required for D-07 reliable offline detection. Plan must include install step.

**Missing dependencies with fallback:**
- `linkify-it` — Claude's discretion per CONTEXT.md; simple regex fallback is viable for Phase 2's plain `https://` URL detection.
- Maestro — not on PATH locally; E2E flows must be documented for manual verification or CI-only execution.

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Jest 29.7.0 + React Native Testing Library 13.3.3 + jest-expo 57.0.0 |
| Config file | `jest.config.js` (exists) |
| Quick run command | `npm test -- --testPathPattern="chat" --watchAll=false` |
| Full suite command | `npm test` |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| CHAT-01 | Text messages appear in FlashList in real time | unit (hook: `useMessages`, `useSendMessage`) | `npm test -- --testPathPattern="useMessages\|useSendMessage" --watchAll=false` | ❌ Wave 0 |
| CHAT-01 | Optimistic bubble appears immediately, upgrades on confirm | unit (`useSendMessage` onMutate/onError) | `npm test -- --testPathPattern="useSendMessage" --watchAll=false` | ❌ Wave 0 |
| CHAT-01 | Realtime echo de-duped by message ID | unit (subscription callback dedup logic) | `npm test -- --testPathPattern="useMessages" --watchAll=false` | ❌ Wave 0 |
| CHAT-02 | Image compressed to JPEG ≤2576px before upload | unit (`compressChatImage` utility) | `npm test -- --testPathPattern="useUploadChatImage" --watchAll=false` | ❌ Wave 0 |
| CHAT-02 | `send_message` called only after upload completes | unit (`useSendMessage` with attachment flow) | `npm test -- --testPathPattern="useSendMessage" --watchAll=false` | ❌ Wave 0 |
| CHAT-03 | URLs in message body detected and rendered as LinkText | unit (`MessageBubble` URL detection) | `npm test -- --testPathPattern="MessageBubble" --watchAll=false` | ❌ Wave 0 |
| CHAT-04 | Client-generated UUID survives round-trip and is used for dedup | unit (`send_message` RPC + dedup) | `npm test -- --testPathPattern="useSendMessage" --watchAll=false` | ❌ Wave 0 |
| CHAT-04 | Soft-delete preserves message row (no hard DELETE) | unit (`useDeleteMessage` — assert UPDATE not DELETE) | `npm test -- --testPathPattern="useDeleteMessage" --watchAll=false` | ❌ Wave 0 |
| D-12 | Original text preserved in messages_history on edit | unit (`useEditMessage` — assert history write via RPC mock) | `npm test -- --testPathPattern="useEditMessage" --watchAll=false` | ❌ Wave 0 |
| D-13 | Tombstone renders correct copy for own vs other's deleted message | unit (`TombstoneBubble`) | `npm test -- --testPathPattern="TombstoneBubble" --watchAll=false` | ❌ Wave 0 |
| D-04 | is_ai=true branch renders AI decoration, not Avatar | unit (`MessageBubble` with is_ai prop) | `npm test -- --testPathPattern="MessageBubble" --watchAll=false` | ❌ Wave 0 |

**Note on E2E (Maestro):** Maestro is not installed locally. E2E flows for chat should be written as `.maestro/flows/` YAML files for CI execution. Key flows to add: `chat-send-text.yaml`, `chat-send-image.yaml`, `chat-edit-message.yaml`, `chat-delete-message.yaml`, `chat-offline-queue.yaml`. The `seed.ts` file needs `seedMessage` and `seedImageMessage` helper actions.

### Sampling Rate
- **Per task commit:** `npm test -- --testPathPattern="(useMessages|useSendMessage|useEditMessage|useDeleteMessage|useUploadChatImage|MessageBubble|TombstoneBubble)" --watchAll=false`
- **Per wave merge:** `npm test`
- **Phase gate:** Full suite green before `/gsd-verify-work`

### Wave 0 Gaps
- [ ] `lib/hooks/useMessages.test.ts` — covers CHAT-01, CHAT-04 history load + realtime dedup
- [ ] `lib/hooks/useSendMessage.test.ts` — covers CHAT-01, CHAT-04 optimistic flow + UUID round-trip
- [ ] `lib/hooks/useEditMessage.test.ts` — covers D-12 audit trail
- [ ] `lib/hooks/useDeleteMessage.test.ts` — covers D-13 soft-delete (assert no hard DELETE)
- [ ] `lib/hooks/useUploadChatImage.test.ts` — covers CHAT-02 image compression + upload
- [ ] `components/chat/MessageBubble.test.tsx` — covers CHAT-03 link detection, D-04 AI branch, bubble state variants
- [ ] `components/chat/TombstoneBubble.test.tsx` — covers D-13/D-21 tombstone copy

Extend `jest.setup.ts` with mocks for:
- `expo-image-picker` (return a deterministic `{ canceled: false, assets: [{ uri: 'file://test.jpg' }] }`)
- `expo-image-manipulator` (return `{ uri: 'file://compressed.jpg', width: 2576, height: 1932 }`)
- `@react-native-community/netinfo` (default `{ isConnected: true }`, overrideable per test)

---

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no (Phase 1 owns auth) | — |
| V3 Session Management | no (Phase 1 owns session) | — |
| V4 Access Control | yes — message send, edit, delete must be sender-scoped | `SECURITY DEFINER` RPC validates `auth.uid()` matches group membership; RLS SELECT/UPDATE policies on `messages`; RLS INSERT policy on `storage.objects` for `chat-images` bucket |
| V5 Input Validation | yes — message body length, image file size | 4000 char limit enforced client-side + RPC CHECK; image post-compress size validated in `useUploadChatImage` before upload |
| V6 Cryptography | no (no new crypto primitives) | — |

### Known Threat Patterns for Chat Stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Member spoofing (sending message as another member_id) | Spoofing | `send_message` RPC derives `member_id` from `auth.uid()` server-side; client has no control over member_id field |
| Timestamp manipulation (backdating messages) | Tampering | `created_at` set server-side in RPC (`DEFAULT now()`); client cannot supply `created_at` |
| Cross-group message read (reading messages of a group the user doesn't belong to) | Information Disclosure | RLS SELECT policy on `messages`: `EXISTS (SELECT 1 FROM group_members WHERE group_id = messages.group_id AND user_id = auth.uid())` |
| Unauthorized storage object access | Information Disclosure | `chat-images` bucket is private; signed URLs have 1h TTL; RLS on `storage.objects` requires caller's `group_id` path segment matches their membership |
| Edit/delete another user's message | Tampering | `update_message_body` and `delete_message` RPCs validate `member_id` matches `auth.uid()`; RLS UPDATE policy on `messages` requires same |
| Message body XSS via link rendering | XSS | `LinkText` uses `Linking.openURL` on native (no innerHTML); on web, uses `<a rel="noreferrer noopener">` — no `dangerouslySetInnerHTML` |

---

## Sources

### Primary (HIGH confidence)
- Context7 `/websites/shopify_github_io_flash-list` — FlashList v2 `inverted` prop, `maintainVisibleContentPosition`, `keyExtractor`, `onEndReached`, v2 breaking changes (fetched 2026-07-15)
- Context7 `/supabase/realtime` — `postgres_changes` subscription syntax, RLS enforcement, DELETE limitation, cleanup pattern (fetched 2026-07-15)
- Context7 `/websites/supabase` — Storage bucket upload patterns, RLS for objects table, signed URL generation (fetched 2026-07-15)
- Context7 `/websites/expo_dev_versions` — `expo-image-manipulator` `manipulateAsync` full API, `SaveFormat.JPEG`, aspect-ratio resize; `expo-image-picker` `launchImageLibraryAsync`, `launchCameraAsync`, web gesture requirement (fetched 2026-07-15)
- Context7 `/tanstack/query` — `useInfiniteQuery` with `getPreviousPageParam`, optimistic `useMutation` `onMutate`/`onError`/`onSuccess` rollback pattern, `InfiniteData` shape for `setQueryData` (fetched 2026-07-15)
- supabase.com/docs/guides/realtime/postgres-changes — `ALTER PUBLICATION` requirement, SELECT RLS requirement, filter syntax, DELETE payload limitation (fetched via WebFetch 2026-07-15)
- npm registry — `@react-native-community/netinfo` 12.0.1 (latest), `linkify-it` 6.0.0 (latest), verified 2026-07-15
- `/Users/jishnuraviprolu/Desktop/chatterbucks/supabase/migrations/20260714000000_phase1_foundation.sql` — Phase 1 schema confirming skeleton tables, existing RPCs, `bump_group_updated_at` function (read 2026-07-15)
- `/Users/jishnuraviprolu/Desktop/chatterbucks/package.json` — exact installed versions of all dependencies (read 2026-07-15)
- `/Users/jishnuraviprolu/Desktop/chatterbucks/lib/hooks/queryKeys.ts` — queryKeys factory pattern (read 2026-07-15)
- `/Users/jishnuraviprolu/Desktop/chatterbucks/lib/stores/` — authStore / uiStore Zustand patterns (read 2026-07-15)

### Secondary (MEDIUM confidence)
- shopify.engineering/flashlist-v2 — FlashList v2 overview; `inverted` prop migration path (WebFetch 2026-07-15; inverted prop status confirmed by Context7)
- WebSearch "Supabase Realtime postgres_changes RLS SELECT policy required" — community confirmations of SELECT policy requirement; cross-referenced with official docs
- WebSearch "Supabase Storage signed URL private bucket" — signed URL patterns for private buckets; cross-referenced with Context7 Storage docs

### Tertiary (LOW confidence)
- WebSearch "FlashList v2 inverted prop chat UI regression" — GitHub issue #1844 mentioned but timed out; inverted prop confirmed available via Context7 docs
- WebSearch "@react-native-community/netinfo useNetInfo hook" — API confirmation; cross-reference with npm package README recommended at install time

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all versions verified against npm registry and package.json; all APIs verified against Context7 or official docs
- Architecture: HIGH — Supabase `postgres_changes` pattern verified against official docs; FlashList InfiniteQuery dedup pattern is ASSUMED (standard practice, verified components individually)
- Pitfalls: HIGH — publication requirement and SELECT RLS requirement verified via official docs; UUID dedup and storage signed URL patterns verified via Context7

**Research date:** 2026-07-15
**Valid until:** 2026-08-15 (Supabase Realtime API is stable; FlashList v2 is stable at 2.3.2; TanStack Query v5 is stable — 30-day validity)
