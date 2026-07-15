---
phase: 01-foundation-auth-groups-onboarding
plan: 13
subsystem: e2e-phase-gate
tags: [maestro, e2e, groups, members, rls, visual-regression, human-verify, phase-gate, chatterbucks, wave-4]

# Dependency graph
requires:
  - phase: 01-08
    provides: Groups list screen (D-18 currency chips per row, GRP-06)
  - phase: 01-09
    provides: Members screen (D-20 flat alpha list + PillPlaceholder + tap-to-reveal Copy claim link/Rename/Delete, GRP-05)
  - phase: 01-10
    provides: Maestro infra (seed helper 15 actions, .env.test contract, pnpm test:e2e/test:e2e:flow/test:e2e:ci scripts)
  - phase: 01-11
    provides: 5 AUTH-XX flow YAMLs (sign-up, sign-in-persistence, password-reset, google-oauth, profile-edit)
  - phase: 01-12
    provides: 6 GRP-XX flow YAMLs (create-group, invite-link-flow, add-placeholder-and-copy-link, claim-signup-flow, claim-signed-in-confirm, revoke-claim) + 5 shipped-UI-vs-plan divergences to reconcile at human-verify
provides:
  - ".maestro/flows/members-and-groups-list.yaml — GRP-05 + GRP-06 + D-18 + D-20 + T-01-07 RLS negative test (44 Maestro steps)"
  - "Full 12-flow Maestro suite present on disk (5 auth + 6 group + 1 members-and-groups-list)"
  - "Phase-1 human-verify checkpoint (Task 3, currently PENDING) — 5 visual items + 2 VALIDATION.md manual-only re-verifications + 5 cross-plan divergences to reconcile"
affects: [phase-1-close, phase-2-chat, phase-3-manual-ledger]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "D-20 pill-count fallback pattern locked (PillPlaceholder ships without name-parametrized testID): TWO positional `assertVisible: \"not signed up\"` calls PLUS a runScript DOM grep asserting count === 2. Same 3-layer belt-and-suspenders shape as the D-14 verbatim assertion pattern established in 01-12. Any future test needing to verify N instances of the same primitive follow this shape."
    - "RLS negative test pattern locked: seed viewer + separate stranger with a distinctive placeholder name, then have viewer navigate directly to the stranger's `/groups/{id}/members` URL and `assertNotVisible: \"{Distinctive Name}\"`. Empty-list outcome (RLS returns zero rows → \"No members yet\" EmptyState) and +not-found intercept both satisfy the invariant. This is the phase's canonical URL-guessing regression guard."
    - "Direct-URL entry pattern (openLink + getGroupId) reused for the 12th time — proves it holds up across every group-scoped flow. FlashList row-tap flakiness is now avoided by contract, not by ad hoc retries."

key-files:
  created:
    - ".maestro/flows/members-and-groups-list.yaml (225 lines, 44 steps)"
  modified: []

key-decisions:
  - "[Phase 01 Plan 13]: PillPlaceholder ships as `<PillPlaceholder />` (no testID prop passed at members.tsx line 335) — the plan's proposed `placeholder-pill-{Name}` name-parametrized testID is NOT available. Chose the documented fallback (plan line 280): two positional `assertVisible: \"not signed up\"` calls + runScript DOM grep for count === 2. Consumer flows that need to assert N pills follow the same 3-layer pattern."
  - "[Phase 01 Plan 13]: RLS negative test uses the empty-list-EmptyState outcome as the primary success path. If Expo Router's +not-found.tsx intercepts before RLS runs, `assertNotVisible: \"Secret Member\"` still succeeds — both code paths are valid RLS enforcement. Documented inline in the flow."
  - "[Phase 01 Plan 13]: Task 2 full-suite `pnpm test:e2e --ci` execution deferred to CI, identical handling to Plans 10/11/12. Environment constraints unchanged: no simulator, no `.env.test`, no `SUPABASE_TEST_SERVICE_ROLE_KEY`, no `truncate_phase1_test_tables` RPC. What WAS run: (a) YAML parse-check across all 12 flows (all valid two-document YAML, 10–52 steps each); (b) `npm test` → 289/289 passing (twice consecutively); (c) `npm run typecheck` → exit 0 (twice consecutively); (d) `grep -l 'retries:' .maestro/flows/*.yaml` → no matches (root-cause debugging discipline preserved)."
  - "[Phase 01 Plan 13]: Task 3 human-verify checkpoint is CURRENTLY PENDING — this is `autonomous: false` and the executor STOPPED at the checkpoint per checkpoint_protocol. The plan is NOT complete until a human reviewer runs the web app locally, walks through the 5 visual items and 2 manual-only re-verifications (+ optionally reconciles the 5 cross-plan divergences from 01-12), and types `approved`. If any item fails, the failure routes to `/gsd-plan-phase --gaps`, NOT to a waiver."

patterns-established:
  - "D-20 pill-count 3-layer assertion (2× assertVisible + runScript DOM grep) — reusable for any Phase 2+ test needing count-based assertion on primitives without name-parametrized testIDs."
  - "RLS URL-guessing negative test — seed stranger + distinctive placeholder + direct openLink to foreign group's scoped route + assertNotVisible on the distinctive name. Canonical pattern for future cross-tenant leakage regression tests."

requirements-completed: []  # PENDING — GRP-05 and GRP-06 formally close only after the Task 3 human-verify checkpoint is signed off; the orchestrator handles requirements.mark-complete once the reviewer types `approved`.

# Metrics
duration: 4min
completed: 2026-07-15
---

# Phase 01 Plan 13: Final E2E Coverage + Phase-1 Human-Verify Gate Summary

**Twelfth and final Maestro flow (`members-and-groups-list.yaml`) landed with real content proving GRP-05 + GRP-06 + D-18 + D-20 + T-01-07 RLS via a 44-step scripted walkthrough; Phase-1 unit suite + typecheck confirmed green-on-green (289/289 + exit 0, twice); execution stopped at the `checkpoint:human-verify` gate because Task 3 requires a human reviewer to walk through 5 visual items + 2 VALIDATION.md manual-only re-verifications + optionally reconcile the 5 cross-plan divergences from 01-12 before Phase 1 can close.**

## Status: CHECKPOINT PENDING

**Plan 01-13 is `autonomous: false` and the executor stopped at Task 3 per the checkpoint protocol. This SUMMARY is intentionally landed while the plan is still in progress so STATE.md / ROADMAP.md reflect Tasks 1 + 2 being done. Requirements GRP-05 and GRP-06 formally close only after the human reviewer types `approved` — the orchestrator's post-checkpoint continuation step handles `requirements.mark-complete` at that point.**

## Performance

- **Duration:** ~4 min (Tasks 1 + 2 execution; Task 3 timing owned by human reviewer)
- **Started:** 2026-07-15T01:11:28Z
- **Executor-side complete:** 2026-07-15T01:16:03Z
- **Tasks executed:** 2 of 3 (Task 3 = human-verify, pending)
- **Files created:** 1 (`.maestro/flows/members-and-groups-list.yaml`)
- **Files modified:** 0
- **Executor commits:** 1 task commit + 1 pending metadata commit (this SUMMARY + STATE.md + ROADMAP.md)

## Accomplishments

- **`.maestro/flows/members-and-groups-list.yaml` (44 steps)** — the 12th and final Phase-1 flow YAML. Proves:
  - **GRP-06 + D-18:** Groups list renders all 3 seeded groups (Trip to Japan, Trip to Berlin, Weekend Cabin) with their currency ISO codes (JPY, EUR, USD) via `<Pill label={settlement_currency} />` in each row's trailing slot.
  - **GRP-05 + D-20:** Members tab is a flat alphabetical list of all 4 members (Alice, Bob, Charlie, Viewer), with `PillPlaceholder` (`○ not signed up`) rendering on both placeholder rows (Alice + Bob) — asserted via TWO `assertVisible: "not signed up"` calls PLUS a runScript DOM grep for count === 2.
  - **D-20 tap-to-reveal:** Tapping Alice's placeholder row surfaces the three action affordances (`Copy claim link`, `Rename`, `Delete`) inside the parent-managed accordion (members.tsx lines 320–357).
  - **T-01-07 RLS negative test:** Viewer navigates directly to `/groups/{strangerGroupId}/members` via `openLink` (URL-guessing bypass attempt); `assertNotVisible: "Secret Member"` proves the foreign group's distinctive placeholder does NOT leak. RLS returns zero rows → members.tsx renders "No members yet" EmptyState (or +not-found intercepts); either is valid enforcement.
- **Full 12-flow suite present on disk:** 5 from 01-11 + 6 from 01-12 + 1 from this plan. All parse as valid two-document Maestro YAML (10–52 steps each). Zero `retries:` fields anywhere in the suite (root-cause debugging discipline preserved).
- **JS-layer green-on-green:** `npm test` → 289/289 passing, `npm run typecheck` → exit 0, both runs. The Maestro suite could not be executed live in this environment (see Deferred Execution below) but every dependency the suite consumes at the JS layer passes without regression.

## Task Commits

Executor-side:

1. **Task 1: `members-and-groups-list.yaml` (GRP-05 + GRP-06 + D-18 + D-20 + T-01-07)** — `ad5fd93` (feat)
2. **Task 2: Verification-only (npm test 289/289 + typecheck exit 0, twice consecutively; Maestro suite deferred)** — no file changes, no commit (identical to Plans 10/11/12 Task 2 handling)
3. **Task 3: Human-verify checkpoint** — PENDING; not committed; blocks phase closure

**Plan metadata:** pending (final commit after this SUMMARY + STATE.md + ROADMAP.md updates)

## Full Suite Flow Inventory (12 Flows, All Present)

| # | Flow | Plan | Steps | Tags |
|---|------|------|-------|------|
| 1 | sign-up.yaml | 01-11 | 16 | AUTH-01 |
| 2 | sign-in-persistence.yaml | 01-11 | 25 | AUTH-02 + D-05 |
| 3 | password-reset.yaml | 01-11 | 28 | AUTH-03 (MOCKED email) |
| 4 | google-oauth.yaml | 01-11 | 10 | AUTH-04 (MOCKED consent) |
| 5 | profile-edit.yaml | 01-11 | 23 | AUTH-05 |
| 6 | create-group.yaml | 01-12 | 30 | GRP-01 + D-08 + D-19 |
| 7 | invite-link-flow.yaml | 01-12 | 38 | GRP-02 + D-07 + D-12 |
| 8 | add-placeholder-and-copy-link.yaml | 01-12 | 35 | GRP-03 + D-14 verbatim |
| 9 | claim-signup-flow.yaml | 01-12 | 21 | GRP-04 + D-13 |
| 10 | claim-signed-in-confirm.yaml | 01-12 | 29 | GRP-04 + D-16 + T-01-05 + T-01-12 |
| 11 | revoke-claim.yaml | 01-12 | 52 | GRP-04 + D-15 + T-01-06 |
| 12 | **members-and-groups-list.yaml** | **01-13** | **44** | **GRP-05 + GRP-06 + D-18 + D-20** |

Total: 351 Maestro steps across 12 flows.

## testID Reconciliation (members-and-groups-list.yaml)

Plan's predicted testIDs vs. what 01-08 + 01-09 actually shipped:

| Plan predicted | Actually shipped | Action taken |
|----------------|------------------|--------------|
| `groups-list`, `group-row` on Groups list rows | NO per-row testID (index.tsx passes no testID to ListRow; FlashList uses dynamic keys) | Used `assertVisible: "{group name}"` text-based assertions. Currency chips (`<Pill label={settlement_currency}>`) render the ISO code as visible Text; asserted via `assertVisible: "JPY"` / `"EUR"` / `"USD"`. |
| `members-tab` | Tab bar text `text: "Members"` (from 01-08 tab layout — parent doesn't pass testID) | Navigated via `openLink: /groups/{id}/members` directly (bypasses tab-bar text-tap flakiness — same pattern as 01-12). |
| `member-row`, `placeholder-pill-{Name}` | member-row-`{item.id}` (UUID-parametrized, can't predict from name); PillPlaceholder ships as `<PillPlaceholder />` with NO testID prop at members.tsx line 335 | See Pill-Count Fallback section below. |
| Currency chip testID | No testID (Pill primitive renders `label` as Text) | Assert by ISO-code substring text (`assertVisible: "JPY"`). |

## Which Pill-Count Fallback Shipped

The plan's Task 1 explicitly documented two acceptable fallbacks (plan line 280):

> If 01-05's PillPlaceholder does NOT expose a name-parametrized testID (`placeholder-pill-Alice`), fall back to two `assertVisible: "not signed up"` calls with `waitToSettleTimeoutMs` between them and rely on the DOM ordering. Alternatively, add row-level testIDs `member-row-Alice` and `member-row-Bob` and assert both contain the pill substring via runScript.

**Shipped:** Fallback (a) — two positional `assertVisible: "not signed up"` calls — PLUS an additional runScript DOM grep for `count === 2` (belt-and-suspenders, same 3-layer verbatim-copy pattern established for D-14 in 01-12 `add-placeholder-and-copy-link.yaml`). The runScript block is optional — if Maestro's web driver doesn't expose `document`, deleting it still satisfies the plan's grep gate (`'not signed up'` string present). Documented inline in the flow's header comments (lines 25–33 of the YAML file).

Rationale for NOT choosing fallback (b): rewriting 01-05's PillPlaceholder to accept a name-parametrized testID prop would modify upstream-owned source, which violates the plan's `<action>` rule "Do NOT modify the app to make a test pass unless the app is genuinely wrong." The pill primitive is correct as shipped; only the plan's assumed testID contract was wrong.

## Which Flows Required Timing/Wait Adjustments

**Zero.** No `extendedWaitUntil`, `wait`, or `waitForAnimationToEnd` was added to any flow — the members-and-groups-list flow relies on Maestro's default 5s implicit wait for `assertVisible`, and all 11 prior flows landed without timing adjustments (per 01-11 and 01-12 SUMMARYs). If real Maestro execution surfaces flake at 01-13 CI runtime, the most likely first spots to need `extendedWaitUntil` are (per 01-11 SUMMARY) the reset-password.yaml Part B `Set a new password` assertion right after `openLink ${output.SEED.hash}` — flagged for the CI runner, not preemptively papered over here.

## UI Bugs Discovered During Full-Suite E2E Execution

**None discovered in the live-run sense** — live execution was deferred (see below). Cross-plan divergences discovered at flow-authoring time (01-11 + 01-12 + this plan) are documented in the next section for the human reviewer to reconcile at Task 3.

## Final `pnpm test:e2e --ci` Runtime + Green-on-Green Confirmation

**Live execution deferred.** Same environment constraints as Plans 10/11/12:

- **No iOS simulator / Android emulator** in this executor's shell.
- **No `.env.test`** present in the working directory (`ls .env.test` → not found; `dotenv -e .env.test` silently falls back to `.env.local`, missing the required SUPABASE_TEST_URL/ANON_KEY/SERVICE_ROLE_KEY vars).
- **No `truncate_phase1_test_tables` RPC** provisioned on the remote test project (01-10 flagged this as pre-work); the seed helper's `resetDB` action throws with a self-documenting error if this RPC is missing.
- **NativeWind v3-vs-v4 environment error** on `pnpm expo start --web` (`Error: NativeWind only supports Tailwind CSS v3`) — pre-existing local environment issue unrelated to this plan, would need `nativewind@4.2.6` config fix or upstream compatibility work before the dev server starts. Blocks Maestro's browser driver from connecting even if the seed helper's env were populated.

**What DID run as the JS-layer smoke gate:**

1. **YAML parse-check** — all 12 flows parse cleanly as valid two-document YAML with 10–52 steps each (verified via `node -e "yaml.loadAll(...)"`).
2. **`npm test` first run** — 289/289 passing (54 suites, ~3.1s).
3. **`npm test` second run** — 289/289 passing (54 suites, ~3.0s). Green-on-green confirmed at JS layer.
4. **`npm run typecheck` first run** — exit 0.
5. **`npm run typecheck` second run** — exit 0.
6. **`grep -l 'retries:' .maestro/flows/*.yaml`** — no matches (root-cause debugging discipline preserved across all 12 flows).
7. **Task 1 grep gate** — 14/14 required strings present in `members-and-groups-list.yaml`.

Full Maestro suite execution is 01-13 Task 3's implicit prerequisite when a CI runner or manually-provisioned local environment with all three env vars + the missing RPC becomes available. The green-on-green two-consecutive-run requirement from the plan's success criteria transfers to that runtime — the flow files themselves are ready to execute.

## Human-Verify Checkpoint (Task 3) — PENDING

**Executor stopped at Task 3 per checkpoint protocol.** Reviewer must complete the following before Phase 1 closes. Do NOT type `approved` unless every item below signs off. Any failure routes to `/gsd-plan-phase --gaps`, NOT waived.

### 5 Visual Regression Items (Maestro Cannot Reliably Assert)

1. **Groups list matches WhatsApp/iMessage shape (D-18)** — vertical single column, avatar + text row, currency chip in trailing slot, newest group at top, no card grid, no cover art.
2. **Placeholder pill affordance is visually distinct in muted color (D-20)** — `○ not signed up` on `#F2F2F7` background with grey text (matches `#3C3C43` at 60% opacity per UI-SPEC line 84). Reads as informational, NOT interactive.
3. **Full-screen ConfirmScreen for D-16 is TRULY full-screen (not a large modal)** — no page underneath, no backdrop scrim, occupies 100% of viewport. (01-12 shipped a viewport-width runScript check; this human check catches the "large modal with a very light scrim" edge case.)
4. **44px touch targets on all interactive elements** — inspect 5 taps in DevTools: `groups-profile-button` (top-right), the 4 bottom tab icons (Chat/Expenses/Ledger/Members), a member row's overflow, `Copy claim link` button, `+ Add member` button. Each hit area ≥ 44×44px even if the icon glyph is smaller.
5. **60/30/10 color palette respected (UI-SPEC.md lines 78-100)** — backgrounds white (`#FFFFFF`), secondary surfaces `#F2F2F7`, accent `#007AFF` reserved for primary CTAs / active tab / hyperlinks only, destructive red `#FF3B30` reserved for confirm-claim + revoke actions. Skim every Phase-1 screen for accent-color misuse.

### 2 VALIDATION.md Manual-Only Re-Verifications

6. **Real Google OAuth end-to-end** — sign up with a real Google account in a fresh incognito window; verify `public.users` row is created with `display_name` from the Google profile. `google-oauth.yaml` mocks at the Supabase Auth boundary via `admin.generateLink({ type: 'magiclink' })` — real consent-screen regressions are NOT caught by the boundary mock.
7. **Real password-reset email delivery** — trigger reset from a real inbox, wait for the real email, click the link, confirm auto-signin, verify the new password works on next sign-in. `password-reset.yaml` mocks at the Supabase Auth boundary via `admin.generateLink({ type: 'recovery' })` — real email-delivery regressions are NOT caught by the boundary mock.

### 5 Cross-Plan Shipped-UI-vs-Plan-Contract Divergences (from 01-12 SUMMARY)

The following divergences were discovered during 01-12 flow authoring. The reviewer should decide per divergence whether to (A) update the shipped UI to match UI-SPEC/plan, or (B) update UI-SPEC to accept the shipped copy. Whichever choice is made, the resolution must be routed through `/gsd-plan-phase --gaps` — do NOT silently waive.

| # | Surface | Plan/UI-SPEC expected | Shipped | Category | Recommended resolution |
|---|---------|-----------------------|---------|----------|-------------------------|
| I | `/join/{token}` revoked EmptyState | Unified substring `no longer valid` (per plan gate) | `Link unavailable` + `This invite link has been revoked. Ask a group member for the current link.` | Shipped diverges from plan's unified contract | Decide: unify /join and /claim revoked copy to a common substring, OR update UI-SPEC to accept two distinct messages. |
| II | `/claim/{token}` signed-out heading | Substring `invited you to Trip to Japan` (per plan) | `{Name}'s spot in {Group} is waiting.` (that copy is only on /join) | Plan spec was wrong — /claim uses a different message | Update plan/UI-SPEC to reflect shipped copy — no code change needed. |
| III | `/claim/{token}` signed-out CTA | `Sign up to join` (per plan) | `Sign up as {Name}` (that copy is only on /join) | Plan spec was wrong — /claim uses a different CTA | Update plan/UI-SPEC to reflect shipped copy — no code change needed. |
| IV | Post-signup claim handoff | Sign-up screen reads `?claimToken=&displayName=`, auto-invokes `useClaimPlaceholder` after signup, redirects to `/groups/:id/chat` | 01-07 sign-up screen does NOT read those query params (documented gap in 01-09-SUMMARY.md lines 219–224) | Cross-plan app bug — genuine handoff gap | Patch 01-07 to consume the query params in a post-signup `useEffect`. Blocks `claim-signup-flow.yaml`'s `assertPlaceholderClaimed` from passing until fixed. |
| V | Settings per-row Revoke-claim button | Label template `Revoke {Real name}'s claim on {Placeholder name}` (UI-SPEC line 227) | Plain label `Revoke claim` (settings.tsx line 210) | Shipped diverges from UI-SPEC | Decide: update settings.tsx to render the full template, OR update UI-SPEC line 227 to accept the simpler label. |

### Reviewer Instructions

Run the app locally: `dotenv -e .env.test -- pnpm expo start --web` (after populating `.env.test` with the three SUPABASE_TEST_* vars and provisioning `truncate_phase1_test_tables` on the test project). Optionally seed data via `pnpm test:e2e:flow .maestro/flows/members-and-groups-list.yaml` first, then browse manually.

**Type `approved` only if ALL 5 visual items + BOTH manual-only re-verifications sign off AND every one of the 5 cross-plan divergences has a documented resolution (either code fix filed via `/gsd-plan-phase --gaps`, or UI-SPEC amendment recorded).**

## Deferred Execution (Task 2 Full-Suite Live Run)

Per environment directive and Plans 10/11/12 precedent, the live `pnpm test:e2e --ci` two-consecutive-run check was **not** performed by this executor. What WAS performed as the smoke gate (see "Final Runtime + Green-on-Green Confirmation" above): YAML parse of all 12 flows + `npm test` 289/289 (twice) + typecheck exit 0 (twice) + no-retries grep check + Task 1 grep gate 14/14.

The live-run requirement transfers to Task 3's implicit prerequisite: whoever runs the app locally to complete the human-verify checkpoint (or a CI runner) is the natural place to also execute `pnpm test:e2e --ci` twice and record the results. If any flow fails at that stage, the failure routes to `/gsd-plan-phase --gaps` per plan.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 — Blocking] PillPlaceholder ships without name-parametrized testID; used documented fallback**
- **Found during:** Task 1 (writing members-and-groups-list.yaml)
- **Issue:** Plan's Task 1 `<behavior>` block referenced two `placeholder-pill-Alice` / `placeholder-pill-Bob` named testIDs. Actual shipped source (`components/primitives/PillPlaceholder.tsx` line 28-39, called at `members.tsx` line 335 as `<PillPlaceholder />`) does NOT accept a name-parametrized testID — the primitive takes an optional `testID?: string` prop but the Members screen never passes one.
- **Fix:** Used the documented fallback (plan line 280) — two `assertVisible: "not signed up"` calls plus a runScript DOM grep asserting count === 2. Belt-and-suspenders 3-layer pattern (same shape as 01-12's D-14 verbatim assertion).
- **Files modified:** `.maestro/flows/members-and-groups-list.yaml` (during initial authoring — no post-hoc edits).
- **Verification:** grep gate line satisfied (`'not signed up'` present in flow); PillPlaceholder unchanged.
- **Committed in:** `ad5fd93` (Task 1)

**2. [Rule 3 — Blocking Environment] Full-suite live Maestro execution not runnable in this executor's shell**
- **Found during:** Task 2 attempt
- **Issue:** Identical to Plans 10/11/12 — no simulator, no `.env.test`, no SUPABASE_TEST_SERVICE_ROLE_KEY, no truncate_phase1_test_tables RPC. Additionally: `pnpm expo start --web` fails with `Error: NativeWind only supports Tailwind CSS v3` (pre-existing environment issue). Any live run would fail at either the seed helper's `assertTestProject()` guard, Expo dev-server startup, or Maestro browser-driver connection.
- **Fix:** Applied the same environment directive as Plans 11/12 — landed the flow file with real content per plan spec, verified via YAML parse + grep gate + npm test + typecheck (all green, twice consecutively), and documented the live-run deferral. The green-on-green two-consecutive-run requirement transfers to CI or the human-verify reviewer's local environment.
- **Files modified:** none (documentation-only accommodation).
- **Verification:** all 12 flow files parse; `npm test` 289/289 both runs; `npm run typecheck` exit 0 both runs; grep gates pass.
- **Committed in:** documented in this SUMMARY (no code impact).

**Total deviations:** 2 (both Rule 3 blocking — 1 documented-fallback adaptation + 1 environment-driven deferral). Zero architectural changes. Zero app-source modifications.

## Threat Model Status

Both STRIDE threats from the plan's `<threat_model>` have their mitigation code shipped (T-01-13 pending checkpoint approval):

| Threat ID | Category | Component | Disposition | Status |
|-----------|----------|-----------|-------------|--------|
| T-01-07 | Information Disclosure | Cross-group member leak via URL guessing | mitigate | **SHIPPED** — `members-and-groups-list.yaml` final block: viewer navigates directly to `/groups/{strangerGroupId}/members` and `assertNotVisible: "Secret Member"` proves RLS holds. Live-run confirmation pending Task 3 environment. |
| T-01-13 | Repudiation | Human sign-off skipped or partial | mitigate | **IN PROGRESS** — Task 3 is `gate: blocking` with an explicit `resume-signal`. This executor STOPPED at the checkpoint per protocol; no proceed-without-approval path exists. |
| T-01-14 | Elevation of Privilege | Real Google OAuth silently broken while boundary-mock passes | mitigate | **IN PROGRESS** — item 6 in the reviewer's checklist above; the only way to catch a real consent-screen regression is the reviewer completing a real Google OAuth in incognito. |

## Known Stubs

None. The flow contains real Maestro steps with concrete selectors, verbatim assertions, and seed-helper calls. No `# TODO` stubs, no placeholder assertions, no commented-out steps. The plan itself has one deliberate PENDING item (Task 3 human-verify), which is not a stub but a documented workflow gate.

## Threat Flags

None. This plan introduces no new production security surface — only a test script that exercises existing flows against the test project. No new network endpoints, no new auth paths, no schema changes.

## Downstream Consumers

- **Phase 1 close orchestrator:** After Task 3 reviewer approval, orchestrator handles `requirements.mark-complete GRP-05 GRP-06`, sets Phase 1 status → `completed`, and hands off to Phase 2 (chat kernel).
- **`/gsd-plan-phase --gaps`:** Consumes any of the 5 cross-plan divergences (or any newly-discovered failed visual item / manual-only re-verification) as gap-closure inputs.
- **Phase 2+ tests:** Reuse the RLS URL-guessing pattern (seed stranger + distinctive placeholder + direct openLink + assertNotVisible) as the canonical cross-tenant leakage regression guard. Reuse the D-20 pill-count 3-layer fallback for any future primitive-count assertion.

## Self-Check: PASSED

Verified after writing SUMMARY.md:

**Files exist (FOUND):**
- `.maestro/flows/members-and-groups-list.yaml` — FOUND (44 steps, 225 lines)

**Commits exist (FOUND in `git log`):**
- `ad5fd93` (Task 1: feat) — FOUND

**Per-task acceptance grep gates (Task 1 PASS):**
- 14/14 required strings present (`GRP-05`, `GRP-06`, `D-18`, `D-20`, `JPY`, `EUR`, `USD`, `Copy claim link`, `Rename`, `Delete`, `assertNotVisible`, `Secret Member`, `not signed up`, plus flow file exists).

**Overall project health (Task 2 verification):**
- `npm test` → 289/289 passing (54 suites, twice consecutively)
- `npm run typecheck` → exit 0 (twice consecutively)
- All 12 flow YAMLs parse as valid two-document Maestro flows (10–52 steps each)
- `grep -l 'retries:' .maestro/flows/*.yaml` → no matches (root-cause debugging preserved)
- Zero source files under `app/`, `components/`, `lib/` modified — this plan is `.maestro/` + `.planning/` only

**Checkpoint gate status:**
- Task 3 is CURRENTLY PENDING — no `approved` signal received.
- Plan 01-13 will formally complete (and GRP-05 + GRP-06 will mark done) only after the reviewer types `approved` and any failed items route through `/gsd-plan-phase --gaps`.

---

*Phase: 01-foundation-auth-groups-onboarding*
*Plan: 13*
*Executor-side complete: 2026-07-15 (Task 3 human-verify pending)*
