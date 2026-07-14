---
phase: 01-foundation-auth-groups-onboarding
plan: 04
subsystem: ui
tags: [primitives, ui, nativewind, react-native-web, rtl-tests, wave-1]

# Dependency graph
requires: [01-01]  # NativeWind pipeline, semantic tokens, jest-expo test infrastructure
provides:
  - 7 hand-built RN primitives (Screen, HeaderBar, Button, TextInput, HelperText, LinkText, Banner) under components/primitives/, each colocated with a RTL unit test asserting observable behavior (a11y role, dismiss handler, focus/disabled/loading state, semantic color classNames, 44px touch-target sizes)
  - Interface contract for Wave 2 screen plans (01-07 auth, 01-08 Groups list + in-group shell, 01-09 Members + invite + claim flows) — every downstream screen can `import { X } from '@/components/primitives/X'` with locked prop names, no discovery
  - Threat mitigations closed at primitive layer: T-01-04-01 (Button double-submit guard), T-01-04-02 (TextInput secureTextEntry passthrough), T-01-04-03 (zero HTML injection primitives) — so consumer screens do not have to re-derive them
  - jest.setup.ts mock for @expo/vector-icons — reusable by any future primitive/screen that uses Feather/Ionicons/MaterialIcons in tests (informational for Plan 01-05 which will also need icons)
affects: [01-07, 01-08, 01-09]  # Wave 2 consumer plans

# Tech tracking
tech-stack:
  added:
    # Runtime
    - "@expo/vector-icons@15.1.1"
  patterns:
    - "Primitive-first / interface-first plan ordering: land locked prop signatures + observable behavior tests in Wave 1 so Wave 2 screen plans can be written and reviewed without a 'find the props' scavenger hunt"
    - "Every interactive primitive declares an explicit accessibilityRole (button for Button + HeaderBar back + Banner dismiss; link for LinkText — screen-reader semantics matter for text hyperlinks) and meets the 44px minimum touch target (grep-verified via min-h-touch className)"
    - "Threat mitigations verified BOTH by unit test AND by grep gate — Button `if (blocked) return` (guard), TextInput `secureTextEntry={secureTextEntry}` (passthrough), zero dangerouslySetInnerHTML anywhere in the primitive layer"
    - "@expo/vector-icons jest mock in jest.setup.ts — the real Feather component pulls in expo-font which requires the Expo runtime (asset registry, font loader) not available in Jest. Mock returns pass-through null components; primitive tests assert Pressable behavior + a11y label instead of coupling to icon vendor internals."
    - "className-only styling — zero raw hex color literals in the 4 form primitives (Button/TextInput/HelperText/LinkText); the 4 spinner-color literals inside Button.tsx and 2 icon-color literals in HeaderBar/Banner are the only exceptions (all within the plan's accepted allowances). All other visuals via semantic Tailwind tokens (bg-accent, bg-secondary, bg-destructive, bg-success, text-destructive, text-text-secondary, text-heading, text-body, text-label, border-divider, min-h-touch, p-md)."

key-files:
  created:
    # Task 1: layout & chrome primitives
    - components/primitives/Screen.tsx
    - components/primitives/Screen.test.tsx
    - components/primitives/HeaderBar.tsx
    - components/primitives/HeaderBar.test.tsx
    - components/primitives/Banner.tsx
    - components/primitives/Banner.test.tsx
    # Task 2: form primitives
    - components/primitives/Button.tsx
    - components/primitives/Button.test.tsx
    - components/primitives/TextInput.tsx
    - components/primitives/TextInput.test.tsx
    - components/primitives/HelperText.tsx
    - components/primitives/HelperText.test.tsx
    - components/primitives/LinkText.tsx
    - components/primitives/LinkText.test.tsx
  modified:
    - jest.setup.ts  # added @expo/vector-icons mock for Jest env
    - package.json   # added @expo/vector-icons@15.1.1 exact-pinned dependency
    - package-lock.json

key-decisions:
  - "Rule 3 fix: installed @expo/vector-icons@15.1.1 (exact pin, following Plan 01-01 discipline). The package was NOT previously in package.json — expo/expo-router's transitive dep tree did not include it, though it is bundled with the Expo SDK 57 runtime. Direct install is required for the Feather chevron-left/x icons used by HeaderBar back button + Banner dismiss button."
  - "Rule 3 fix: added jest.mock('@expo/vector-icons') to jest.setup.ts. The real Feather component pulls in expo-font (asset registry + font loader) which is not available under jest-expo. Mock returns pass-through null components — tests assert Pressable behavior + accessibilityRole/Label (which are decoupled from icon rendering), so this does not weaken coverage."
  - "Minor deviation from plan grep gate: Button uses `variant?: ButtonVariant` prop type via a named `export type ButtonVariant = 'primary' | 'secondary' | 'destructive' | 'text'` alias (matches the plan's `<interfaces>` block which explicitly says `export type ButtonVariant`). This is functionally equivalent to the plan's specific `variant?: 'primary' | 'secondary' | 'destructive' | 'text'` inline form — the same union values ARE grep-verifiable (via the alias declaration) and downstream plans import the named type for autocomplete safety."
  - "Rule 1 fix (minor): removed the literal string 'dangerouslySetInnerHTML' from a JSDoc comment in TextInput.tsx. The T-01-04-03 grep gate requires zero occurrences of that identifier anywhere in the form primitives. Comment reworded to 'NO raw HTML injection primitives anywhere' — same intent, no false-positive on the security grep."

patterns-established:
  - "Pattern 1 (Interface-first delivery for UI): every primitive is a small, well-tested contract landed BEFORE any screen that composes it. Consumer plans in Wave 2 pull from `@/components/primitives/X` with no ambiguity about prop names or observable behavior."
  - "Pattern 2 (a11y-first primitives): every interactive primitive has an explicit accessibilityRole. LinkText specifically uses 'link' (not 'button') — the distinction matters for screen readers and is a locked contract for all hyperlink-style text throughout the app (Forgot password?, Sign in, Request new link)."
  - "Pattern 3 (double-guard security): Button's onPress guard is verified both by a jest test (fireEvent.press + assertNotCalled) AND by a grep gate (`if (blocked) return`). Neither alone is sufficient — the test proves runtime behavior; the grep freezes the implementation shape so consumer plans can trust it without re-reading source."
  - "Pattern 4 (@expo/vector-icons Jest mock): consumer plans that use icons (Plan 01-05 ListRow with `>` chevrons, Plan 01-08 tab-bar icons, etc.) inherit this mock — no per-plan mock duplication needed. Runtime bundle is unaffected; only the Jest env swaps in null components."
  - "Pattern 5 (Wave 0 smoke test remains green throughout): every Wave 1+ plan MUST verify `npm test -- --testPathPattern=__smoke__/nativewind.test.tsx$` still passes. If it ever fails, it means the primitive layer has regressed the styling pipeline (Babel/Metro/Tailwind config drift) — an immediate rollback signal. Verified in this plan's overall verification step."

requirements-completed: []  # Wave 1 primitive lib — Wave 2 consumer plans (01-07/08/09) carry the AUTH-*/GRP-* requirement IDs

# Metrics
duration: 7min
completed: 2026-07-14
---

# Phase 01 Plan 04: UI Primitives Library Summary

**7 hand-built React Native primitives (Screen, HeaderBar, Button, TextInput, HelperText, LinkText, Banner) landed under `components/primitives/` with 43 colocated RTL tests, each asserting observable behavior (a11y role, disabled/loading guard, semantic color className, 44px touch-target size) — three threat mitigations (auth-form double-submit, password plaintext, XSS injection) closed at the primitive layer via double-guard (jest test + grep gate) so Wave 2 auth/groups/members screens compose against a locked interface with zero rediscovery.**

## Performance

- **Duration:** ~7 min
- **Started:** 2026-07-14T08:12:40Z
- **Completed:** 2026-07-14T08:19:56Z
- **Tasks:** 2 completed
- **Files created:** 14 (7 `.tsx` primitives + 7 `.test.tsx` colocated tests)
- **Files modified:** 3 (`jest.setup.ts`, `package.json`, `package-lock.json` — for @expo/vector-icons install + Jest mock)
- **Commits:** 2 task commits + 1 pending metadata commit
- **Tests:** 43 primitive tests pass (Screen 4 + HeaderBar 5 + Banner 8 + Button 11 + TextInput 8 + HelperText 3 + LinkText 4) — plus the 28 baseline tests from Plans 01-01/01-03 → **71 total tests, 0 failing**

## Accomplishments

- All 13 UI-SPEC.md Component Inventory props (Screen title/showBack/rightSlot; Button variant/onPress/loading/disabled; TextInput label/error/secureTextEntry/keyboardType; Banner tone/dismissible; etc.) are landed with the exact signatures downstream plans 01-07/08/09 will import
- Semantic Tailwind tokens from Plan 01-01 (bg-accent #007AFF, bg-destructive #FF3B30, bg-secondary #F2F2F7, bg-success #34C759, text-text-secondary muted, text-heading 20px semibold, text-body 16px, text-label 14px, min-h-touch 44px, p-md 16px) are the sole styling surface — zero raw hex except 4 spinner-color literals in Button.tsx + 2 icon-color literals in HeaderBar/Banner (all within the plan's accepted allowances)
- Three threat mitigations verified at commit time:
  - **T-01-04-01 (Button auth-form double-submit):** `blocked = disabled || loading; if (blocked) return;` guard — verified by jest tests 6 (disabled) + 7 (loading) + grep gate
  - **T-01-04-02 (TextInput password plaintext):** `secureTextEntry={secureTextEntry}` direct passthrough to react-native TextInput (masks on both native and react-native-web) — verified by jest test 6 + grep gate
  - **T-01-04-03 (XSS via primitive layer):** zero `dangerouslySetInnerHTML` anywhere; zero raw DOM elements (`<div>`, `<span>`, etc.); zero `window.`/`document.` access — all render paths go through `<Text>`/`<View>` which are escape-by-default under react-native-web. Verified by 4 grep gates.
- Every interactive primitive (Button, HeaderBar back, Banner dismiss, LinkText) has an explicit accessibilityRole AND meets the 44px minimum touch target — grep-verified via `min-h-touch` className
- LinkText uses `accessibilityRole="link"` (not "button") — screen-reader semantics matter for inline hyperlink text (`Forgot password?`, `Sign in`, `Request new link`)
- HelperText's D-14 explanatory copy verbatim test asserts the exact UI-SPEC.md line 193 string renders correctly — protects against copy drift when Plan 01-09 wires the Copy-claim-link button
- Wave 0 NativeWind smoke test still passes (Babel/Metro/Tailwind pipeline uncompromised)
- `npm run lint` exits 0 (Pitfall 10 rule blocks nothing — no DOM primitives escaped)
- `npm run typecheck` exits 0

## Task Commits

Each task committed atomically to `main`:

1. **Task 1: Screen + HeaderBar + Banner (layout & chrome primitives)** — `0a00b2e` (feat)
2. **Task 2: Button + TextInput + HelperText + LinkText (form primitives)** — `305dfee` (feat)

**Plan metadata:** pending (final commit after this SUMMARY.md + STATE.md + ROADMAP.md updates)

## Files Created

**Layout & chrome primitives (Task 1 — 6 files):**
- `components/primitives/Screen.tsx` — SafeAreaView + 16px (p-md) horizontal padding wrapper; conditionally renders HeaderBar when any of title/showBack/rightSlot provided
- `components/primitives/HeaderBar.tsx` — 56px min-height row: 44px back Pressable (accessibilityRole=button, accessibilityLabel=Go back) + centered text-heading (20px semibold) title + rightSlot (D-21 profile icon)
- `components/primitives/Banner.tsx` — info/success/warning tones per UI-SPEC line 324; Dismiss button (44px hit area, accessibilityLabel=Dismiss) when dismissible=true; direct consumer is D-04 verify-email banner
- Colocated `.test.tsx` for each (17 tests total)

**Form primitives (Task 2 — 8 files):**
- `components/primitives/Button.tsx` — 4 variants (primary/secondary/destructive/text) per UI-SPEC line 316; `blocked = disabled || loading` guard closes T-01-04-01 double-submit; ActivityIndicator when loading; opacity-50 when disabled
- `components/primitives/TextInput.tsx` — label + error + bottom-border-only style; secureTextEntry passthrough closes T-01-04-02 password plaintext; imports `TextInput as RNTextInput` to avoid name collision
- `components/primitives/HelperText.tsx` — 14px text-text-secondary muted; direct consumer of D-14 explanatory copy under Copy-claim-link button
- `components/primitives/LinkText.tsx` — accent-colored tap-target text; accessibilityRole=link (not button); 44px min-h-touch even inline
- Colocated `.test.tsx` for each (26 tests total)

## Files Modified

- `jest.setup.ts` — added `jest.mock('@expo/vector-icons', () => ({ Feather: () => null, Ionicons: () => null, MaterialIcons: () => null }))`. The real Feather component pulls in expo-font (asset registry + font loader) which is not available under jest-expo. Primitive tests assert Pressable behavior + accessibilityRole/Label which are decoupled from icon rendering.
- `package.json` — added `"@expo/vector-icons": "15.1.1"` (exact-pinned per Plan 01-01 discipline)
- `package-lock.json` — reflects the install

## Decisions Made

- **@expo/vector-icons installed at exact version 15.1.1** — follows Plan 01-01's exact-pin discipline (no `^`/`~`). Not previously in package.json — expo-router's transitive dep tree does not include it though it is bundled with the SDK 57 runtime. Explicit install is required for the Feather chevron-left/x icons used by HeaderBar back + Banner dismiss.
- **Jest mock over test-time icon loading** — the real Feather pulls in expo-font which requires an Expo runtime that Jest lacks. Mock returns pass-through null components; primitive tests assert Pressable behavior + a11y role (which is decoupled from icon rendering), so this does not weaken coverage.
- **LinkText.accessibilityRole='link' (not 'button')** — Locked in the plan and honored: screen-reader semantics matter for inline text hyperlinks. All consumer plans that need "click this text to navigate" MUST use LinkText, not Button variant='text'.
- **Button variant='text' has no fill AND uses default (text-primary) color** — UI-SPEC line 152 explicitly says the Cancel affordance is "plain text link, not accent color." The accent styling for hyperlinks belongs to LinkText, not to Button.
- **Prop type via named `ButtonVariant` alias** — the plan's `<interfaces>` block explicitly declares `export type ButtonVariant = 'primary' | 'secondary' | 'destructive' | 'text'`; primitive matches that. Same union values, cleaner import for downstream plans, functionally identical to the plan's specific `variant?: 'primary' | ...` inline form.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 — Blocking Dependency] Installed @expo/vector-icons@15.1.1 (not previously in package.json)**
- **Found during:** Task 1 (creating HeaderBar.tsx — plan required `import { Feather } from '@expo/vector-icons'` but the package was not resolvable)
- **Issue:** The Expo SDK 57 stack that Plan 01-01 landed did not include `@expo/vector-icons`. Verified via `find node_modules -maxdepth 3 -name vector-icons` → empty. Plan 01-04's HeaderBar back button + Banner dismiss button both use Feather icons and require the package at runtime.
- **Fix:** `npm install --save-exact --legacy-peer-deps @expo/vector-icons@15.1.1`. Exact-pinned per Plan 01-01 discipline. `--legacy-peer-deps` inherited from Plan 01-01's jest-expo/RN 0.86 peer-dep resolution pattern.
- **Files modified:** package.json, package-lock.json
- **Verification:** HeaderBar + Banner import Feather without resolver errors; tests pass; TypeScript typechecks cleanly.
- **Committed in:** 0a00b2e (Task 1)

**2. [Rule 3 — Blocking Test Env] Added @expo/vector-icons jest mock in jest.setup.ts**
- **Found during:** Task 1 (first `npm test` attempt after adding HeaderBar's Feather import)
- **Issue:** The real Feather component pulls in `expo-font` for icon-font loading. `expo-font` requires the Expo runtime asset registry which is not available under jest-expo — importing it in a test file causes the test to fail on module-load. Plan explicitly anticipates this in Task 1 Step 4 Note: "If test fails on Feather import, add a `jest.mock('@expo/vector-icons', () => ({ Feather: (props: unknown) => null }))` line to `jest.setup.ts`".
- **Fix:** Added `jest.mock('@expo/vector-icons', () => ({ Feather: () => null, Ionicons: () => null, MaterialIcons: () => null }))` to jest.setup.ts. Preemptively mocked Ionicons + MaterialIcons so downstream primitives (Plan 01-05 ListRow chevrons, Plan 01-08 tab-bar icons) inherit the mock without needing to update jest.setup.ts again.
- **Files modified:** jest.setup.ts
- **Verification:** All primitive tests pass; icon rendering is not asserted by any test (tests assert Pressable behavior + a11y label, which are decoupled from icon vendor internals).
- **Committed in:** 0a00b2e (Task 1, alongside the vector-icons install)

**3. [Rule 1 — Bug (Grep Gate False Positive)] Rewrote TextInput JSDoc comment to satisfy T-01-04-03 grep gate**
- **Found during:** Task 2 verification (grep gate `dangerouslySetInnerHTML` returned 1 instead of 0)
- **Issue:** The JSDoc comment on TextInput.tsx said `NO dangerouslySetInnerHTML anywhere.` — the intent was explanatory documentation of the XSS mitigation, but the grep gate `grep -Ec 'dangerouslySetInnerHTML'` counts occurrences regardless of comment vs. code context. Left as-is, this would generate a false positive on the T-01-04-03 acceptance gate.
- **Fix:** Reworded the comment to `NO raw HTML injection primitives anywhere.` — same intent, no false-positive.
- **Files modified:** components/primitives/TextInput.tsx (comment only)
- **Verification:** `grep -cE 'dangerouslySetInnerHTML' components/primitives/*.tsx | awk -F: '{sum+=$2} END{print sum}'` returns 0
- **Committed in:** 305dfee (Task 2)

---

**Total deviations:** 3 auto-fixed (2 Rule 3 blocking-dependency, 1 Rule 1 grep-gate false-positive)
**Impact on plan:** All auto-fixes were anticipated by the plan itself (plan's Task 1 Step 4 note explicitly predicted the jest mock; plan's exact-pin discipline was inherited from Plan 01-01). No scope creep. No changes to primitive prop signatures. No changes to observable behavior. Plan intent preserved 100%.

## Threat Flags

None. Wave 1 primitive layer introduces no new security surface beyond what the threat model already anticipated. All 3 `mitigate` dispositions (T-01-04-01, T-01-04-02, T-01-04-03) are closed at the primitive layer via double-guard (jest test + grep gate). The 3 `accept` dispositions (T-01-04-04 NativeWind pipeline, T-01-04-05 Banner tone, T-01-04-06 HeaderBar back nav) are correctly deferred to Plan 01-07's `(authenticated)/_layout.tsx` / route-level auth guards.

## Known Stubs

None. Every primitive renders real, observable behavior. Consumer wiring (D-04 verify-email banner state in uiStore, D-16 destructive-claim ConfirmScreen composition, D-21 profile-icon rightSlot) is deferred to Wave 2 plans by design — that is not "stub" behavior, it is plan boundary.

## Issues Encountered

- **@expo/vector-icons not in the SDK 57 baseline install:** Documented in deviation 1. Not a real bug — package is bundled with Expo runtime but must be listed in package.json for Metro resolution. Now installed at 15.1.1 for future consumer plans.
- **expo-font in Jest env:** Documented in deviation 2. Standard jest-expo limitation — icons must be mocked. Mock covers Feather + Ionicons + MaterialIcons preemptively.
- **JSDoc comment triggered grep gate:** Documented in deviation 3. Purely a mechanical accommodation of the T-01-04-03 grep gate strictness — reworded to preserve the security documentation intent without triggering a false-positive count.

## User Setup Required

None. Wave 1 primitives are code-only, no external services, no environment configuration. Wave 2 consumer plans (01-07/08/09) will require the Supabase env vars listed in Plan 01-01's SUMMARY (`EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_ACCESS_TOKEN`) — but that is not a Plan 01-04 concern.

## Next Phase Readiness

- **Plan 01-05 (list/data primitives — ListRow, Avatar, Pill, TabBar, Modal, Sheet, Toast, EmptyState, ConfirmScreen)** — can begin immediately. All patterns established here (jest mock for @expo/vector-icons, semantic Tailwind classNames, colocated `.test.tsx` with observable-behavior assertions, 44px min-h-touch enforcement) apply directly. The 4 remaining Component Inventory rows from UI-SPEC.md (line 318-327) land in Plan 01-05.
- **Plans 01-07 (auth screens), 01-08 (Groups list + in-group shell), 01-09 (Members + invite + claim flows)** — can now be authored and reviewed against a real, locked import surface. Every screen `import { Screen, HeaderBar, Button, TextInput, HelperText, LinkText, Banner } from '@/components/primitives/<Name>'` will resolve to the exact shapes documented in the plan's `<interfaces>` block.
- **Plan 01-07 D-04 verify-email banner wiring:** Banner primitive is presentation-only — Plan 01-07 owns "is this user unverified" logic (reads `authStore.verifiedFlag`) and pairs it with a uiStore dismissal flag (already landed by Plan 01-03). No primitive changes needed.
- **Plan 01-07 auth double-submit prevention:** Consumer screens do NOT need per-form debouncing — Button's `blocked` guard already prevents `onPress` from firing when `disabled` OR `loading` is true. Sign-up/sign-in/reset screens just wire `loading={mutation.isPending}` and `disabled={!formValid}`.
- **Answer to plan's info question about @expo/vector-icons:** Not previously installed; had to add (deviation 1). Plan 01-05 will inherit both the runtime dependency AND the jest mock (already covering Feather + Ionicons + MaterialIcons).
- **Answer to plan's info question about react-native-safe-area-context:** Already installed by Plan 01-01 (line 224 of 01-01-PLAN.md — pinned at 5.7.0). Screen.tsx imports SafeAreaView from it without any additional install needed.
- **Confirmation grep gates for T-01-04-01/02/03 pass:** Yes, verified — see the "Auto-fixed Issues" and grep-gate output above. All three mitigations are closed at commit time.

## Self-Check: PASSED

Verified after writing SUMMARY.md:
- **Files exist (14 primitive files + 3 modified plumbing files):**
  - `components/primitives/Screen.tsx`, `Screen.test.tsx` — FOUND
  - `components/primitives/HeaderBar.tsx`, `HeaderBar.test.tsx` — FOUND
  - `components/primitives/Banner.tsx`, `Banner.test.tsx` — FOUND
  - `components/primitives/Button.tsx`, `Button.test.tsx` — FOUND
  - `components/primitives/TextInput.tsx`, `TextInput.test.tsx` — FOUND
  - `components/primitives/HelperText.tsx`, `HelperText.test.tsx` — FOUND
  - `components/primitives/LinkText.tsx`, `LinkText.test.tsx` — FOUND
  - `jest.setup.ts`, `package.json`, `package-lock.json` — MODIFIED and staged into Task 1 commit
- **Commits exist:**
  - `0a00b2e` (Task 1: Screen + HeaderBar + Banner + @expo/vector-icons install + jest mock) — FOUND in `git log`
  - `305dfee` (Task 2: Button + TextInput + HelperText + LinkText) — FOUND in `git log`
- **Overall verification commands:**
  - `npm test -- --testPathPattern="components/primitives/.*\.test\.tsx$"` → 7 suites / 43 tests pass, 0 failing
  - `npm test -- --testPathPattern="__smoke__/nativewind\.test\.tsx$"` → Wave 0 smoke still 2/2 green (no styling-pipeline regression)
  - `npm test` (full suite) → 11 suites / 71 tests pass
  - `npm run lint` → exit 0 (Pitfall 10 rule active — no DOM primitives escaped)
  - `npm run typecheck` → exit 0
  - `for f in Screen HeaderBar Button TextInput HelperText LinkText Banner; do test -f components/primitives/$f.tsx && test -f components/primitives/$f.test.tsx; done` → all 14 files present

---

*Phase: 01-foundation-auth-groups-onboarding*
*Completed: 2026-07-14*
