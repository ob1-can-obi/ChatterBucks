---
phase: quick-260716-0af
plan: 01
subsystem: auth-error-handling
tags: [auth, error-copy, rate-limit, ui-spec]
requires: []
provides:
  - "Distinct 429 error copy across all four auth screens"
  - "Typed catch block on forgot-password.tsx (was bare catch)"
affects:
  - "app/(auth)/sign-in.tsx"
  - "app/(auth)/sign-up.tsx"
  - "app/(auth)/forgot-password.tsx"
  - "app/(auth)/reset-password.tsx"
tech_stack:
  added: []
  patterns:
    - "Rate-limit branch placed BEFORE credentials/already-registered branches to give 429 precedence over 400/401/422 (a rate-limit during many failed logins is really a throttle, not a wrong-password)"
    - "lib/auth.ts line 69 (`error.status !== 400`) verified as the sole error-swallow guard — 429 is correctly re-thrown to forgot-password's catch block; no lib change required"
key_files:
  created: []
  modified:
    - "app/(auth)/sign-in.tsx"
    - "app/(auth)/sign-up.tsx"
    - "app/(auth)/forgot-password.tsx"
    - "app/(auth)/reset-password.tsx"
    - "app/(auth)/__tests__/sign-in.test.tsx"
    - "app/(auth)/__tests__/sign-up.test.tsx"
    - "app/(auth)/__tests__/forgot-password.test.tsx"
    - "app/(auth)/__tests__/reset-password.test.tsx"
decisions:
  - "429 rate-limit copy authored as new UI string (`Too many attempts. Try again in a bit.`) — UI-SPEC has no pre-authored rate-limit line, verified in plan context"
  - "429 branch is placed FIRST in the catch's if/else chain on sign-in and sign-up so a rate-limit response is not misclassified as `invalid credentials` or `already registered`"
  - "forgot-password bare `catch {}` upgraded to `catch (err: unknown)` — required to preserve anti-enumeration (400s swallowed in lib/auth.ts still resolve to success toast) while surfacing 429 distinctly"
metrics:
  duration: "2min"
  completed: "2026-07-16"
  tasks: 1
  files: 8
---

# Quick Task 260716-0af: Distinguish Rate-Limit from Network Errors Summary

**Substantive one-liner:** Adds a distinct `"Too many attempts. Try again in a bit."` copy for Supabase 429 responses across all four auth screens (sign-in, sign-up, forgot-password, reset-password) so users know to wait rather than checking their connection.

## What Was Built

Refactored the catch blocks of the four auth screens to detect `err.status === 429` and set a rate-limit-specific `submitError` string, distinct from the pre-existing UI-SPEC line 258 network fallback. Details per screen:

- **sign-in.tsx** — new 429 branch placed BEFORE the existing 400/401/`invalid` branch. Rationale (Rule: rate-limit precedence): repeated wrong-password attempts throttle before returning a 401, so `Too many attempts...` is the accurate label.
- **sign-up.tsx** — new 429 branch placed BEFORE the existing 422/`registered`/`already` branch. Same rationale: Supabase throttles repeated sign-ups before returning a semantic 422.
- **forgot-password.tsx** — bare `catch {}` replaced with `catch (err: unknown)`. Anti-enumeration is preserved: `lib/auth.ts` line 69 (`if (error && error.status !== 400) throw error;`) silently swallows 400 ("user not found"), so the success toast still fires for the "unknown email" case. 429 (which IS re-thrown) now sets `submitError` with the rate-limit copy instead of the network fallback. The success toast MUST NOT fire on 429 — asserted by the new test with `queryByTestId('forgot-password-toast')).toBeNull()`.
- **reset-password.tsx** — new 429 branch placed BEFORE the `e?.message ?? network-fallback` path. Type-assertion for `e` extended to include `status`.

Tests: appended ONE new `it(...)` case per test file (four total), each mocking a `{ status: 429, message: 'Too Many Requests' }` rejection and asserting the rate-limit copy renders in the screen's `*-submit-error` element. No existing tests modified, no test order changed.

## Deviations from Plan

None — the plan executed exactly as written.

- STEP 1 (lib/auth.ts inspection): Confirmed `if (error && error.status !== 400) throw error;` at line 69 — 429 !== 400, so 429 IS re-thrown to `forgot-password.tsx`'s catch as the plan predicted. `grep '!==' lib/auth.ts` returned exactly one hit (line 69), confirming no other error-swallow guards. No lib/auth.ts edit made.
- Pre-existing modification to `app/_layout.tsx` (NativeWind `global.css` side-effect import) was present in the working tree at task start and is OUT OF SCOPE for this task — deliberately not staged. Verified via `git diff app/_layout.tsx` (unrelated NativeWind styling fix). The 8-file commit is exactly the `files_modified` set.

## Auth / Rate-Limit Gate

No auth gate hit during execution — this task modifies error-handling code, not code that itself calls out to a rate-limited service.

## TDD Gate Compliance

Task 1 followed the RED → GREEN cycle within a single commit (per the plan's atomic-commit constraint):

- **RED:** After adding the 4 new tests, `npm test -- --silent` reported `Tests: 4 failed, 446 passed, 450 total` — exactly the predicted RED shape.
- **GREEN:** After the 4 screen edits, `npm test -- --silent` reported `Tests: 450 passed, 450 total` — all 4 new tests transitioned to pass with zero regressions.
- **REFACTOR:** Not applicable — the added branches are minimal and match the surrounding style; no refactor needed.

Because this is a quick task with a single-commit constraint, the RED and GREEN steps are not preserved as separate commits — the atomic commit is the artifact per the plan's `<output>` section.

## Verification Gates

All three gates PASSED before commit:

| Gate | Command | Exit Code | Result |
|------|---------|-----------|--------|
| typecheck | `npm run typecheck` | 0 | tsc --noEmit clean |
| lint | `npm run lint` | 0 | eslint --max-warnings=0 clean |
| tests | `npm test -- --silent` | 0 | 450 passed, 0 failed (72 suites) |

Test count: 446 baseline + 4 new = 450 passing. Matches plan's `>= 450` gate exactly.

## Manual Sanity (per plan `<verification>` block)

- `grep -c "status === 429"` across the 4 screens → 1 hit each (4 total). ✓
- `grep -c "Too many attempts"` across the 4 test files → 1 hit each (4 total). ✓
- `git diff --stat HEAD~1 HEAD` → 8 files changed (+88, -10). ✓

## Commits

- `e4d2952` — `fix(auth): distinguish 429 rate-limit from network errors across auth screens` (8 files)

## Files Modified

- `app/(auth)/sign-in.tsx` — 429 branch added before 400/401 branch
- `app/(auth)/sign-up.tsx` — 429 branch added before 422/already-registered branch
- `app/(auth)/forgot-password.tsx` — bare `catch {}` upgraded to `catch (err: unknown)`; 429 branch added; anti-enum success-toast path preserved
- `app/(auth)/reset-password.tsx` — 429 branch added before raw-message-or-network-fallback
- `app/(auth)/__tests__/sign-in.test.tsx` — one new test case (rate-limit precedence over invalid-credentials)
- `app/(auth)/__tests__/sign-up.test.tsx` — one new test case (rate-limit precedence over already-registered)
- `app/(auth)/__tests__/forgot-password.test.tsx` — one new test case (rate-limit copy in submitError, success toast MUST NOT fire)
- `app/(auth)/__tests__/reset-password.test.tsx` — one new test case (rate-limit copy in submitError)

## Files NOT Touched (per constraints)

- `lib/auth.ts` — confirmed unchanged (429 already re-thrown at line 69 as-shipped)
- `.eslintrc*`, `eslint.config.*`, `tsconfig.json` — no config relaxation
- `.planning/phases/02-real-time-chat-substrate/02-UAT.md` — explicitly excluded
- `app/_layout.tsx` — pre-existing NativeWind fix, out of scope for this task

## Deferred Issues

None.

## Known Stubs

None. All new copy strings are user-facing final text.

## Self-Check: PASSED

- `.planning/quick/260716-0af-distinguish-rate-limit-from-network-erro/260716-0af-SUMMARY.md` → written (this file)
- Commit `e4d2952` → present in `git log --oneline` (verified pre-summary)
- All 8 files in the commit → match `files_modified` in PLAN.md exactly
- Rate-limit copy renders on all 4 screens for `err.status === 429` → verified by the 4 new tests (all pass)
- Anti-enumeration preserved on forgot-password → verified by the existing success-toast test (line 31) still passes AND the new 429 test asserts the toast is NOT displayed
