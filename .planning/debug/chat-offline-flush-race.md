---
slug: chat-offline-flush-race
status: resolved
trigger: |
  P0-02 from 2026-07-19 code review. The offline-queue flush useEffect in app/(authenticated)/groups/[id]/chat.tsx includes `sendMutation` in its dependency array. In TanStack Query v5, useMutation returns a new object reference on every render. So the effect re-runs every render, not just when connectivity changes.

  Failure mode: isConnectedRef gets updated every render, racing with next execution. Under React 19 concurrent batched renders, two effect executions can both observe wasOffline=true → nowOnline=true before the first's ref update commits. Result: every queued message sent twice on reconnect.

  Fix: extract mutate into a ref (or destructure — mutate function itself is stable in TanStack v5) so the effect only depends on the network transition. Add a regression test that queues 2+ messages, simulates offline→online, and asserts each mutation called exactly once.

created: 2026-07-19T06:35:00Z
updated: 2026-07-19T06:50:00Z
phase: 02-real-time-chat-substrate
surfaced_by: gsd-code-reviewer finding P0-02
---

# Debug Session: chat-offline-flush-race

## Symptoms

See trigger.

## Current Focus

- hypothesis: CONFIRMED — sendMutation (full object) in the useEffect dep array caused re-run every render; race condition on reconnect leads to duplicate sends.
- next_action: DONE
- reasoning_checkpoint: null
- tdd_checkpoint: null

## Evidence

- timestamp: 2026-07-19T06:50:00Z
  observation: |
    chat.tsx line 386 confirmed: `}, [netInfo.isConnected, queue, groupId, sendMutation, dequeue]);`
    sendMutation is the full useMutation result object, not the stable mutate function.
    Pattern matches Option B exactly — TanStack v5 stable mutate destructure applies.
  files: [app/(authenticated)/groups/[id]/chat.tsx:386]

## Eliminated

- Option A (useRef for mutate): not needed — Option B (destructure mutate) is cleaner and sufficient
- Option C (callback ref): overkill given the stability guarantee

## Resolution

- root_cause: >
    The offline-flush useEffect included the full `sendMutation` object (returned by
    useSendMessage/useMutation) in its dependency array. TanStack Query v5 returns a
    new object reference on every render (only the wrapper object churns; the mutate
    function itself is identity-stable). This caused the effect to re-run on every
    render, not just on connectivity transitions. Under React 19 concurrent batched
    renders, two simultaneous executions could both read isConnectedRef.current===false
    (wasOffline) and netInfo.isConnected===true (nowOnline) before the first execution
    updated the ref, resulting in every queued message being sent twice on reconnect.
- fix: >
    Option B applied: destructured `const { mutate: sendMutate } = sendMutation` just
    before the effect and replaced `sendMutation` with `sendMutate` in the deps array.
    The effect now only re-runs when the actual network signal (netInfo.isConnected),
    the queue contents, groupId, or dequeue changes — not on every render.
    Regression test (Test 17) added: queues 2 messages, fires 3 extra renders while
    offline (confirming no premature flush), then reconnects and asserts sendMutate
    called exactly 2 times. All gates pass: typecheck 0, lint 0, tests 478 (477+1).
- commit: 6a028d6
- files_touched:
    - app/(authenticated)/groups/[id]/chat.tsx
    - app/(authenticated)/groups/[id]/__tests__/chat.test.tsx
