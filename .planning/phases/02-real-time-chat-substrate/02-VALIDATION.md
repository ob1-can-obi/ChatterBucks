---
phase: 02
slug: real-time-chat-substrate
status: complete
nyquist_compliant: true
wave_0_complete: true
created: 2026-07-14
revised: 2026-07-15
---

# Phase 02 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.
> Plans 01-06 rows pre-populated at plan-time (revision-mode fix); Plan 07 rows are added
> during Plan 07 Task 2 execution (which also flips `nyquist_compliant: true`).

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Jest 29.7.0 + React Native Testing Library 13.3.3 + jest-expo 57.0.0 (+ Maestro for E2E once installed) |
| **Config file** | `jest.config.js` (exists — Phase 1 landed) |
| **Quick run command** | `npm test -- --testPathPattern="(chat\|messages\|Message)" --watchAll=false` |
| **Full suite command** | `npm test` |
| **Estimated runtime** | ~35 seconds full suite (Phase 1 + Phase 2 combined) |

---

## Sampling Rate

- **After every task commit:** Run `npm test -- --testPathPattern="{targeted pattern}" --watchAll=false`
- **After every plan wave:** Run `npm test` (full suite)
- **Before `/gsd-verify-work`:** Full suite must be green + Maestro flows either green (CI) or manually verified
- **Max feedback latency:** ~35 seconds (full suite)

---

## Per-Task Verification Map

Test-command source: `02-RESEARCH.md` Validation Architecture section + per-plan `<verify><automated>` blocks.

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 02-01-01 | 01 | 1 | CHAT-01, CHAT-02, CHAT-04 | T-02-01-* (Plan 01 threat model) | Migration lands: RLS SELECT/UPDATE policies + no DELETE policy on messages; send_message/update_message_body/delete_message SECURITY DEFINER RPCs; supabase_realtime publication includes messages + attachments; chat-images bucket private with group-scoped RLS | integration (SQL migration + type regeneration) | `supabase db push && npx supabase gen types typescript --project-id zafuvmjkzgfixnzqgeex 2>/dev/null > types/database.types.ts && grep -q "messages_history" types/database.types.ts` | ✅ (migration file will be authored in this task) | ⬜ pending |
| 02-02-01 | 02 | 1 | CHAT-01, CHAT-03 | — (scaffolding — no direct threat surface) | Zustand offline queue + linkify-it util + jest mocks scaffolded; queryKeys extended for messages + signedImageUrl | unit (utility + store) | `npm test -- --testPathPattern="(chatQueueStore\|detectLinks)" --watchAll=false` | ❌ W0 (Task creates the test files) | ⬜ pending |
| 02-03-01 | 03 | 2 | CHAT-01, CHAT-04 | T-02-03-01 optimistic dedup (Plan 03 threat model) | useMessages InfiniteQuery + Realtime subscription with UUID dedup (Pitfall 3); useSendMessage optimistic mutation with rollback | unit (hook + mock supabase channel) | `npm test -- --testPathPattern="(useMessages\|useSendMessage\|useSignedImageUrl)" --watchAll=false` | ❌ W0 (Task creates) | ⬜ pending |
| 02-04-01 | 04 | 2 | CHAT-02, CHAT-04 | T-02-04-* (edit/delete/upload authz) | useEditMessage writes messages_history via RPC (D-12); useDeleteMessage soft-delete via RPC (D-13, NEVER hard DELETE); useUploadChatImage runs ImageManipulator SaveFormat.JPEG unconditionally (Pitfall 6) | unit (hook + mock supabase RPC + Storage) | `npm test -- --testPathPattern="(useEditMessage\|useDeleteMessage\|useUploadChatImage)" --watchAll=false` | ❌ W0 (Task creates) | ⬜ pending |
| 02-05-01 | 05 | 3 | CHAT-01, CHAT-02, CHAT-04 | — (presentational; no direct threat surface) | TombstoneBubble / TimeSeparator / SenderLabel / AiMessageDecoration ship with verbatim UI-SPEC copy + primitive composition | unit (RTL render) | `npm test -- --testPathPattern="(TombstoneBubble\|TimeSeparator\|SenderLabel\|AiMessageDecoration)" --watchAll=false` | ❌ W0 (Task creates) | ⬜ pending |
| 02-05-02 | 05 | 3 | CHAT-01, CHAT-02, CHAT-03, CHAT-04 | T-02-05-01 XSS via body, T-02-05-02 AI spoofing, T-02-05-03 tombstone bypass, T-02-05-06 web link Referer / window.opener leakage | MessageBubble delegates to TombstoneBubble on deleted_at; renders AI branch on is_ai; body via RN Text (no HTML); D-20 web branch renders `<a rel="noreferrer noopener" target="_blank">` inline (LinkText primitive unchanged); image bubbles use useSignedImageUrl | unit (RTL render + Platform.OS mock for D-20 web/native branches) | `npm test -- --testPathPattern="MessageBubble" --watchAll=false` | ❌ W0 (Task creates) | ⬜ pending |
| 02-06-01 | 06 | 3 | CHAT-01, CHAT-02 | T-02-06-01 char-limit DoS, T-02-06-02 web picker gesture, T-02-06-03 orphan attachments, T-02-06-05 empty-edit-body | ComposeBar compose-mode disabled-state logic + 4000 char limit + char-count hint; ComposeBar edit-mode variant (editingMode + initialBody + onDiscardEdit) delivers D-12 UI (Editing label, Save Edit / Discard Edit, Edit message… placeholder, attach hidden); AttachSheet direct-onPress picker calls (Pitfall 8) | unit (RTL render + fireEvent + Platform.OS assumed native for compose) | `npm test -- --testPathPattern="(ComposeBar\|AttachSheet)" --watchAll=false` | ❌ W0 (Task creates) | ⬜ pending |
| 02-06-02 | 06 | 3 | CHAT-01, CHAT-02 | T-02-06-01 caption-length DoS, T-02-06-04 image URI logging | ImagePreviewScreen with 2000-char caption limit + Send / Discard Image CTAs; OfflineBanner renders exact UI-SPEC copy; NewMessageButton with U+2193 arrow + Jump-to-newest a11y label | unit (RTL render) | `npm test -- --testPathPattern="(ImagePreviewScreen\|OfflineBanner\|NewMessageButton)" --watchAll=false` | ❌ W0 (Task creates) | ⬜ pending |
| 02-07-01 | 07 | 4 | CHAT-01, CHAT-02, CHAT-03, CHAT-04 | T-02-07-01/02/03/08 | chat.tsx screen wires all 10 Phase 2 components + 5 hooks; ComposeBar edit-mode via editingMode/initialBody/onDiscardEdit (D-12); delete Modal verbatim "Delete message?" (D-13); offline queue via useNetInfo + chatQueueStore (D-07); FlashList inverted=true (D-17) | unit (RTL + jest mocks) | `npm test -- --testPathPattern="groups/\\[id\\]/chat" --watchAll=false` | ✅ app/(authenticated)/groups/[id]/chat.test.tsx | ✅ green (12/12 tests) |
| 02-07-02 | 07 | 4 | CHAT-01, CHAT-02, CHAT-03, CHAT-04 | T-02-07-* | 5 Maestro flow YAMLs: chat-send-text (CHAT-01 text send), chat-send-image (CHAT-02 attach flow, manual OS picker), chat-edit-message (D-12: Editing label + Save Edit + Discard Edit UI live), chat-delete-tombstone (D-13: "Delete message?" + tombstone), chat-realtime-two-clients (MANUAL ONLY — dual device) | E2E (Maestro, 4 CI-runnable + 1 manual-only) | `npx maestro test .maestro/flows/chat-send-text.yaml` (per-flow) | ✅ all 5 .yaml files created | ⬜ pending human-verify |
| 02-07-03 | 07 | 4 | CHAT-01, CHAT-02, CHAT-03, CHAT-04, D-04, D-05, D-06, D-07, D-12, D-13 | (checkpoint — human sign-off) | Human-verify: 20+2 steps including D-20 web-link tap behavior + edit-mode UI (step 5 + 7b) + real-time delivery (steps 11-14) + offline queue (steps 15-17) + AI render branch (steps 18-19) + hard-delete grep gate (step 20) | manual | (manual verification per plan's how-to-verify block) | ✅ (checkpoint text exists in plan) | ⬜ pending human sign-off |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

Test files created during their respective plans (not a separate Wave 0 setup step, per Phase 2's architecture — each hook/component plan creates both source + test file in the same TDD task):

- [ ] `lib/stores/chatQueueStore.test.ts` — Plan 02 Task
- [ ] `lib/utils/detectLinks.test.ts` — Plan 02 Task
- [ ] `lib/hooks/useMessages.test.ts` — Plan 03 Task
- [ ] `lib/hooks/useSendMessage.test.ts` — Plan 03 Task
- [ ] `lib/hooks/useSignedImageUrl.test.ts` — Plan 03 Task
- [ ] `lib/hooks/useEditMessage.test.ts` — Plan 04 Task
- [ ] `lib/hooks/useDeleteMessage.test.ts` — Plan 04 Task
- [ ] `lib/hooks/useUploadChatImage.test.ts` — Plan 04 Task
- [ ] `components/chat/MessageBubble.test.tsx` — Plan 05 Task 2 (includes D-20 platform-branch tests)
- [ ] `components/chat/TombstoneBubble.test.tsx` — Plan 05 Task 1
- [ ] `components/chat/TimeSeparator.test.tsx` — Plan 05 Task 1
- [ ] `components/chat/SenderLabel.test.tsx` — Plan 05 Task 1
- [ ] `components/chat/AiMessageDecoration.test.tsx` — Plan 05 Task 1
- [ ] `components/chat/ComposeBar.test.tsx` — Plan 06 Task 1 (includes edit-mode variant tests 15-24)
- [ ] `components/chat/AttachSheet.test.tsx` — Plan 06 Task 1
- [ ] `components/chat/ImagePreviewScreen.test.tsx` — Plan 06 Task 2
- [ ] `components/chat/OfflineBanner.test.tsx` — Plan 06 Task 2
- [ ] `components/chat/NewMessageButton.test.tsx` — Plan 06 Task 2
- [x] `app/(authenticated)/groups/[id]/chat.test.tsx` — Plan 07 Task 1 (includes edit-mode integration Tests 11-12)

Extend `jest.setup.ts` (Plan 02) with mocks for:
- `expo-image-picker` (return deterministic `{ canceled: false, assets: [{ uri: 'file://test.jpg' }] }`)
- `expo-image-manipulator` (return `{ uri: 'file://compressed.jpg', width: 2576, height: 1932 }`)
- `@react-native-community/netinfo` (default `{ isConnected: true }`, overrideable per test)

Extend `test-utils/mock-supabase.ts` (Plan 02) with a `channel()` mock returning chainable `on()`/`subscribe()`/`unsubscribe()` for hook tests that subscribe to Realtime.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Two-device real-time message delivery | CHAT-01 | Maestro cannot script two simultaneous devices | Per Plan 07 checkpoint steps 11-14 + `.maestro/flows/chat-realtime-two-clients.yaml` (documented manual-only) |
| Camera capture flow (native + web) | CHAT-02 | expo-image-picker cannot be scripted against a real device camera; browser file picker requires OS dialog | Per Plan 07 checkpoint step 8-10 |
| Offline queue transition (airplane mode) | D-07 | Maestro cannot toggle device airplane mode reliably across platforms | Per Plan 07 checkpoint steps 15-17 |
| Full-screen image viewer pinch-to-zoom | CHAT-02 | Pinch gesture on real screen | Per Plan 07 checkpoint step 10 |
| Edit-mode UI (Editing label + Save Edit / Discard Edit + Edit message… placeholder + attach hidden) | D-12 | UI-SPEC verbatim strings + visual affordance verification | Per Plan 07 checkpoint step 5 + `.maestro/flows/chat-edit-message.yaml` (assertVisible: `Editing`, `Save Edit`, `Discard Edit`) |
| Web external link opens with rel=noreferrer noopener + target=_blank | D-20 | Browser-only surface; verify via browser DevTools Network + inspecting the rendered `<a>` element | Manual: tap a URL in a chat message on web → new tab opens; inspect the anchor element in DevTools → confirm `rel="noreferrer noopener"` and `target="_blank"` |
| AI-message rendering branch (schema-ready) | D-04 | Data path activated only in Phase 4; Phase 2 exercises via manual SQL insert | Per Plan 07 checkpoint steps 18-19 |
| Hard-delete grep gate | D-13 trust invariant | grep-based negative assertion | Per Plan 07 checkpoint step 20: `grep -rn "from('messages').delete\\|from(\"messages\").delete" lib/ app/ \| wc -l` returns 0 |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies (Plans 01-06 pre-populated; Plan 07 populated by Plan 07 Task 2)
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references (all tests are co-authored with their source in each plan's TDD task — no separate Wave 0 setup step)
- [x] No watch-mode flags
- [x] Feedback latency < 40s (full suite ~4s)
- [x] `nyquist_compliant: true` set in frontmatter (flipped by Plan 07 Task 2)

**Approval:** pending human-verify gate (Plan 07 Task 3 checkpoint)
