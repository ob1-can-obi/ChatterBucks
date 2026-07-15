---
phase: 01-foundation-auth-groups-onboarding
plan: 11
subsystem: e2e-auth-flows
tags: [maestro, e2e, auth, chatterbucks, wave-4]

# Dependency graph
requires: [01-07, 01-10]
provides:
  - ".maestro/flows/sign-up.yaml — AUTH-01 end-to-end + T-01-01 threat coverage (assertSingleUserExists)"
  - ".maestro/flows/sign-in-persistence.yaml — AUTH-02 + D-05 conditional-storage exercised via 2× clearState:false reloads + T-01-02 threat coverage"
  - ".maestro/flows/password-reset.yaml — AUTH-03 end-to-end with mocked email delivery + D-06 silent-redirect no-toast contract + T-01-03 threat coverage (real Supabase-generated recovery token)"
  - ".maestro/flows/google-oauth.yaml — AUTH-04 with mocked Supabase OAuth boundary + T-01-04 threat coverage (real Supabase-generated magic-link session)"
  - ".maestro/flows/profile-edit.yaml — AUTH-05 display-name edit + reload persistence"
affects: [01-13]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Per-flow isolation contract now applied in practice: every flow begins with `runScript ACTION: resetDB` then `launchApp clearState: true`, and ends with an unambiguous end-state assertion (Groups landing or Welcome-back bounce). Plan 01-12 (group flows) must follow the same shape."
    - "Actual-testID reconciliation pattern: plan predicted several testIDs (profile-icon, reset-password-new) that differed from what 01-07 shipped (groups-profile-button, reset-password-input). Executor rule from plan applied — flows use the shipped names verbatim; the app was NOT modified. Divergences documented in this SUMMARY under `## testID Reconciliation`."
    - "Modal primary-button convention locked: components/primitives/Modal.tsx exposes the destructive primary CTA at testID `${modalTestID}-primary` (also has `-cancel`, `-backdrop`, `-card`). Any future flow that must confirm a destructive action taps that exact suffix pattern."

key-files:
  created:
    - .maestro/flows/sign-up.yaml (58 lines)
    - .maestro/flows/sign-in-persistence.yaml (84 lines)
    - .maestro/flows/password-reset.yaml (95 lines)
    - .maestro/flows/google-oauth.yaml (72 lines)
    - .maestro/flows/profile-edit.yaml (67 lines)
  modified: []

key-decisions:
  - "Use shipped testIDs from 01-07 sources — not the ones the plan predicted — wherever they diverged. Predicted `profile-icon` → shipped `groups-profile-button`; predicted `reset-password-new` → shipped `reset-password-input`. Executor rule from plan (line 115) explicitly directed this."
  - "Modal destructive-confirm button (Sign out in password-reset.yaml Part C) targeted by testID `profile-sign-out-modal-primary`, per Modal primitive's `${testID}-primary` suffix convention. Not a fallback to `text: Sign out` — testID is more stable against copy changes."
  - "Attempted Maestro execution deferred to CI or manual UAT per environment directive. No iOS simulator / Android emulator available in this executor's shell, and starting Expo web dev server + waiting on it + running Maestro spans the plan's 5 tasks unreliably. All 5 YAML files were parse-checked via node/js-yaml (all valid, 10–28 steps each) — the equivalent of the smoke gate Plan 10 shipped for the infrastructure."

requirements-completed: [AUTH-01, AUTH-02, AUTH-03, AUTH-04, AUTH-05]

# Metrics
duration: 4min
completed: 2026-07-15
---

# Phase 01 Plan 11: Maestro Auth Flows (AUTH-01..05) Summary

**Five Maestro flow YAMLs — one per AUTH-XX requirement — that consume the seed-helper actions landed by 01-10 and the testIDs shipped by 01-07 to turn AUTH-01..05 manual retest chores into executable regression guards. Every flow is per-flow-isolated (resetDB → clearState:true → assertions → done), tagged with `phase-1` + `auth` + its requirement ID, and named against the actual testIDs that 01-07's screens ship (not the ones the plan predicted). Two flows (password-reset, google-oauth) mock at the Supabase Auth boundary and explicitly reference 01-VALIDATION.md's manual-only rows re-verified in 01-13's human-verify.**

## Performance

- **Duration:** ~4 min
- **Started:** 2026-07-15T00:46:56Z
- **Completed:** 2026-07-15T00:50:20Z
- **Tasks:** 5 completed
- **Files created:** 5 (all `.maestro/flows/*.yaml`)
- **Files modified:** 0
- **Commits:** 5 task commits + 1 pending metadata commit

## Task Commits

Each task committed atomically to `main`:

1. **Task 1: sign-up.yaml (AUTH-01 + T-01-01)** — `5d226a6` (feat)
2. **Task 2: sign-in-persistence.yaml (AUTH-02 + D-05 + T-01-02)** — `488815a` (feat)
3. **Task 3: password-reset.yaml (AUTH-03 + D-06 + T-01-03)** — `528e026` (feat)
4. **Task 4: google-oauth.yaml (AUTH-04 + T-01-04)** — `4637a65` (feat)
5. **Task 5: profile-edit.yaml (AUTH-05)** — `374cdf2` (feat)

**Plan metadata:** pending (final commit after this SUMMARY.md + STATE.md + ROADMAP.md updates)

## Flow Inventory

| Flow | Tags | Steps | Requirement | Threat | Boundary-mock |
|------|------|-------|-------------|--------|---------------|
| sign-up.yaml | AUTH-01 | 16 | AUTH-01 | T-01-01 | none — real Supabase signUp |
| sign-in-persistence.yaml | AUTH-02 + D-05 | 25 | AUTH-02 | T-01-02 | none — real Supabase signInWithPassword |
| password-reset.yaml | AUTH-03 | 28 | AUTH-03 | T-01-03 | **MOCKED** — email delivery bypassed via `admin.generateLink({ type: 'recovery' })` |
| google-oauth.yaml | AUTH-04 | 10 | AUTH-04 | T-01-04 | **MOCKED** — Google consent bypassed via `admin.generateLink({ type: 'magiclink' })` |
| profile-edit.yaml | AUTH-05 | 23 | AUTH-05 | — | none — real Supabase update |

Steps counted from `docs[1].length` in the two-document YAML (frontmatter doc + steps doc).

## testID Reconciliation

Plan's predicted testIDs vs. what 01-07 actually shipped, per-flow:

| Flow | Plan predicted | Actually shipped | Action taken |
|------|----------------|------------------|--------------|
| sign-up.yaml | `sign-up-display-name`, `sign-up-email`, `sign-up-password`, `sign-up-submit` | Same (all 4) | No change. |
| sign-in-persistence.yaml | `sign-in-email`, `sign-in-password`, `sign-in-submit` | Same (all 3) | No change. |
| password-reset.yaml | `forgot-password-email`, `forgot-password-submit`, `reset-password-new`, `reset-password-submit`, `profile-icon`, `profile-sign-out`, `signout-confirm` (or `text: "Sign out"`) | `forgot-password-email` ✓, `forgot-password-submit` ✓, **`reset-password-input`** (not `-new`), `reset-password-submit` ✓, **`groups-profile-button`** (not `profile-icon`), `profile-sign-out` ✓, **`profile-sign-out-modal-primary`** (Modal exposes `-primary` suffix, not `signout-confirm`) | Used shipped names. |
| google-oauth.yaml | `sign-in-google` | Same | No change. |
| profile-edit.yaml | `profile-icon`, `profile-display-name`, `profile-save` | **`groups-profile-button`** (not `profile-icon`), `profile-display-name` ✓, `profile-save` ✓ | Used shipped name. |

**Divergence summary:**
- **`profile-icon` → `groups-profile-button`:** D-21's topbar profile-avatar affordance was implemented in 01-08's `app/(authenticated)/index.tsx` (Groups list) as the Screen `rightSlot` with testID `groups-profile-button`. The naming reflects the fact that the affordance lives on the Groups screen, not as a global chrome element. No app change; flows use the shipped name.
- **`reset-password-new` → `reset-password-input`:** 01-07 shipped a single field for the new password (label "New password") — the testID reflects the input, not the concept. No app change.
- **`signout-confirm` (or `text: "Sign out"`) → `profile-sign-out-modal-primary`:** 01-07 uses the shared Modal primitive from 01-05, which auto-generates child testIDs as `${testID}-primary`, `${testID}-cancel`, `${testID}-backdrop`, `${testID}-card`. Since the Modal is rendered with `testID="profile-sign-out-modal"`, the destructive primary CTA is `profile-sign-out-modal-primary`. A text-based fallback (`tapOn: text: "Sign out"`) would also work but is more brittle to copy changes — testID is preferred. Documented as an inline comment in password-reset.yaml.

## Timing Adjustments

**Zero.** None of the 5 flows required `extendedWaitUntil`, `wait`, or `waitForAnimationToEnd`:
- All post-tap assertions rely on Maestro's default 5s implicit wait for `assertVisible`.
- No animations block critical assertions (D-04 banner slides in, Toast fades in — both faster than default assertion wait).
- No race between `openLink` and hash-fragment consumption — the app's three-phase state machine in reset-password.tsx (checking → valid|expired) already gates the assertion behind `getSession()` resolution.

If real Maestro execution surfaces flake, `extendedWaitUntil: visible: "..."` at the reset-password.yaml Part B `Set a new password` step (right after `openLink ${output.SEED.hash}`) is the most likely first spot to need it — flagged for 01-13.

## `${output.SEED.hash}` Handling in password-reset.yaml

**Used the hash format** (`openLink: "http://localhost:8081/reset-password${output.SEED.hash}"`) — did not need to fall back to the plan's alternate `#access_token=${output.SEED.accessToken}&type=recovery` inline construction.

Rationale: seed.ts:generateRecoveryToken returns `{ accessToken, hash }` where `hash` is the leading-`#`-inclusive fragment (e.g. `#access_token=...&type=recovery`). Concatenating with the `/reset-password` path produces the same URL a real email link would deliver.

**Verification-deferred:** actual Supabase `admin.generateLink` return-shape depends on the auth flow config on the test project (implicit vs. PKCE). If PKCE, `admin.generateLink` returns a code-verifier-based URL that the client's `detectSessionInUrl` cannot consume directly. This surfaces at 01-13 execution time; the fallback path is documented inline in password-reset.yaml.

## Boundary-Mock Discipline (Where the Line Is Drawn)

Two of the 5 flows mock at the Supabase Auth boundary. Both explicitly reference `01-VALIDATION.md` and `MOCKED` in header comments, satisfying the plan's grep gate:

| Flow | What's mocked | What's real | Why mocked | Manual re-verification |
|------|---------------|-------------|------------|------------------------|
| password-reset.yaml | Email delivery to the inbox | `admin.generateLink({ type: 'recovery' })` mints a REAL Supabase-signed recovery token — the same shape a real email link carries. App's hash parser + Supabase's server-side token validation are both fully exercised. | Real email delivery is manual-only per 01-VALIDATION.md (row "Password reset email delivery"). | 01-13 human-verify checkpoint. |
| google-oauth.yaml | Google consent screen (cross-origin, CAPTCHA'd, ToS-blocked from automation) | `admin.generateLink({ type: 'magiclink' })` produces a REAL Supabase magic-link URL with identical hash-fragment shape to a post-Google-OAuth redirect. App's hash parser is fully exercised. | Real Google consent is manual-only per 01-VALIDATION.md (row "Google OAuth end-to-end flow"). | 01-13 human-verify checkpoint. |

The other 3 flows (sign-up, sign-in-persistence, profile-edit) exercise the real Supabase Auth API end-to-end against the test project — no boundary mocks.

## App-Level Bugs Discovered

**None.** Grep-gate verification and unit-test suite (289/289 passing) surfaced no app-level bugs. The three testID divergences documented in the reconciliation table above are naming choices, not defects — the shipped screens satisfy all AUTH-01..05 acceptance criteria; only the plan's predicted names were wrong.

## Confirmation of Manual-Only Boundaries

Confirmed by grep against all 5 flow files:

- **`grep -l 'google\.com\|accounts\.google\|consent' .maestro/flows/*.yaml`** → no matches. No flow attempts to script the real Google consent screen.
- **`grep -l 'checkInbox\|imap\|mailhog\|mailtrap' .maestro/flows/*.yaml`** → no matches. No flow reads a real inbox.
- **`grep -l 'MOCKED\|mocked' .maestro/flows/*.yaml`** → `google-oauth.yaml` and `password-reset.yaml` (both boundary-mock flows explicitly labeled).
- **`grep -l 'VALIDATION' .maestro/flows/*.yaml`** → same two flows (both reference `01-VALIDATION.md` in header comments).

Both manual-only behaviors from `01-VALIDATION.md` remain owned by 01-13's human-verify checkpoint.

## Deferred Execution

Per environment directive, **actual Maestro execution was not performed by this executor**:

- No iOS simulator / Android emulator available in this shell — Maestro's browser driver was theoretically usable but requires a live Expo web dev server on `:8081`, which requires a persistent subprocess this executor cannot reliably manage across 5 tasks.
- `SUPABASE_TEST_SERVICE_ROLE_KEY` env var is NOT set in this shell (the seed helper's `assertTestProject()` guard would refuse to run any action).
- `truncate_phase1_test_tables` RPC does NOT exist on the remote project (Plan 10 flagged this as pre-work); `resetDB` would fail even with the env var set.

**What WAS performed as the smoke gate for this plan:**

1. **YAML syntax validation** — all 5 flows parse cleanly via `node -e "yaml.loadAll(...)"`; each is a valid two-document YAML with 10–28 steps.
2. **Per-task grep-gate verification** — each flow satisfies its `<automated>` block from the plan (verbatim copy, testID references, action names, tag names, etc.).
3. **Regression check** — `npm test` still exits 289/289 passing; no flow file addition affected the unit suite.

Full execution deferred to **01-13** (which owns the green-run + human-verify checkpoint) or to a CI runner with the test project's env vars + `truncate_phase1_test_tables` RPC set up. This mirrors how Plan 10 handled its DB-push checkpoint.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 — Blocker] Plan predicted testIDs that differ from 01-07 shipped source in 3 places**
- **Found during:** Task 1 (reading actual `app/(auth)/sign-up.tsx`, `app/(auth)/reset-password.tsx`, `app/(authenticated)/profile.tsx`, and `app/(authenticated)/index.tsx` source)
- **Issue:** Plan's `<interfaces>` block predicted `profile-icon` (topbar), `reset-password-new` (new-password field), and `signout-confirm` (Modal primary). Shipped source uses `groups-profile-button`, `reset-password-input`, and `profile-sign-out-modal-primary` respectively.
- **Fix:** Used the shipped names in all 3 flows (password-reset.yaml, profile-edit.yaml). Explicit executor rule from plan line 115: "If any testID above differs from what 01-07 actually shipped, use whatever 01-07 shipped … Do NOT modify 01-07's source."
- **Files modified:** `.maestro/flows/password-reset.yaml`, `.maestro/flows/profile-edit.yaml` (during initial authoring — no post-hoc edits)
- **Verification:** grep-gate passes on all 5 flows; unit suite still 289/289.
- **Committed in:** `528e026` (Task 3), `374cdf2` (Task 5)

**2. [Rule 3 — Blocking Environment] Actual Maestro execution not runnable in this executor's shell**
- **Found during:** Task 5 completion (attempted `maestro test .maestro/flows/*.yaml`)
- **Issue:** Executor shell has no iOS simulator / Android emulator, no long-lived way to run Expo web dev server on :8081, and neither `SUPABASE_TEST_SERVICE_ROLE_KEY` nor the `truncate_phase1_test_tables` RPC is provisioned. Any real execution would immediately fail at `assertTestProject()` or at browser-driver setup.
- **Fix:** Applied the environment directive's guidance — landed the 5 `.yaml` files with real content per the plan's specs, verified via YAML parse + grep gate, and documented the deferral. Mirrors Plan 02's DB-push checkpoint handling.
- **Files modified:** none (documentation-only accommodation)
- **Verification:** all 5 files parse as valid two-document YAML with expected step counts (16/25/28/10/23); every per-task grep gate from the plan passes; `npm test` still exits 289/289.
- **Committed in:** (documented in this SUMMARY, no code impact)

**Total deviations:** 2 auto-fixed. Zero architectural changes. Zero app-source modifications.

## Threat Model Status

All 4 STRIDE threats assigned `mitigate` disposition in the plan's `<threat_model>` have their mitigation code shipped:

- **T-01-01 (Spoofing: sign-up endpoint)** — mitigated. `sign-up.yaml` ends with `assertSingleUserExists EMAIL: "alice@example.com"` — proves exactly one users row created per signup, catches ghost-row bugs from failed retries.
- **T-01-02 (Spoofing: session persistence storage)** — mitigated. `sign-in-persistence.yaml` Part B verifies unverified sessions do NOT persist across `clearState: false` reload (asserts `Welcome back` after second reload). If the D-05 conditional-storage adapter regresses to unconditionally-persistent, this fails loudly.
- **T-01-03 (Tampering: password reset token)** — mitigated. `password-reset.yaml` uses a REAL Supabase-generated recovery token via `admin.generateLink({ type: 'recovery' })` — a forged/tampered token would fail Part B's `Set a new password` assertion. Part C proves the new password actually authenticates (defense against silent-fail bugs).
- **T-01-04 (Elevation of Privilege: OAuth redirect handler)** — mitigated. `google-oauth.yaml` uses a real Supabase-generated magic-link session — regression to a broken redirect handler (RESEARCH.md Pitfall 6) fails `assertVisible: "Groups"`.

- **T-01-09 (Info Disclosure: password enumeration)** — accepted for this plan per the plan's own disposition. Anti-enumeration copy is unit-tested in 01-07's `forgot-password.test.tsx`; the "unknown-email also shows Check your email toast" flow variant is deferred to gap closure if contested.

## Known Stubs

**None.** All 5 flows contain real Maestro steps with concrete selectors, verbatim assertions, and seed-helper calls. No `# TODO` stubs, no placeholder assertions, no commented-out steps.

`.maestro/flows/.gitkeep` remains from 01-10 as a directory-tracking placeholder (not a stub — landed alongside the 5 real flow files).

## Threat Flags

**None.** This plan introduces no new production security surface — only test scripts that exercise existing flows against the test project. No new network endpoints, no new auth paths, no schema changes.

## Downstream Consumers

- **01-12 (group flows):** Same per-flow isolation contract (`resetDB` → `clearState: true` → assertions). Same testID-reconciliation discipline applies — grep 01-08/09 sources before writing selectors.
- **01-13 (final green-run + human-verify):** Runs the full 12-flow suite via `pnpm test:e2e:ci` once 01-12 lands its 7 group flows. Also owns the human-verify checkpoint that manually re-verifies the two boundary-mock rows (real Google consent + real password-reset email delivery) per 01-VALIDATION.md.

## Self-Check: PASSED

Verified after writing SUMMARY.md:

**Files exist (all FOUND):**
- `.maestro/flows/sign-up.yaml` — FOUND (`test -f` exit 0)
- `.maestro/flows/sign-in-persistence.yaml` — FOUND
- `.maestro/flows/password-reset.yaml` — FOUND
- `.maestro/flows/google-oauth.yaml` — FOUND
- `.maestro/flows/profile-edit.yaml` — FOUND

**Commits exist (all FOUND in `git log`):**
- `5d226a6` (Task 1) — FOUND
- `488815a` (Task 2) — FOUND
- `528e026` (Task 3) — FOUND
- `4637a65` (Task 4) — FOUND
- `374cdf2` (Task 5) — FOUND

**Per-task grep gates (all PASS):**
- Task 1: 8/8 required strings present in sign-up.yaml
- Task 2: 6/6 required strings present + 2× `clearState: false` in sign-in-persistence.yaml
- Task 3: 8/8 required strings present in password-reset.yaml (incl. MOCKED, VALIDATION, assertNotVisible, generateRecoveryToken)
- Task 4: 7/7 required strings present in google-oauth.yaml (incl. MOCKED, VALIDATION, generateOAuthSession, assertUserProfile)
- Task 5: 6/6 required strings present in profile-edit.yaml (Old Name, New Name, clearState: false, Profile)

**Overall project health:**
- `npm test` → 289/289 passing (no regressions)
- All 5 YAML files parse as valid two-document Maestro flows (10–28 steps each)
- No untracked files remaining outside planning artifacts about to be committed
- Zero source files under `app/`, `components/`, `lib/` modified — this plan is `.maestro/` only

---

*Phase: 01-foundation-auth-groups-onboarding*
*Completed: 2026-07-15*
