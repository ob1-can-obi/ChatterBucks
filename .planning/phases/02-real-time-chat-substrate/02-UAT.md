---
status: testing
phase: 02-real-time-chat-substrate
source:
  - 02-01-SUMMARY.md
  - 02-02-SUMMARY.md
  - 02-03-SUMMARY.md
  - 02-04-SUMMARY.md
  - 02-05-SUMMARY.md
  - 02-06-SUMMARY.md
  - 02-07-SUMMARY.md
started: 2026-07-16T00:03:22Z
updated: 2026-07-16T00:08:00Z
---

## Current Test
<!-- OVERWRITE each test - shows where we are -->

number: 2
name: Send a Text Message (CHAT-01)
expected: |
  In a group chat, type a message in the ComposeBar and tap Send. The message appears
  immediately (optimistic) with your sender label, then confirms as sent within ~1s.
  No duplicate bubble appears when the server echo arrives.
awaiting: user response

## Tests

### 1. Cold Start Smoke Test
expected: Kill any running dev server. Clear ephemeral state (Metro cache, .expo, any DB state you can safely reset). Start the app from scratch (`npx expo start`, then open on simulator/device/web). The app boots without errors, sign-in works, and opening a group navigates into the live chat screen without a redbox or crash.
result: pass
notes: "Initially failed — NativeWind CSS pipeline was missing the `global.css` side-effect import in `app/_layout.tsx`. Fixed via debug session `.planning/debug/nativewind-web-styles.md`. User confirmed via screenshot: sign-in card renders styled per UI-SPEC (centered card, padded, styled inputs, primary blue Sign in button, blue link text)."

### 2. Send a Text Message (CHAT-01)
expected: In a group chat, type a message in the ComposeBar and tap Send. The message appears immediately (optimistic) with your sender label, then confirms as sent within ~1s. No duplicate bubble appears when the server echo arrives.
result: [pending]

### 3. Receive a Text Message in Real Time (CHAT-01)
expected: With two clients open to the same group (second device or second browser tab with a different account), a message sent from Client A appears in Client B's chat within ~3 seconds without any manual refresh.
result: [pending]

### 4. Send an Image (CHAT-02)
expected: Tap the attach button, choose Camera or Photo Library, pick/take a photo. An ImagePreviewScreen appears with the selected image. Confirming sends the image as a chat message — it renders inline in the chat as a thumbnail bubble (no broken image, no infinite spinner). Tapping the thumbnail opens a full-screen viewer.
result: [pending]

### 5. Send a Link (CHAT-03)
expected: Type a message containing a URL like `https://example.com check this out` and send. The URL appears rendered as a tappable link (visually distinct — e.g. blue/underlined) inside the message bubble. Tapping it opens the URL. A trailing period like `https://example.com.` should not include the period in the link.
result: [pending]

### 6. Message IDs Are Stable (CHAT-04)
expected: Send a message. Reload/refresh the app (or scroll far away and back). The same message re-renders — its identity is preserved (no ghost duplicate, no reordering, no "sending…" spinner reappearing). This is the invariant Phase 4's citations will depend on.
result: [pending]

### 7. Time Separators & Sender Labels (D-02 / D-03)
expected: In a chat with multiple messages: a time separator (e.g. "Today 3:14 PM" or a date line) appears when >15 minutes pass between messages or the date changes. A sender's display name appears above the first bubble in a burst from someone other than you; consecutive bubbles from the same sender don't repeat the label.
result: [pending]

### 8. Edit a Message (D-12)
expected: Long-press one of YOUR OWN messages → action sheet with Edit, Copy, Delete. Tap Edit. The ComposeBar switches to edit mode with an "Editing" label, the current body pre-filled, and a Discard Edit affordance. Change the text and tap Save Edit. The bubble updates with the new body and shows an "edited" marker. Tapping Discard Edit instead reverts and clears the ComposeBar.
result: [pending]

### 9. Delete a Message → Tombstone (D-13)
expected: Long-press one of your messages → Delete. A "Delete message?" confirmation appears. Confirming replaces the bubble with a tombstone (e.g. "message deleted" muted style). The message does NOT disappear from the list — soft-delete only. Others in the group also see the tombstone.
result: [pending]

### 10. Edit/Delete Not Offered On Others' Messages
expected: Long-press a message sent by ANOTHER member. The action sheet shows only Copy (no Edit, no Delete). You cannot edit or delete other people's messages.
result: [pending]

### 11. Offline Queue → Auto-Flush on Reconnect
expected: Turn off Wi-Fi / airplane mode. An OfflineBanner appears at the top of the chat. Send 2-3 messages while offline — they appear in the chat with a "queued" state. Turn Wi-Fi back on. The banner disappears and the queued messages send in order automatically, transitioning from queued → sent. No message is lost, and no message is sent twice.
result: [pending]

### 12. New Message Button When Scrolled Up
expected: Scroll up into older messages. Have a second client (or yourself in a second tab) send a new message. A "New message" pill/button appears at the bottom of the chat. Tapping it scrolls back to the newest message.
result: [pending]

### 13. AI Message Rendering (Schema-Ready Check)
expected: Insert a test message directly with `is_ai=TRUE` (via Supabase SQL editor: `SELECT public.send_message(...)` won't work — do a direct `INSERT` into `public.messages` with the service role, or use whatever seed helper is available). It renders with the AI-styled bubble (light blue background `#EFF6FF`), a cpu icon, and the sender label "ChatterBucks AI". This confirms Phase 4's write path will render correctly with no additional UI work.
result: [pending]

### 14. Hard-Delete Grep Gate
expected: From the repo root, run `grep -rn "from('messages').delete" lib/ app/ | wc -l` — the result is 0 (or only comment lines / test descriptions match, no actual code path). This confirms the soft-delete-only invariant that Phase 4's `expense_citations.message_id ON DELETE RESTRICT` FK depends on.
result: [pending]

## Summary

total: 14
passed: 1
issues: 0
pending: 13
skipped: 0

## Gaps

_(Test 1 gap resolved — root cause was missing `global.css` side-effect import in `app/_layout.tsx`; fixed via debug session `.planning/debug/nativewind-web-styles.md`.)_

## Phase 1 Follow-Ups Surfaced During Phase 2 UAT

- truth: "After successful sign-up with email confirmation enabled on Supabase, the user is informed to check their email to verify before signing in — they are not silently redirected to a Groups list they can't populate."
  status: needs_ux_fix
  reason: "Fresh signup succeeds silently and `sign-up.tsx:100` redirects to `/`. If the Supabase project has email confirmation enabled (default), `supabase.auth.signUp` returns `{ user, session: null }` — no session is minted, so any subsequent sign-in with the same credentials fails with 'Invalid login credentials' until the user clicks the emailed confirmation link. The UI never surfaces this state. Reproduced by user during Phase 2 UAT smoke test."
  severity: major
  test: none (Phase 1 issue surfaced during Phase 2 UAT)
  suggested_fix: "In `sign-up.tsx` onSubmit success branch, inspect the returned `data.session`. If null, show a Toast/screen state instructing the user to check their email to confirm before signing in (UI-SPEC likely already has copy for this — check D-04 verify banner text). Do not `router.replace('/')` until session exists OR route to a dedicated 'verify email' state."
  scope: "Phase 1 (auth) — not blocking for Phase 2 chat UAT, but should be captured as a follow-on task."
