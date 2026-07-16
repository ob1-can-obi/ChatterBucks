---
phase: 260716-0id-quick
plan: 01
subsystem: auth
tags:
  - auth
  - ux-fix
  - silent-failure
  - email-confirmation
  - toast
requirements_completed:
  - QUICK-260716-0id-01
dependency_graph:
  requires:
    - "@/lib/auth: signUpWithEmail (returns raw Supabase signUp data — { user, session })"
    - "@/components/primitives/Toast: Toast primitive with tone='default' + duration prop"
    - "expo-router: router.replace for post-signup navigation"
  provides:
    - "Session-aware post-signup branch: session-present → '/', session-null → '/(auth)/sign-in' + Toast"
    - "sign-up-info-toast testID for the email-confirmation-required copy"
  affects:
    - "D-01 landing behavior — still preserved when session IS present"
    - "D-13 claim flow — untouched; session-null path naturally bypasses claim useEffect gate"
tech-stack:
  added: []
  patterns:
    - "Session-shape branch on Supabase signUp result — result?.session truthy/falsy discriminates auto-confirm vs. email-confirmation-required response shapes"
    - "Two-Toast coexistence pattern: separate state (claimToast, infoToast) with distinct tones (destructive, default) and distinct testIDs — mutually exclusive at runtime because claim requires session, info fires only when session is null"
key-files:
  created: []
  modified:
    - "app/(auth)/sign-up.tsx"
    - "app/(auth)/__tests__/sign-up.test.tsx"
decisions:
  - "Separate infoToast state (not a shared unifiedToast) — preserves the shipped sign-up-claim-toast testID for D-13 regression tests, and keeps the two tones (default vs. destructive) type-simple with no discriminant union."
  - "No lib/auth.ts change — plan permitted an explicit return-type annotation only if TS complained; typecheck stayed at 0 errors via inference, so no annotation added (avoids redundant top-level Supabase type import)."
  - "Route target for null-session path is /(auth)/sign-in (not '/' or a dedicated 'verify email' screen) — this is where the user must land after clicking the confirmation email, so pre-positioning them there is the semantically correct destination."
  - "Toast copy adapted verbatim from UI-SPEC line 123 password-reset pattern: 'Check your email — we sent you a confirmation link, then sign in.' — em-dash preserved for consistency with existing UI-SPEC voice."
metrics:
  duration_minutes: 6
  tasks_completed: 1
  files_touched: 2
  test_delta: "450 → 451 (+1)"
  completed_date: 2026-07-15
---

# Quick Task 260716-0id: Fix Silent Signup No-Session UX Gap Summary

**One-liner:** Close the silent-failure UX gap on sign-up by branching on Supabase's `{ user, session: null }` email-confirmation response shape — surface a Toast with the canonical "check your email" copy and route to `/(auth)/sign-in` instead of dumping the user onto a broken Groups view with no session.

## Objective

Fix a UX-critical silent-failure: when Supabase returns `{ user, session: null }` (email confirmation required by project config), the sign-up screen previously ignored the null session and called `router.replace('/')`, landing the user on `/(authenticated)/groups` which they could not use because they had no session. After field testing surfaced this as "signup appears to succeed but nothing happens," the fix branches on `result?.session` presence.

## What Changed

### `app/(auth)/sign-up.tsx`

1. Added `const [infoToast, setInfoToast] = useState<string | null>(null)` next to the existing `claimToast` state (line 55–60 range).
2. Replaced the unconditional `router.replace('/')` in `onSubmit` with a session-shape branch:
   - `result?.session` truthy → `router.replace('/')` (D-01 landing preserved for auto-confirm/verified flows).
   - `result?.session` null/undefined → `setInfoToast('Check your email — we sent you a confirmation link, then sign in.')` + `router.replace('/(auth)/sign-in')`.
   - Both branches gated on `!claimToken` — D-13 claim path still defers navigation to the session-transition effect.
3. Added a second `Toast` render underneath the existing `claimToast` block with `tone="default"`, `duration={4000}`, `testID="sign-up-info-toast"`.
4. Extended the JSDoc block explaining the null-session UX rationale.

### `app/(auth)/__tests__/sign-up.test.tsx`

1. Added the new regression test (`'routes to sign-in with a Toast when Supabase returns session=null (email confirmation required)'`) that asserts `router.replace('/(auth)/sign-in')`, negation on `router.replace('/')`, and the exact Toast copy via `findByText`.
2. Updated 5 existing `signUpWithEmail` mock sites to return a truthy session so they still exercise the session-present branch:
   - Line 110 test (`'calls signUpWithEmail(...) on valid submit'`) — added `session: { access_token: 'stub' }` to the mockResolvedValue.
   - Line 143 test (`'redirects to / on successful signup (D-01 post-signup landing)'`) — same.
   - The four Divergence IV `mockImplementation` sites — added `return { user: { id: 'u1' }, session: { access_token: 'stub' } }` after the `session = { user: { id: 'u1' } }` authStore-side assignment, so `result?.session` in the branch is truthy and those tests continue to route to `/` (or `/groups/g-42/chat` on the successful auto-claim test).

### `lib/auth.ts`

Not modified. The plan's Step 1 permitted an explicit return-type annotation only if TypeScript complained. `npm run typecheck` returned exit 0 without one, so none was added — inference through the destructured `data` return continues to type `result.session` as `Session | null`.

## Behavior Change

| Scenario | Before | After |
|---|---|---|
| Supabase returns `{ user, session }` (auto-confirm / already-verified) | `router.replace('/')` | `router.replace('/')` (D-01 preserved) |
| Supabase returns `{ user, session: null }` (email confirmation required) | `router.replace('/')` — lands on broken empty Groups view, silent failure | Toast "Check your email — we sent you a confirmation link, then sign in." + `router.replace('/(auth)/sign-in')` |
| `claimToken` present in query params | Defers navigation to D-13 useEffect | Unchanged — new branch gated on `!claimToken` |

## Verification

| Gate | Command | Exit | Result |
|---|---|---|---|
| Baseline tests | `npm test -- --silent` (pre-task) | 0 | 450 passed / 450 total |
| Typecheck | `npm run typecheck` (`tsc --noEmit`) | 0 | Clean |
| Lint | `npm run lint` (`eslint '**/*.{ts,tsx}' --max-warnings=0`) | 0 | Clean |
| Full tests | `npm test -- --silent` (post-fix) | 0 | **451 passed / 451 total** (+1 new) |
| Sign-up suite | `jest -t "SignUp screen"` | 0 | 15 passed (14 preserved + 1 new) |
| Post-commit deletion check | `git diff --diff-filter=D --name-only HEAD~1 HEAD` | — | No deletions |

Test count delta: **450 → 451 (+1)**, matches plan's expected baseline.

## Deviations from Plan

None.

- All 5 existing mock sites updated as specified.
- New test added at the specified location (right after the `'redirects to /'` test at former line 150, before the Divergence IV comment banner).
- `lib/auth.ts` intentionally not modified because the plan gated the type annotation on "if TS complains" and typecheck passed clean.
- Toast tone (`default`), duration (`4000`), and testID (`sign-up-info-toast`) match the plan verbatim.
- D-13 claim useEffect gate (`if (!session) return;`) preserved byte-for-byte (line numbers shifted by +6 from the added `infoToast` state above, but logic identical).

The one intentional deviation from the plan's suggested annotation (line 146 of PLAN.md) was skipping the type annotation entirely, per the plan's own escape hatch ("Do NOT add a redundant return-type annotation unless `npm run typecheck` complains").

## Success Criteria — All Met

- [x] Silent-signup UX gap closed: users hitting the email-confirmation path now receive an explanatory Toast AND a semantically correct destination (sign-in, not Groups)
- [x] No regression: 450 existing tests still pass; 1 new test locks the new behavior
- [x] No architectural drift: D-13 claim flow untouched, Toast primitive contract unchanged, no new dependencies, no config changes
- [x] Atomic single commit (`ede4739`) representing one bounded UX fix
- [x] `npm run typecheck` = 0
- [x] `npm run lint` = 0
- [x] `npm test -- --silent` = 451/451

## Commit

- **SHA (short):** `ede4739`
- **SHA (full):** `ede4739a1d45dab42e4377f0da5623d70bdb8b93`
- **Title:** `feat(auth): surface email-confirmation state on signup instead of silent redirect`
- **Files:** 2 changed, 48 insertions(+), 6 deletions(-)

## Self-Check: PASSED

**Files verified on disk:**

- FOUND: `/Users/jishnuraviprolu/Desktop/chatterbucks/app/(auth)/sign-up.tsx` (modified — infoToast state + branch + second Toast render)
- FOUND: `/Users/jishnuraviprolu/Desktop/chatterbucks/app/(auth)/__tests__/sign-up.test.tsx` (modified — 5 mock updates + 1 new test)

**Commit verified in git log:**

- FOUND: `ede4739` — `feat(auth): surface email-confirmation state on signup instead of silent redirect`

**Verification gates all green:**

- typecheck exit 0 · lint exit 0 · tests 451/451 exit 0
