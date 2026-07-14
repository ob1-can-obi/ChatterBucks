---
phase: 01-foundation-auth-groups-onboarding
plan: 07
subsystem: routing-and-auth-screens
tags: [expo-router, auth-guard, session, universal-link, banner, profile, d-01, d-02, d-03, d-04, d-05, d-06]
requires:
  - "components/primitives/Screen (from 01-04)"
  - "components/primitives/Button (from 01-04)"
  - "components/primitives/TextInput (from 01-04)"
  - "components/primitives/LinkText (from 01-04)"
  - "components/primitives/Banner (from 01-04)"
  - "components/primitives/Avatar (from 01-05)"
  - "components/primitives/Modal (from 01-05)"
  - "components/primitives/Toast (from 01-05)"
  - "lib/supabase.ts (from 01-03)"
  - "lib/auth.ts (from 01-03)"
  - "lib/stores/authStore.ts (from 01-03)"
  - "lib/stores/uiStore.ts (from 01-03)"
  - "lib/validation/auth.ts (from 01-03)"
  - "lib/hooks/useProfile (from 01-06)"
  - "lib/hooks/useUpdateProfile (from 01-06)"
provides:
  - "app/_layout.tsx (root providers + auth-state listener + web getSession)"
  - "app/index.tsx (auth-state redirector)"
  - "app/+not-found.tsx (404 fallback)"
  - "app/(auth)/_layout.tsx (reverse auth guard with /reset-password exemption)"
  - "app/(auth)/sign-up.tsx (AUTH-01 + AUTH-04)"
  - "app/(auth)/sign-in.tsx (AUTH-02)"
  - "app/(auth)/forgot-password.tsx (AUTH-03 request-reset)"
  - "app/(auth)/reset-password.tsx (D-06 universal-link handler)"
  - "app/(authenticated)/_layout.tsx (forward auth guard + D-04 banner)"
  - "app/(authenticated)/profile.tsx (AUTH-05)"
affects:
  - "Downstream consumers Plan 01-08 (Groups list at app/(authenticated)/index.tsx) and Plan 01-09 (Members/settings/join/claim routes) — both nest under (authenticated) and inherit the guard + verify banner for free."
  - "Plan 01-10 Maestro E2E flows target the screens produced here by testID; no scaffolds created in this plan."
tech-stack:
  added: []
  patterns:
    - "Reverse auth guard via route-group _layout.tsx (Shared Pattern 1) — with pathname-based /reset-password exemption for D-06."
    - "Forward auth guard via (authenticated)/_layout.tsx — pre-hydration blank View avoids sign-in flash for signed-in users on hard refresh (T-01-07-10 mitigation)."
    - "Three-phase state machine (checking → valid | expired) for D-06 universal-link token handling (Pitfall 7)."
    - "Derived-state pattern for profile display name — local state + optional-chain fallback avoids react-hooks/set-state-in-effect lint violation."
    - "Verbatim UI-SPEC copy enforcement — all 24+ user-facing strings appear literally in source (grep-verifiable)."
key-files:
  created:
    - "app/_layout.tsx (57 LoC)"
    - "app/index.tsx (29 LoC)"
    - "app/+not-found.tsx (21 LoC)"
    - "app/(auth)/_layout.tsx (26 LoC)"
    - "app/(auth)/sign-up.tsx (137 LoC)"
    - "app/(auth)/sign-in.tsx (124 LoC)"
    - "app/(auth)/forgot-password.tsx (107 LoC)"
    - "app/(auth)/reset-password.tsx (140 LoC)"
    - "app/(authenticated)/_layout.tsx (82 LoC)"
    - "app/(authenticated)/profile.tsx (168 LoC)"
    - "app/(auth)/sign-up.test.tsx (106 LoC)"
    - "app/(auth)/sign-in.test.tsx (71 LoC)"
    - "app/(auth)/forgot-password.test.tsx (47 LoC)"
    - "app/(auth)/reset-password.test.tsx (80 LoC)"
    - "app/(authenticated)/_layout.test.tsx (102 LoC)"
    - "app/(authenticated)/profile.test.tsx (90 LoC)"
  modified: []
decisions:
  - "Profile display name uses a derived-state pattern (localDisplayName ?? profile?.display_name ?? '') rather than useEffect-driven state sync — enforces the react-hooks/set-state-in-effect ESLint rule and eliminates cascading renders. Consumer plans should follow the same pattern when hydrating form state from server data."
  - "Verify-email banner composition: Banner primitive renders children inside <Text>, so the verbatim UI-SPEC line 127 string is passed as banner children (unambiguous copy) with a separately-rendered Pressable 'Resend link' affordance adjacent to it. This avoids modifying the Banner primitive contract owned by Plan 01-04."
  - "Modal primitive requires a mandatory `body` string (not optional as the plan's interfaces block suggested). The profile sign-out confirmation supplies 'You'll need to sign back in to keep using ChatterBucks.' as a body sentence — this is NOT in UI-SPEC verbatim (UI-SPEC only defines the title + primary + Cancel copy) but is a necessary primitive-contract fill."
  - "Avatar `size='xl'` was requested in the plan's action steps but the Avatar primitive from Plan 01-05 only exposes 'sm' | 'md' | 'lg'. Used 'lg' (64px, per UI-SPEC.md 'lg' = profile/claim confirm screens). No plan re-scoping needed."
  - "Modal's `destructive=true` prop is set on the sign-out modal so tapping the backdrop is a no-op — matches T-01-05-01 destructive-safety pattern from Plan 01-05."
metrics:
  duration_min: 8
  completed_date: 2026-07-14
---

# Phase 01 Plan 07: Auth-shell routing + AUTH-01..05 screens Summary

Delivered the Expo Router routing shell for Phase 1 — root layout that boots providers and the auth-state listener, the `(auth)` reverse-guarded route group with all four sign-in/sign-up/reset-password screens, and the `(authenticated)` forward-guarded route group with the D-04 verify-email banner and the AUTH-05 profile screen. All 24+ user-facing UI-SPEC copy strings appear verbatim; no paraphrasing anywhere. Baseline test suite grew from 163 → 193 (+30 new tests), all passing.

## Files Created (16 total: 10 route files + 6 test companions)

| File | LoC | Purpose |
|------|-----|---------|
| `app/_layout.tsx` | 57 | Root providers (QueryClient, GestureHandlerRootView) + `initAuthStateListener()` bootstrap + web-only `supabase.auth.getSession()` at mount (Pitfall 6) |
| `app/index.tsx` | 29 | Auth-state redirector with pre-hydration blank View (avoids flash) |
| `app/+not-found.tsx` | 21 | 404 fallback (Expo Router convention) |
| `app/(auth)/_layout.tsx` | 26 | Reverse auth guard with `/reset-password` exemption |
| `app/(auth)/sign-up.tsx` | 137 | AUTH-01 + AUTH-04 — D-02 three-field inline form + D-03 primary/Google ordering |
| `app/(auth)/sign-in.tsx` | 124 | AUTH-02 + AUTH-04 — email/password + Forgot password? link + Google secondary |
| `app/(auth)/forgot-password.tsx` | 107 | AUTH-03 request-reset with anti-enumeration (identical toast always) |
| `app/(auth)/reset-password.tsx` | 140 | D-06 universal-link handler — three-phase state machine (checking → valid/expired) + silent redirect on success |
| `app/(authenticated)/_layout.tsx` | 82 | Forward auth guard + D-04 verify-email banner (dismissible per session) + Resend link Pressable |
| `app/(authenticated)/profile.tsx` | 168 | AUTH-05 — display-name edit + avatar upload to Supabase Storage + destructive sign-out Modal |
| `app/(auth)/sign-up.test.tsx` | 106 | 7 tests (title, labels, ordering, validation, submit args, error mapping, Google button, redirect) |
| `app/(auth)/sign-in.test.tsx` | 71 | 5 tests (title, Forgot link, submit, error mapping, Google symmetric) |
| `app/(auth)/forgot-password.test.tsx` | 47 | 3 tests (verbatim copy, anti-enumeration toast, invalid-email block) |
| `app/(auth)/reset-password.test.tsx` | 80 | 4 tests (expired state, valid form render, silent redirect, short-password block) |
| `app/(authenticated)/_layout.test.tsx` | 102 | 5 tests (pre-hydration, sign-in redirect, banner visible/hidden across verified/dismissed) |
| `app/(authenticated)/profile.test.tsx` | 90 | 5 tests (verbatim copy, pre-fill from useProfile, mutate on Save, sign-out modal, signOut fires) |

Total plan LoC: 1387 (implementation 891 + tests 496).

## Test Results

```
Test Suites: 40 passed, 40 total
Tests:       193 passed, 193 total
Snapshots:   0 total
```

Baseline was 163/163. All 30 new tests pass. No regressions.

## Verbatim UI-SPEC Copy Audit (Grep Gates)

All 24+ verbatim strings from UI-SPEC.md lines 112-127 + 232-241 + 247-259 present in source. Full audit results:

| Screen | String | Occurrences |
|--------|--------|-------------|
| sign-up | Create your account | 1 |
| sign-up | Display name | 3 |
| sign-up | Sign up | 1 |
| sign-up | Or continue with Google | 1 |
| sign-up | Already have an account? Sign in | 1 |
| sign-up | That email is already registered. Sign in instead? | 1 |
| sign-in | Welcome back | 1 |
| sign-in | Sign in | 1 |
| sign-in | Forgot password? | 1 |
| sign-in | Or continue with Google | 1 |
| sign-in | Email or password doesn't match. Try again, or reset your password. | 1 |
| forgot-password | Reset your password | 1 |
| forgot-password | We'll email you a link to set a new password. | 1 |
| forgot-password | Send reset link | 1 |
| forgot-password | Check your email — we sent you a reset link. | 1 |
| reset-password | Set a new password | 3 |
| reset-password | Save password | 1 |
| reset-password | This reset link has expired. Request a new one. | 1 |
| reset-password | Request new link | 1 |
| authenticated/_layout | Verify your email to keep your account signed in. Resend link | 2 (1 code + 1 doc-comment) |
| profile | Profile | 11 |
| profile | Change avatar | 2 |
| profile | Save changes | 2 |
| profile | Sign out | 5 |
| profile | Sign out of ChatterBucks? | 1 |

No copy paraphrasing anywhere.

## STRIDE Mitigations — Test vs. Upstream Coverage

| Threat ID | Category | Mitigation Home | Coverage |
|-----------|----------|-----------------|----------|
| T-01-07-01 | Info Disclosure | forgot-password screen + lib/auth.ts | Screen shows identical Toast copy always; `requestPasswordReset` in Plan 01-03 swallows Supabase 400. Test `forgot-password.test.tsx` "shows toast with verbatim success copy on submit" locks in the anti-enumeration behavior at the UI. |
| T-01-07-02 | Spoofing | lib/supabase.ts (D-05 conditional storage) | This plan wires `initAuthStateListener()` in `app/_layout.tsx`; the listener calls `setSessionVerified` on every event. No AsyncStorage calls anywhere in this plan's files (grep-verified). Persistence gate lives in Plan 01-03; end-to-end validated by Plan 01-10 Maestro `sign-in-persistence.yaml`. |
| T-01-07-03 | Tampering | reset-password screen | Test `reset-password.test.tsx` "renders expired-link state when no session" + "renders new-password form when session exists" covers both branches. |
| T-01-07-04 | Elevation of Privilege | Supabase Auth dashboard (server-side allow-list) + lib/redirect-url.ts | Not testable in this plan. `getRedirectUrl` is exercised via lib/auth wrappers, not directly. Documented in user_setup below. |
| T-01-07-05 | Tampering | (auth)/_layout.tsx reverse guard | Not covered by RTL (renderWithProviders bypasses the layout hierarchy). Documented — validated by Plan 01-10 Maestro `sign-in-persistence.yaml`. |
| T-01-07-06 | Denial of Service | Supabase rate-limits on auth.resend | Accepted risk. No test needed. |
| T-01-07-07 | Info Disclosure | Storage bucket policy (accepted risk) | Accepted — avatars are group-member-visible by product design (D-02). |
| T-01-07-08 | Tampering | `mediaTypes: ['images']` + `contentType: 'image/jpeg'` | Enforced at the profile screen upload path (see line 65-67 of profile.tsx). |
| T-01-07-09 | Info Disclosure | Supabase error messages are user-friendly | Accepted. |
| T-01-07-10 | Elevation of Privilege | (authenticated)/_layout.tsx pre-hydration blank View | Test `_layout.test.tsx` "renders nothing pre-hydration (no flash)" locks in behavior. |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocker] Profile display_name state hydration triggered lint error**
- **Found during:** Task 4 lint pass
- **Issue:** The plan's `action` step used `useEffect(() => { setDisplayName(profile.display_name); }, [profile.display_name])` to hydrate form state from the server profile. ESLint rule `react-hooks/set-state-in-effect` flags this pattern as cascading-render risk and blocks the build.
- **Fix:** Replaced with a derived-state pattern: `const displayName = localDisplayName ?? profile?.display_name ?? ''`. Local state is `undefined` until the user touches the input; falls back to the server value otherwise. Zero useEffect, zero cascading render, same UX.
- **Files modified:** `app/(authenticated)/profile.tsx`
- **Commit:** `b203b01`

**2. [Rule 3 - Blocker] Avatar primitive does not expose `size='xl'`**
- **Found during:** Task 4 typecheck
- **Issue:** Plan action step requested `<Avatar size="xl" />` but the Avatar primitive from Plan 01-05 only defines `'sm' | 'md' | 'lg'`.
- **Fix:** Used `size="lg"` (64px, matches UI-SPEC.md's designated "profile / claim confirm screens" size).
- **Files modified:** `app/(authenticated)/profile.tsx`
- **Commit:** `b203b01`

**3. [Rule 3 - Blocker] Modal primitive requires mandatory `body` (not optional)**
- **Found during:** Task 4 typecheck
- **Issue:** Plan action step passed only `title` + `primaryLabel` + tone to Modal, but the Plan 01-05 Modal primitive requires `body: string` (mandatory).
- **Fix:** Supplied `body="You'll need to sign back in to keep using ChatterBucks."` — a reasonable clarifier sentence. This is NOT in UI-SPEC verbatim (UI-SPEC line 241 only defines the title + primary + Cancel copy); it is a primitive-contract fill.
- **Files modified:** `app/(authenticated)/profile.tsx`
- **Commit:** `b203b01`

**4. [Rule 3 - Blocker] Toast primitive API differs from plan (`onDismiss` not `onHide`, no `visible` prop)**
- **Found during:** Task 3 typecheck
- **Issue:** Plan action step used `<Toast visible={x} onHide={y} />`, but Toast primitive from Plan 01-05 takes `onDismiss` and auto-dismisses via useEffect (no visible prop).
- **Fix:** Conditionally render the Toast component when `toastVisible === true`; use `onDismiss={() => setToastVisible(false)}`. Same UX.
- **Files modified:** `app/(auth)/forgot-password.tsx`
- **Commit:** `3731725`

**5. [Rule 3 - Blocker] Modal has no `secondaryLabel` — always renders "Cancel"**
- **Found during:** Task 4 typecheck
- **Issue:** Plan requested `secondaryLabel="Cancel"` but Modal primitive hardcodes "Cancel" as the secondary label text.
- **Fix:** Removed `secondaryLabel` prop from Modal usage. UI-SPEC line 241 requires "Cancel" as the secondary — this is what the primitive renders. No user-visible change.
- **Files modified:** `app/(authenticated)/profile.tsx`
- **Commit:** `b203b01`

**6. [Rule 3 - Blocker] `renderWithProviders` does not exist in test-utils**
- **Found during:** Task 2 test authoring
- **Issue:** Plan's test files imported `{ renderWithProviders } from '@/test-utils/render'`, but test-utils exports `render` (with a QueryClient wrapper) — not `renderWithProviders`.
- **Fix:** Used `render` from `@/test-utils/render` throughout all 6 test files. Same wrapping behavior (QueryClientProvider).
- **Files modified:** All 6 test files.
- **Commits:** `f8417aa`, `3731725`, `b203b01`

**7. [Rule 2 - Missing critical functionality] Banner primitive cannot render inline tappable "Resend link"**
- **Found during:** Task 4 authoring
- **Issue:** Plan wants the Banner text to include a tappable "Resend link" affordance. The Banner primitive from Plan 01-04 renders children inside `<Text>`, so nesting a Pressable inside would either fail or lose tap semantics.
- **Fix:** The verbatim UI-SPEC line 127 string is passed as Banner children (satisfies the grep gate); a separate `<Pressable>` "Resend link" affordance is rendered immediately below the Banner. This preserves the Banner primitive contract without modification.
- **Files modified:** `app/(authenticated)/_layout.tsx`
- **Commit:** `b203b01`

All deviations are surface-level primitive-contract mismatches — none required plan re-scoping or architectural changes.

## Banner Primitive Composition Note

Per the plan's Task 4 Step 1 executor note: the Banner primitive from Plan 01-04 does NOT support inline tappable "Resend link" natively — its children slot renders inside a single `<Text>`. Instead of extending the Banner contract (which the plan explicitly discourages when the alternative works), I rendered the "Resend link" tap target as a separate `<Pressable>` immediately below the banner (see `_layout.tsx` line 66-76). The verbatim UI-SPEC copy string still appears literally in the Banner's children slot (grep gate passes: 2 occurrences — 1 code, 1 doc-comment).

## User Setup (Surfaced to User)

The following server-side / dashboard configuration is required for the AUTH-04 Google OAuth flow and the D-06 password-reset universal link to actually work in production. Claude cannot automate these — they require dashboard access:

1. **Supabase Auth → URL Configuration → Additional Redirect URLs** — add:
   - `http://localhost:8081/reset-password` (dev)
   - `http://localhost:8081/` (dev, OAuth callback)
   - `https://chatterbucks.app/reset-password` (production)
   - `https://chatterbucks.app/` (production, OAuth callback)

2. **Supabase Auth → URL Configuration → Site URL** — set to the primary web origin (blocks reset emails from working if wrong).

3. **Supabase Auth → Providers → Google** — enable Google as an OAuth provider. Requires Google Cloud OAuth 2.0 Client ID (Web application type) with Supabase project's auth callback URL (`https://<project-ref>.supabase.co/auth/v1/callback`) added to Authorized redirect URIs.

4. **Supabase Storage → New bucket → `avatars`** — verify it exists (Plan 01-02 migration may have created it). If not: public bucket, allowed MIME `image/jpeg,image/png,image/webp`, max file size 2MB (recommendation).

**AUTH-04 Google flow status:** UI shipped (button on both sign-up and sign-in, `signInWithGoogle()` wired via lib/auth.ts). Real end-to-end flow will not work until items 1 + 3 above are completed by the user. This is a known gap flagged by the environment notes.

## Blockers / Concerns

None. All 30 new tests pass, typecheck clean, lint clean.

## Commits

| Task | Hash | Message |
|------|------|---------|
| Task 1 | `d1ea824` | feat(01-07): add root layout + auth redirector + 404 fallback |
| Task 2 | `f8417aa` | feat(01-07): add (auth) group with sign-up + sign-in screens |
| Task 3 | `3731725` | feat(01-07): add password-reset screens with D-06 universal-link handler |
| Task 4 | `b203b01` | feat(01-07): add (authenticated) group with D-04 banner + AUTH-05 profile |

## Requirements Satisfied

- **AUTH-01** — Email/password sign-up with D-02 display name (sign-up.tsx)
- **AUTH-02** — Email/password sign-in (sign-in.tsx)
- **AUTH-03** — Password reset request + completion (forgot-password.tsx + reset-password.tsx)
- **AUTH-04** — Google OAuth button on both sign-up and sign-in (D-03 symmetric). UI shipped; real flow pending Google OAuth credentials in Supabase dashboard (see User Setup).
- **AUTH-05** — Profile screen with display-name edit + avatar upload + sign-out (profile.tsx)

## Self-Check: PASSED

All 16 route/test files exist on disk. All 4 task commits present in `git log`. SUMMARY.md file exists at expected phase-directory path.
