---
slug: messagebubble-hooks-order
status: resolved
trigger: |
  Rules of Hooks violation in components/chat/MessageBubble.tsx. useSignedImageUrl is called AFTER a conditional early-return that renders TombstoneBubble when deleted_at != null. The order of hook calls is not stable across renders, which will crash React the first time a message transitions from not-deleted → deleted (via useDeleteMessage or Realtime UPDATE).

  Current state: the file has an eslint-disable-next-line react-hooks/rules-of-hooks comment SUPPRESSING the lint warning. That suppression masks a real crash risk.

  Fix: reorder so ALL hooks run unconditionally at the top of the component, then branch on deleted_at → return TombstoneBubble or normal bubble. Remove the eslint-disable comment.

  Add a regression test: mount MessageBubble with deleted_at=null, re-render with deleted_at=<ts>, assert no error thrown (prior code would throw "Rendered more hooks than during the previous render").

  Surfaced during 2026-07-19 code review pass (finding P0-01).

created: 2026-07-19T06:15:00Z
updated: 2026-07-19T06:30:00Z
phase: 02-real-time-chat-substrate
surfaced_by: gsd-code-reviewer finding P0-01
---

# Debug Session: messagebubble-hooks-order

## Symptoms

Crash risk described in trigger. Not yet observed at runtime because most deleted messages are filtered upstream (rare code path exercise), but any live delete-while-visible will trigger it.

## Current Focus

- hypothesis: CONFIRMED — useSignedImageUrl called after deleted_at early-return violated Rules of Hooks.
- next_action: DONE
- reasoning_checkpoint: null
- tdd_checkpoint: null

## Evidence

- timestamp: 2026-07-19T06:20:00Z
  finding: MessageBubble.tsx line 84 had `// eslint-disable-next-line react-hooks/rules-of-hooks` above `useSignedImageUrl` call at line 85, which appeared after the `if (message.deleted_at)` early-return at line 73.
  action: Moved useSignedImageUrl + imageAttachment lookup + detectLinks call to before the conditional return. Removed the eslint-disable comment.

## Eliminated

(none — root cause was confirmed from static analysis, no red herrings)

## Resolution

- root_cause: useSignedImageUrl was called after a conditional early-return on deleted_at, violating Rules of Hooks and causing a crash on any render transition from non-deleted to deleted.
- fix: Moved all hook calls (useSignedImageUrl, imageAttachment find, detectLinks) above the deleted_at guard. Removed eslint-disable-next-line comment. Added Test 18 regression test in MessageBubble.test.tsx.
- commit: 79a4efa fix(chat): fix Rules of Hooks violation in MessageBubble
- gates: typecheck=0 lint=0 tests=477/477
