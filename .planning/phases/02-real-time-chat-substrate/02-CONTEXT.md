# Phase 2: Real-Time Chat Substrate - Context

**Gathered:** 2026-07-15
**Status:** Ready for planning

<domain>
## Phase Boundary

Group members can talk in real time inside `/groups/[id]/chat` — sending text messages, sharing images (receipt/bill photos), and sharing links — with every message individually and permanently addressable so Phase 4's AI participant can cite specific messages. Phase 2 turns the Chat tab from an empty state (Phase 1 stub) into a live chat that behaves like iMessage/WhatsApp on the send/receive side and respects the trust-model invariant that AI citations never rot silently.

Requirements covered: CHAT-01 (text real-time), CHAT-02 (image sharing), CHAT-03 (link sharing), CHAT-04 (stable message ID — already satisfied at schema level in Phase 1, this phase preserves it end-to-end in the send/receive path).

Explicit non-scope for this phase (all documented in REQUIREMENTS.md as Phase 7):
- CHAT-05 presence ("who's online")
- CHAT-06 typing indicators
- CHAT-07 "AI is working" indicator

Also non-scope: reactions/emoji, read receipts, @mentions, voice messages, threading/replies, message search, forwarding, message reactions, chat export.

</domain>

<decisions>
## Implementation Decisions

### Message Layout & Shape

- **D-01 — Bubble alignment (iMessage-style):** Own messages right-aligned in accent color (`#007AFF`); other members' messages left-aligned with an Avatar (initials fallback per Phase 1) + sender name shown above the bubble. Familiar pattern, easy to scan sender at a glance in trip-sized groups.
- **D-02 — Timestamp display (grouped time bursts):** A time header (e.g. `10:47 AM`) appears above a burst of messages. Per-bubble timestamps not shown — reduces visual noise. iMessage pattern. Rule: new header when >15 minutes have elapsed since the previous message, OR when the date changes (then show `Yesterday`, `Wednesday`, `July 12`, etc.).
- **D-03 — Sender name display:** In an other-member burst, the sender name is shown ONCE above the first bubble in the burst, not repeated on subsequent bubbles from the same sender. Own bubbles never show a name.
- **D-04 — AI-sent message visual treatment (locked NOW, honored in Phase 4):** AI messages get their own visual treatment — no user Avatar, a small robot/spark icon (icon TBD in UI-SPEC), subtle background tint, sender label `"ChatterBucks AI"`. Trust-model requirement: users MUST always know when the AI is talking. Phase 2's schema and render logic anticipate this by treating `member_id` NULL (or a reserved AI sentinel) as the AI-authored case, so Phase 4 can drop AI messages into the same table without a migration.

### Send Flow

- **D-05 — Optimistic UI:** Message bubble appears in the sender's chat immediately with a subtle "sending" state (grey clock icon or opacity ~60%), then upgrades to "sent" (dark bubble, no icon) when Supabase confirms the insert. Realtime broadcast then delivers to other members. iMessage/WhatsApp/Signal parity — feels instant.
- **D-06 — Send failure handling (red bang + tap to retry):** If the server rejects (network drop, RLS reject, validation fail), the bubble stays visible with a red `!` icon. Tap opens a "Retry / Delete" menu. Message stays locally until user acts — no silent loss.
- **D-07 — Offline behavior (read-only cache + queued send):** Cached messages visible when offline (from local store / TanStack Query cache). Compose input still works; typed messages queue locally as "pending" bubbles with a subtle "You're offline — will send when reconnected" banner. When connection returns, queue flushes in order. Bubble state transitions: `queued → sending → sent` (or `queued → sending → failed`).

### Image Upload UX

- **D-08 — Attach button surface (bottom sheet):** Tapping the attach button in the compose bar opens a bottom `Sheet` (Phase 1 primitive) with two big buttons: `Take Photo` + `Choose from Library`. Works on web via `input[type=file][accept=image/*][capture=environment]` for camera + separate button for gallery.
- **D-09 — One image per message:** Each image = its own message with the image as the whole bubble. Simplifies Phase 4 AI extraction (one receipt = one message = one citation target) and matches messaging norms for bill-splitting scenarios.
- **D-10 — Preview + optional caption before send:** After picking an image, a preview screen shows the image + an optional text input (caption). Two buttons: `Send` + `Cancel`. Prevents wrong-photo/wrong-group sends and lets users add context that helps the AI (e.g. "this is dinner — split 4 ways").
- **D-11 — Compression (2576px long edge, JPEG):** Client-side pre-upload resize to ≤2576px long edge; convert HEIC → JPEG (iOS default is HEIC; Claude vision accepts only JPEG/PNG/GIF/WebP per CLAUDE.md stack notes). Quality ~85%. Matches Claude Sonnet 5's high-res vision tier ceiling — saves Storage bill + upload latency + AI processing tokens; visually indistinguishable for receipts.

### Edit / Delete Policy (Cross-Phase Critical — AI Citation Integrity)

- **D-12 — Edit allowed anytime with 'edited' marker:** User can edit their own text messages any time. Bubble shows a small `edited` label below (Telegram/Signal pattern). Original text preserved in a `messages_history` audit table (new — Phase 2 lands the schema) for AI citation resolution: Phase 4's citations point to `message_id` + `edited_at`-snapshot, so when the AI cites "the message that said $40," the citation resolves against the historical text, not the current text.
- **D-13 — Delete with tombstone (soft-delete):** User deletes their own message; a small placeholder `"This message was deleted"` remains in the timeline. Row stays in DB via a `deleted_at TIMESTAMPTZ` column (soft-delete). AI citations that pointed to the message do NOT 404 — they resolve to `"[source removed]"` in the citation preview, preserving the audit trail. Matches WhatsApp/Signal "deleted by sender" pattern.
- **D-14 — Attachments same policy as text:** Editing an image message = editing its caption only (image itself immutable once uploaded — replacing = a new message). Delete leaves the same tombstone. Original image stays in Supabase Storage until a future purge cron sweeps orphaned blobs (Phase 8+ concern).
- **D-15 — Permission (sender-only):** Only the message author can edit or delete their own message. Matches D-11 (Phase 1) peer model — no admin/owner split. RLS policy: `UPDATE`/`DELETE` allowed only when `auth.uid()` matches the message's `member_id → group_members.user_id`.

### Realtime & Chat History (Claude's Discretion — recommended defaults)

- **D-16 — Realtime plumbing:** Use Supabase Realtime `postgres_changes` on the `messages` and `attachments` tables (filtered by `group_id`). WAL-based; the app's TanStack Query cache subscribes on chat-tab mount and unsubscribes on unmount. New INSERT events push into the FlashList head; UPDATE (edits) mutate existing entries in place; soft-DELETE flips the tombstone flag.
- **D-17 — Initial history load:** Fetch the most recent 50 messages on chat-tab mount (paginated by `created_at DESC`). "Load older" via infinite scroll upward using `useInfiniteQuery` — fetch next 50 when scrollback reaches 10 messages from the top.
- **D-18 — Send RPC (not client insert):** Message send goes through a `send_message(group_id, body, attachment_ids)` SECURITY DEFINER RPC — not a raw `insert()`. Reason: server-side validation that `member_id` belongs to the sender (prevents spoofing), server-side setting of `created_at` (prevents timestamp drift), and centralized enforcement that lets Phase 4 attach the same-transaction citation-write when the AI sends.

### Link Handling

- **D-19 — Link rendering (plain clickable in v1):** URLs in message text are detected via regex (basic http/https prefix match), rendered as clickable `LinkText` (Phase 1 primitive) with underline. No auto-preview / OG-tag fetch in Phase 2 — that adds a fetch dependency, privacy considerations (revealing user IP to link targets), and preview-caching infrastructure. Deferred to a future phase if user demand emerges.
- **D-20 — Link security posture:** All external link renders use `rel="noreferrer noopener"` on web (also mitigates the divergence-V follow-up from Phase 1). Native RN `Linking.openURL(url)` is used on native (already whitelisted for http/https in Expo config). No URL rewriting, no shortener stripping — user's link is user's link.

### Deleted / Tombstoned Content Visibility

- **D-21 — Tombstone appearance:** Deleted message renders as a compact italic muted bubble with copy `"This message was deleted."` — no interaction target. Own deleted messages show `"You deleted this message."` (slight variation for self-recognition). No "undo" — deletion is intentional.

### Claude's Discretion

- Exact regex for URL detection in message body (recommend Django's URL regex or `linkify-it` npm; whichever is smaller for RN bundle).
- Compose input single-line vs auto-expanding to multi-line (recommend auto-expand up to 5 lines, then scroll).
- Long-press vs swipe on a message bubble to reveal edit/delete actions (recommend long-press — matches native mobile chat patterns; swipe is claimed for potential Phase-later reply/reactions).
- Copy-message-text action in the long-press menu (recommend include — trivial and universally expected).
- Message send button state (enabled/disabled) based on non-empty body + not currently uploading (recommend disable when input is empty or attach is uploading).
- Placeholder-authored messages: placeholder members can't authenticate, so they physically can't send messages in Phase 2. If Phase 4+ ever wants to backfill "attributed by real user post-claim" messages, that's a Phase 4 problem.
- Exact color / opacity / font-weight of the "sending" state (assume Phase 2 UI-SPEC will lock this).
- Exact tombstone typography (assume Phase 2 UI-SPEC will lock this).
- Whether the AI's "distinct visual treatment" (D-04) uses a colored border, background tint, or a small badge next to the sender name (assume Phase 4's AI-SPEC lands this along with the AI-icon choice).
- Rate limits on message sends per member per group per minute (assume Supabase Realtime defaults suffice for Phase 2; document in plan).
- Character limit on message body (recommend 4000 chars — matches Slack's default, room for long paste without abuse).
- Character limit on caption (recommend 2000 chars).

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project-level (locked scope + rationale)
- `.planning/PROJECT.md` — Core value proposition ("every AI-derived expense traceable back to the exact chat message it came from" — the citation invariant that Phase 2 must physically enable); trust-model constraint (every AI action must be human-overridable and auditable); scope discipline (Phase 2 is chat substrate ONLY, not AI).
- `.planning/REQUIREMENTS.md` — CHAT-01..04 (Phase 2 scope); CHAT-05..07 explicitly deferred to Phase 7.
- `.planning/ROADMAP.md` — Phase 2 goal, dependencies (Phase 1), success criteria.
- `./CLAUDE.md` — Locked stack: Expo SDK 57 + React Native 0.86 + RNW + NativeWind 4.2.6 + Supabase Realtime (`postgres_changes`), `expo-image` (chat image rendering), `expo-image-picker` (camera/gallery), `expo-image-manipulator` (HEIC→JPEG + resize to 2576px), FlashList (chat message virtualization — accumulates thousands of messages, standard `FlatList` degrades).

### Phase 1 artifacts (schema, primitives, and shipped patterns Phase 2 builds on)
- `.planning/phases/01-foundation-auth-groups-onboarding/01-CONTEXT.md` — Locked decisions still in force: D-08 (Chat tab is group-home landing), D-11 (peer permission model — no admin/owner), D-19 (bottom tab bar shell — Chat is already the active tab), D-20 (Members view pattern for placeholder representation which Phase 2's sender-name rendering follows).
- `.planning/phases/01-foundation-auth-groups-onboarding/01-VERIFICATION.md` — Phase 1 completion audit; confirms all Phase 2 dependencies (schema, RLS default-deny, primitives, hooks) are live.
- `supabase/migrations/20260714000000_phase1_foundation.sql` — Schema Phase 2 modifies. Specifically: `messages` and `attachments` tables (skeletons already landed in Phase 1); RLS is ENABLED on both but with NO policies (default-deny) — Phase 2 adds them; `bump_group_updated_at()` function exists but trigger not attached — Phase 2 attaches it to `messages` INSERT so Groups list sort-by-recent-activity actually works.
- `types/database.types.ts` — Generated types Phase 2 hooks import. Regenerate after any Phase 2 migration via `supabase gen types typescript --project-id zafuvmjkzgfixnzqgeex 2>/dev/null > types/database.types.ts` (leading `2>/dev/null` prevents CLI-version-nag stderr from corrupting the file — Phase 1 divergence-log entry).

### Phase 1 UI primitives Phase 2 composes (all under `components/primitives/`)
- `Screen` — chat screen wrapper
- `Avatar` — sender avatar (initials fallback)
- `TextInput`, `Button`, `LinkText` — compose bar
- `Sheet` — attach-menu bottom sheet (D-08)
- `Modal`, `ConfirmScreen` — delete confirmation (destructive-safe backdrop per Phase 1 T-01-05-01)
- `Toast` — send-failure toasts, offline banner
- `EmptyState` — chat empty state (already shipped in Phase 1's `groups/[id]/chat.tsx` — Phase 2 replaces this render path)
- `HelperText` — "You're offline" banner, "sending" state hint

### Phase 1 shipped screens Phase 2 modifies
- `app/(authenticated)/groups/[id]/chat.tsx` — currently a stub with EmptyState. Phase 2 REPLACES the empty branch with the live chat list; keeps the empty state for the "no messages yet" branch when a group is truly empty.
- `.maestro/helpers/seed.ts` — extend with message-seeding actions for Phase 2 E2E flows (Phase 1 landed the pattern).

### External docs (verify current at plan time)
- Supabase Realtime docs (`supabase.com/docs/guides/realtime`) — `postgres_changes` channel setup, per-table subscription, filter syntax (`filter: 'group_id=eq.{id}'`), rate limits (relevant for CHAT-01 real-time success criterion). Note: Supabase Realtime pricing tier caps concurrent connections at ~1,000 — fine for a startup validating this loop, revisit if a single group needs thousands of simultaneous connections (unlikely for trip-sized groups).
- Supabase Storage docs (`supabase.com/docs/guides/storage`) — bucket creation, RLS policies for group-scoped image access, signed URL generation (CHAT-02 attachments). Phase 2 creates a `chat-images` bucket (separate from Phase 1's `avatars` bucket).
- `expo-image-manipulator` docs (`docs.expo.dev/versions/latest/sdk/imagemanipulator`) — HEIC→JPEG conversion + resize (D-11).
- `expo-image-picker` docs — camera + gallery on web + native (D-08).
- `@shopify/flash-list` v2 docs — chat-list virtualization; especially `estimatedItemSize` removal in v2 and the `inverted` prop for chat-scroll-from-bottom pattern.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets (Phase 1 shipped)

- **`messages` table** — stable UUID PK (CHAT-04 already satisfied at schema level); `group_id`, `member_id → group_members.id` FKs; `body TEXT`; `created_at TIMESTAMPTZ`. RLS enabled, NO policies (default-deny). Phase 2 adds policies + `deleted_at`, `edited_at` columns, plus a new `messages_history` audit table (D-12).
- **`attachments` table** — `id`, `message_id → messages.id` FK (CASCADE delete), `storage_path TEXT`, `kind TEXT CHECK IN ('image','link')`, `created_at`. RLS enabled, NO policies (default-deny). Phase 2 adds policies + storage bucket + upload flow.
- **`bump_group_updated_at()` function** — exists; trigger NOT attached yet. Phase 2 attaches `AFTER INSERT ON messages FOR EACH ROW EXECUTE FUNCTION bump_group_updated_at()` so the Groups list D-18 sort-by-most-recent actually reflects chat activity.
- **`expense_citations` table (Phase 4 skeleton)** — already exists with `message_id UUID NOT NULL REFERENCES messages(id) ON DELETE RESTRICT`. The `ON DELETE RESTRICT` is what forces D-13's soft-delete approach — a hard delete would fail once Phase 4 lands citations.
- **13 UI primitives** — Phase 2 composes; no new primitives should be needed.
- **12 TanStack hooks + `queryKeys` factory** — Phase 2 adds ~5 new hooks under the same pattern: `useMessages(groupId)` (paginated query), `useSendMessage`, `useEditMessage`, `useDeleteMessage`, `useUploadChatImage`.
- **`components/primitives/EmptyState.tsx`** — Phase 2's "no messages yet" empty state uses this; also updates the D-08 Chat empty state copy to add subtle "start the conversation" hint.
- **`app/(authenticated)/groups/[id]/_layout.tsx`** — bottom tab bar already renders Chat tab as active default; Phase 2 doesn't touch this.
- **`lib/supabase.ts`** — Realtime client is included in `@supabase/supabase-js@2.110.3`; Phase 2 subscribes via `supabase.channel(...)`.

### Established Patterns

- **RLS-as-sole-authorization** (Shared Pattern 2 from Phase 1 PATTERNS.md) — Phase 2 hooks use NO app-level `.eq('user_id', ...)` filters. RLS policies on `messages`/`attachments` scope visibility by `group_members` membership.
- **SECURITY DEFINER RPCs** for atomic multi-row operations — Phase 2's `send_message` follows this pattern (D-18).
- **Money-safe columns** — N/A for Phase 2, but the invariant persists in `expenses` table (reserved for Phase 3).
- **`group_members.id` indirection** — `messages.member_id` already references `group_members(id)`, not `users(id)`. Phase 2 preserves this.
- **No raw `<div>`, `window.`, `document.`** — Custom ESLint rule from Phase 1 will fail Phase 2's build if broken (Pitfall 10).
- **`react-native-url-polyfill/auto` MUST be first import in `lib/supabase.ts`** — untouched by Phase 2.
- **Optimistic mutation with rollback** — TanStack Query's `useMutation` `onMutate` + `onError` rollback pattern is what implements D-05/D-06. Phase 1's hooks did not need this (all mutations were synchronous confirm-then-render); Phase 2 introduces the pattern.

### Integration Points

- **Supabase Realtime ↔ TanStack Query cache** — subscription callback calls `queryClient.setQueryData([queryKeys.messages(groupId)], updater)` on new events. Unified state (research finding in `.planning/research/STACK.md`).
- **Supabase Storage `chat-images` bucket ↔ Attachments table** — signed URL flow: client uploads image, gets Storage `path`, sends `send_message` RPC with `attachment_paths[]`, RPC creates `attachments` rows. Group-scoped RLS on the bucket (matches Phase 1's `avatars` bucket pattern).
- **Phase 4 downstream integration** — the `messages` + `messages_history` + `expense_citations` shape locked here is what Phase 4's Claude call reads. Phase 2 MUST leave a clean citation surface: stable IDs, edit-history-preserved originals, soft-delete tombstones. The AI's `source_message_ids` field (per CLAUDE.md constraint on schema-enforced citations) resolves against `messages.id`.

### Known Landmines (from Phase 1's RESEARCH.md still applying)

- **Supabase Realtime concurrent connection cap ~1000** — noted, unlikely to hit in trip-sized groups.
- **`postgres_changes` doesn't automatically de-dupe optimistic-UI inserts** — the client already wrote the message locally via optimistic UI; the Realtime broadcast will echo it back. Deduplication key: match by `id` (the optimistic bubble should use the same UUID the server persists — generate UUID client-side, pass to RPC, RPC uses it).
- **`ON DELETE RESTRICT` on `expense_citations.message_id`** — forces soft-delete on messages once Phase 4 lands; Phase 2 could get away with hard delete but MUST NOT because Phase 4 will silently break.

</code_context>

<specifics>
## Specific Ideas

- **AI-message visual distinction locked in Phase 2 schema (D-04):** the visionary user specifically flagged that AI trust demands users always know when the AI is talking. Even though no AI ships until Phase 4, Phase 2 must render messages such that Phase 4 can drop AI-authored rows into the same table without a schema migration. Reserved sentinel: `member_id IS NULL` with a companion `is_ai BOOLEAN` column defaulting FALSE — Phase 4 will populate `is_ai=TRUE` for AI-authored messages. Phase 2 tests should assert that a NULL-member-id row renders correctly (even if only via test seeding for now).
- **Edit history preserved for AI citation resolution (D-12):** the `messages_history` table is not optional — it's the mechanism by which Phase 4's citations to "the message that said $40" continue to resolve to the correct historical text even after the user has edited the message to say "$50". Phase 4 will read `messages_history` when displaying a citation preview, showing both the snapshot the AI cited AND the current text with a subtle "message has been edited since" indicator.
- **Soft-delete tombstone (D-13) is a trust invariant, not a UX choice:** the visionary user's PROJECT.md constraint "every AI-derived expense traceable back to the exact chat message it came from" is what forces the soft-delete over a hard delete. Phase 2's schema and RPC MUST prevent hard delete. This is not negotiable across the phase.
- **Chat is the group-home landing (D-08 carryover from Phase 1):** Phase 1 shipped the Chat tab as default landing with an empty-state stub. Phase 2 replaces the empty-branch render but keeps the same route file (`app/(authenticated)/groups/[id]/chat.tsx`); Phase 1's tab bar (D-19) doesn't change.
- **Compression to 2576px + JPEG (D-11) is the specific bridge to Phase 4:** matches Claude Sonnet 5's high-resolution vision tier ceiling per CLAUDE.md. Uploading at that size means Phase 4 doesn't need to resize server-side before the AI vision call — the image the user sent IS the image the AI reads. This is the specific technical link between Phase 2's client-side image pipeline and Phase 4's Anthropic API.

</specifics>

<deferred>
## Deferred Ideas

- **Message reactions (👍, ❤️, laugh, sad)** — considered as a "make chat feel alive" polish; explicitly out of scope for Phase 2. Revisit post-Phase 4 if AI-message reactions ("thumbs up on the AI's expense proposal") emerge as a natural feedback signal.
- **Read receipts** — deferred to Phase 7 (presence phase) since it's the same technical machinery.
- **@mentions of group members** — deferred. Could be a Phase 4+ enhancement if the AI needs "hey @Sarah, was this your dinner?" clarification pings.
- **Threading / reply-to-specific-message** — deferred to Phase 6 (AI trust / ambiguity / conflict safety). Phase 4's AI extraction could benefit from "the AI clarifying against a specific message" reply threads, but Phase 4 v1 can use plain chat citations without threading.
- **Voice messages / audio** — deferred to a much later polish phase. Adds recording UI, transcription pipeline, and Anthropic doesn't accept audio (as of CLAUDE.md's knowledge cutoff).
- **Message forwarding to other groups** — deferred. Non-trivial cross-group RLS design + not core to the value prop.
- **Message search** — deferred. Add when a group has >1000 messages and search becomes actually useful.
- **Message pinning** — deferred. Not necessary for trip-sized groups.
- **Auto-preview of shared links (OG-tag fetch)** — deferred (D-19). Privacy considerations (leaking user IP to link targets), preview-cache infra, and third-party link-preview service selection all add scope. Plain clickable in v1.
- **Character limit fine-tuning / per-message media limits** — Claude's Discretion for Phase 2 (recommend 4000 body / 2000 caption); revisit if abuse patterns emerge.
- **Undelete / restore** — the D-13 soft-delete is deliberate but not exposed as "undelete" UI. If demand emerges, could add a 15-minute undo window later.
- **Message drafts (persist unfinished typing across screens)** — deferred. Would need per-group draft store; not a Phase 2 concern.
- **Chat export / archive to PDF/CSV** — deferred. Useful post-launch for compliance / receipts-for-taxes scenarios; not a Phase 2 concern.
- **AI-message "editing" (AI corrects its own prior extraction)** — Phase 4/6 concern. The AI in Phase 4 corrects expenses by UPDATE-ing the expense row, not by editing its prior chat message. Phase 2 doesn't need to plan for this.
- **Presence, typing indicators, "AI is working" indicator** — explicitly Phase 7 (CHAT-05/06/07 in REQUIREMENTS.md).

</deferred>

---

*Phase: 02-real-time-chat-substrate*
*Context gathered: 2026-07-15*
