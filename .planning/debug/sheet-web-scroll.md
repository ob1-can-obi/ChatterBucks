---
slug: sheet-web-scroll
status: awaiting_user_verify
trigger: |
  The `Sheet` primitive at `components/primitives/Sheet.tsx` renders its `children` inside a plain `<View>` with no `ScrollView` or `FlatList` and no `max-height`/`overflow` styling. When a caller passes long list content — specifically `app/(authenticated)/groups/new.tsx` mapping `SUPPORTED_CURRENCIES` (31 entries) into ListRow rows inside the Sheet — the content overflows the visible viewport on web. Repro: sign in on web at http://localhost:8081, tap "Create a group" from the Groups empty state → land on `/groups/new` → tap "Choose currency..." picker → observe: the Sheet backdrop covers the viewport but the panel shows only middle-of-list currencies (HUF, ILS, IDR, ISK, MYR, NOK, PHP, PLN, RON, SEK, THB, TRY visible), the "Choose currency" title is off-screen, and there is no scrollbar or scroll gesture that reveals AUD, BRL, CAD, ..., USD, ZAR entries above/below. User confirmed via screenshot that scroll does not work on this page and the sheet is unusable on web. This is a Phase 1 primitive bug — it blocks group creation (blocking Phase 2 UAT Test 2 Send-a-Text-Message from starting), so it's high priority. Scope of fix: modify `components/primitives/Sheet.tsx` so the sheet body scrolls when content overflows. Preferred approach: wrap the `<View>{children}</View>` in a `ScrollView` with `showsVerticalScrollIndicator={true}` and `contentContainerStyle={{ paddingBottom: 24 }}`, and give the Sheet's inner `Pressable` (the panel) a `max-h-[80%]` NativeWind class (or `style={{ maxHeight: '80%' }}` if the class isn't reliable on web) so long content becomes scrollable rather than overflowing off-screen. On native this should be a no-op regression risk (ScrollView is native-friendly) — the existing consumers are the Add-member sheet, Invite sheet, and this currency picker, all short lists except currency. Add a regression test in `components/primitives/__tests__/Sheet.test.tsx` (or wherever Sheet.test.tsx lives — check existing tests first) that renders the Sheet with 40 children and asserts the ScrollView is present (find by testID or role). Verification: after fix, on web the currency picker on `/groups/new` shows a visible scrollbar or drag-scroll gesture and users can pick AUD or USD from the top of the list — cannot be verified via automation from Claude's side, so user hard-reload + visual confirm ends the session. Do NOT scope-creep: do not touch the group-new screen itself, do not rewrite the currency picker as a searchable input, do not touch other consumers of Sheet. Also — pull `.planning/HANDOFF-2026-07-16.md` into context for the session so the debug agent knows this surfaced during a resumed Phase 2 UAT session (post-RLS-migration).
created: 2026-07-16T05:30:00Z
updated: 2026-07-15T00:00:00Z
phase: 02-real-time-chat-substrate
surfaced_by: Phase 2 UAT (Test 2 preflight — group creation blocked by unusable currency picker on web)
---

# Debug Session: sheet-web-scroll

## Symptoms

- **Expected behavior:** On http://localhost:8081/groups/new (Expo web build), tapping the "Choose currency…" picker opens a bottom-anchored `Sheet` with a scrollable list of all 31 `SUPPORTED_CURRENCIES` (AUD → ZAR). The user can scroll vertically to reach any currency, tap one, and the sheet dismisses with the selection reflected in the picker button.
- **Actual behavior:** The Sheet backdrop covers the viewport, but the panel content shows only a middle slice of the currency list (HUF, ILS, IDR, ISK, MYR, NOK, PHP, PLN, RON, SEK, THB, TRY visible per user screenshot). The "Choose currency" title is off-screen (either above the visible area or clipped by an overflowing panel). No scrollbar appears and no drag-scroll gesture reveals the missing currencies. User cannot select AUD/USD/etc. from the top of the list, so group creation is blocked.
- **Error messages:** None. No redbox, no console error.
- **Timeline:** First observed 2026-07-16 during resumed Phase 2 UAT after the RLS recursion migration was applied. Phase 1 Plan 09 (which ships the group-new screen and Sheet consumer) had test-file coverage but no manual web verification — the currency picker was never opened by a real user before now.
- **Reproduction:**
    1. Ensure `npm run web` is running (background task `bkh15cdd3`)
    2. Sign in with the Phase 2 UAT test account against Supabase project `zafuvmjkzgfixnzqgeex`
    3. From the Groups empty state, tap "Create a group" → land on `/groups/new`
    4. Tap the "Choose currency…" picker → observe unscrollable overflowed sheet

## Suspected Root Cause (user-supplied hypothesis)

`components/primitives/Sheet.tsx:45` wraps `children` in a plain `<View>{children}</View>` with no `ScrollView`/`FlatList` and no `max-h` / `overflow` styling. The Sheet's inner `Pressable` panel at line 40 has classes `bg-dominant rounded-t-2xl px-md pt-md pb-2xl` — no max-height, no overflow. So when `children` are 31 ListRow entries (~56px each = ~1740px total), the panel silently grows past the viewport height with no clip and no scroll affordance on web.

On native, this may still be broken but hidden by an RNModal backdrop that lets the content scroll via native gesture on iOS/Android. On web, `react-native-web` translates the panel to a `<div>` with no `overflow: auto`, so it just overflows and the outer `Pressable` backdrop (which IS the viewport-sized element) doesn't scroll either.

## Proposed Fix (locked scope for this session)

1. **`components/primitives/Sheet.tsx`** — one file, minimal change:
   - Import `ScrollView` from `react-native`
   - Wrap `<View>{children}</View>` (line 45) with a `<ScrollView showsVerticalScrollIndicator contentContainerStyle={{ paddingBottom: 24 }}>` and keep the inner `<View>` for layout consistency (or move children directly into ScrollView).
   - Add `max-h-[80vh]` (web-safe) or `style={{ maxHeight: '80%' }}` prop to the panel `Pressable` so the sheet caps at 80% of viewport height and its ScrollView handles overflow.
   - Preserve all existing behavior: backdrop-tap dismiss, inner-tap no-op swallow, title, testID, `visible` guard.

2. **`components/primitives/Sheet.test.tsx`** — add ONE regression test:
   - Render `<Sheet visible title="X" onDismiss={jest.fn()} testID="sheet">` with 40 `<Text key={i}>` children
   - Assert a `ScrollView` (or its host component `RCTScrollView`) is present in the tree — via `getByTestId('sheet-scroll')` (need to add a testID to the ScrollView) or by querying the tree for a scrollable role
   - Do not modify existing test cases.

3. **User verification** — after fix commits: user hard-reloads http://localhost:8081, taps "Create a group" → taps "Choose currency…" → confirms visible scrollbar or drag gesture works and AUD/USD are reachable from the top/bottom.

## Explicit Out-of-Scope (do NOT touch this session)

- `app/(authenticated)/groups/new.tsx` — the consumer stays exactly as-is. Do not rewrite the currency picker as a searchable/typeahead input.
- Other Sheet consumers (Add-member sheet, Invite sheet from Phase 1 Members view) — same primitive fix will benefit them without changes to the callers.
- Do NOT introduce `FlashList` here — the list is small enough that ScrollView is fine, and FlashList requires estimatedItemSize v1 or specific v2 setup that adds complexity.
- Do NOT touch the group-creation flow logic, currency validation, or `useCreateGroup` hook.

## Handoff Context

Pull `.planning/HANDOFF-2026-07-16.md` for context on the earlier sweep. Notable state:
- RLS migration applied cleanly (Groups query now returns HTTP 200)
- Phase 2 UAT is paused at Test 2 preflight — this sheet fix unblocks Test 2

## Current Focus

- hypothesis: The Sheet primitive lacks a scrolling container. Adding a ScrollView wrapper inside the panel (plus a max-height cap) will fix web overflow without regressing native.
- test: After patching Sheet.tsx and adding one regression test, `npm run typecheck` = 0, `npm run lint` = 0, `npm test` >= 452/452 (baseline 451 + 1 new). User visually confirms scroll works on http://localhost:8081/groups/new currency picker.
- expecting: Sheet renders a max-80vh-height panel containing a scrollable list of children on both native and web. Currency picker becomes usable.
- next_action: awaiting user visual confirmation on web build.
- reasoning_checkpoint: null
- tdd_checkpoint: null

## Evidence

- timestamp: 2026-07-15T00:00:00Z — Read `components/primitives/Sheet.tsx` (51 lines). Confirmed line 45 renders `<View>{children}</View>` with no scroll container, and the panel `Pressable` at lines 38-42 has classes `bg-dominant rounded-t-2xl px-md pt-md pb-2xl` — no `max-h`, no `overflow`. Matches orchestrator's pre-verified diagnosis.
- timestamp: 2026-07-15T00:00:00Z — Listed `components/primitives/` — test convention is colocated `*.test.tsx` (Button.test.tsx, Modal.test.tsx, Sheet.test.tsx, etc.), NOT a `__tests__/` subfolder. `Sheet.test.tsx` already exists with 3 test cases (visible=false, title+children render, backdrop-tap dismiss).
- timestamp: 2026-07-15T00:00:00Z — Read `Sheet.test.tsx` and confirmed it imports from `@/test-utils/render` and `@testing-library/react-native`. Followed same import pattern for the new regression test.
- timestamp: 2026-07-15T00:00:00Z — Applied fix: added `ScrollView` to the react-native import, wrapped children in `<ScrollView testID={testID ? `${testID}-scroll` : undefined} showsVerticalScrollIndicator contentContainerStyle={{ paddingBottom: 24 }}>` with the inner `<View>` preserved, and added `style={{ maxHeight: '80%' }}` inline on the panel Pressable. All existing behavior (backdrop dismiss, inner no-op swallow, title, testID, visible guard) preserved.
- timestamp: 2026-07-15T00:00:00Z — Added one regression test case: renders Sheet with 40 `<Text>` children and asserts `getByTestId('sheet-scroll')` is truthy.
- timestamp: 2026-07-15T00:00:00Z — Verification gates all green: `npm run typecheck` → exit 0, `npm run lint` → exit 0 (--max-warnings=0), `npm test -- --silent` → 452 passed / 452 total (72 suites; baseline 451 + 1 new). Only warning is a worker-teardown notice unrelated to this change.
- timestamp: 2026-07-15T00:00:00Z — Committed as `163e3d6` `fix(sheet): scroll overflow content on web via ScrollView + max-height cap`. Only `components/primitives/Sheet.tsx` and `components/primitives/Sheet.test.tsx` staged; the pre-existing unrelated modification to `app/_layout.tsx` was intentionally left unstaged per hard-constraint scope.

## Eliminated

_(none — root cause was pre-verified by orchestrator; fix applied directly)_

## Resolution

- root_cause: |
    `components/primitives/Sheet.tsx` rendered `children` inside a plain `<View>` with no scroll container, and the inner-panel `Pressable` had no `max-height` cap. When a consumer passed long list content (31 currency ListRows on `/groups/new`), the panel silently grew past the viewport height on web with no `overflow: auto` and no drag-scroll affordance, so the title clipped off-screen and users couldn't reach top/bottom entries.
- fix: |
    Wrapped `children` in a `<ScrollView showsVerticalScrollIndicator contentContainerStyle={{ paddingBottom: 24 }} testID="{testID}-scroll">` and added `style={{ maxHeight: '80%' }}` (inline, not NativeWind — arbitrary values don't reliably compile on react-native-web) to the panel Pressable. All existing behavior preserved: backdrop-tap dismiss, inner-tap no-op swallow, title, testID convention, `visible=false` guard. Added a regression test (`Sheet.test.tsx`) that renders 40 children and asserts `sheet-scroll` testID is present.
- verification: |
    pending user hard-reload of http://localhost:8081/groups/new + tap Choose currency + confirm scroll works. Automated gates green: typecheck=0, lint=0, tests=452/452 (baseline 451 + 1 new regression). Commit: 163e3d6.
- files_changed:
  - components/primitives/Sheet.tsx
  - components/primitives/Sheet.test.tsx
