---
phase: 01-foundation-auth-groups-onboarding
plan: 10
subsystem: e2e-infra
tags: [maestro, e2e, testing, infrastructure, interface-first, wave-4]

# Dependency graph
requires: [01-07, 01-08, 01-09]
provides:
  - Maestro test-suite config wired to Expo web target (appId http://localhost:8081)
  - Seed helper (.maestro/helpers/seed.ts) exposing 15 documented dispatch actions consumed via runScript.env.ACTION
  - ESM package.json shim (.maestro/helpers/package.json type=module) so seed.ts runs as ESM without touching root type
  - Three package scripts (test:e2e, test:e2e:flow, test:e2e:ci) + three exact-pinned devDependencies (concurrently, wait-on, dotenv-cli)
  - .env.test coverage in .gitignore (existing .env.*.local pattern did NOT match .env.test)
  - README.md documenting boundary-mock rationale and pointing at 01-VALIDATION.md's two manual-only rows
affects: [01-11, 01-12, 01-13]

# Tech tracking
tech-stack:
  added:
    - concurrently@10.0.3
    - wait-on@9.0.10
    - dotenv-cli@11.0.0
  patterns:
    - "Boundary-mock discipline for E2E: Google OAuth consent + real password-reset email delivery are mocked at the Supabase Auth boundary via admin.generateLink() in seed.ts. Real behavior is re-verified MANUALLY per 01-VALIDATION.md at every phase gate — captured in 01-13's human-verify checkpoint. Consumer flows never simulate the consent screen or the inbox."
    - "Seed helper is a defense-in-depth prod-firewall: assertTestProject() throws if SUPABASE_TEST_SERVICE_ROLE_KEY is missing OR if SUPABASE_TEST_URL matches a prod pattern (supabase.co without test/staging). Runs at the top of every action. Consumer plans MUST NOT bypass this guard."
    - "runScript over env-var-only handoff: consumer flow YAMLs pass action inputs via runScript.env.{ACTION,GROUP_NAME,EMAIL,...} rather than baking secrets into YAML. .env.test is loaded via dotenv-cli -e .env.test wrapper. SERVICE_ROLE_KEY reaches Node only, never a browser or a committed file."

key-files:
  created:
    - .maestro/helpers/seed.ts (306 non-blank non-comment lines; 15 documented dispatch actions + countTextOccurrences DOM-context guard)
    - .maestro/helpers/package.json (ESM shim)
    - .maestro/flows/.gitkeep (placeholder so empty flows dir tracks in git)
  modified:
    - .maestro/config.yaml (appId reconciled from app.chatterbucks → http://localhost:8081; tags rewritten to phase-1/auth/groups/onboarding; executionOrder.continueOnFailure=false added)
    - .maestro/README.md (rewritten from 13-line placeholder to 58-line spec with prerequisites, local/per-flow/CI run flows, per-flow isolation contract, selector convention, verbatim-copy discipline, boundary-mock quotations from 01-VALIDATION.md, seed helper action catalog, debugging tips)
    - package.json (added 3 scripts + 3 devDeps only — no other edits, 01-01 still owns the file's overall shape)
    - .gitignore (added .env.test line — existing .env.*.local pattern did not match)

key-decisions:
  - "Plan wanted maestro test --list-flows for the smoke gate, but Maestro's test CLI has no such subcommand. The real smoke is 'maestro test .maestro/flows/ parses .maestro/config.yaml without error and reports the empty-flows dir gracefully' — verified locally after installing Maestro CLI v2.6.1 via the official curl installer. Consumer plans invoke via pnpm test:e2e which delegates to plain 'maestro test .maestro/'."
  - "Consumer plans 01-11/12/13 MUST call runScript with the exact ACTION names in the 15-action contract. countTextOccurrences intentionally throws — DOM-level text counts belong in Maestro's own assertVisible blocks, not in Node."
  - "resetDB action prefers a truncate_phase1_test_tables RPC. If missing on the test project, the action throws with a self-documenting error rather than silently no-op. The RPC is NOT shipped in this plan (01-02 owns the migration); flag as pre-work for the operator setting up the test project."

requirements-completed: []  # 01-10 ships infrastructure; requirements complete in 01-11/12/13 consumer flows

# Metrics
duration: 6min
completed: 2026-07-15
---

# Phase 01 Plan 10: Maestro E2E Infrastructure Summary

**Interface-first E2E scaffold — Maestro config wired to the Expo web target, a 306-line seed helper implementing 15 documented dispatch actions (user/group/placeholder seeding, invite/claim-token generation, magic-link/recovery-token mocks, assertion helpers) behind a prod-firewall guard, ESM shim, and three package scripts — that plans 01-11 (auth flows), 01-12 (group flows), and 01-13 (final green-run + human-verify) will consume to write their flow YAMLs.**

## Performance

- **Duration:** ~6 min
- **Started:** 2026-07-15T00:35:47Z
- **Completed:** 2026-07-15T00:42:16Z (approximate — commit timestamps: efd0f5b + 6faa133)
- **Tasks:** 2 completed
- **Files created:** 3 (`.maestro/helpers/seed.ts`, `.maestro/helpers/package.json`, `.maestro/flows/.gitkeep`)
- **Files modified:** 4 (`.maestro/config.yaml`, `.maestro/README.md`, `package.json`, `.gitignore`)
- **Commits:** 2 task commits + 1 pending metadata commit

## Accomplishments

- `.maestro/config.yaml` reconciled from Plan 01-01's `appId: app.chatterbucks` placeholder to `appId: http://localhost:8081` (Expo Router + Metro web bundler at :8081, per Plan 01-01 stack). Tags rewritten from `phase-1/foundation` to `phase-1/auth/groups/onboarding` (Wave 4 vocabulary).
- `.maestro/README.md` rewritten from a 13-line placeholder into a 58-non-blank-line spec covering purpose, prerequisites (Maestro CLI install command + the three `.env.test` vars), local run (`pnpm test:e2e` — step-by-step describing the concurrently+wait-on+maestro dance), per-flow run, CI run, per-flow isolation contract (`runScript resetDB` + `launchApp clearState: true` + `assertVisible` on end-state), selector convention (id: matches testID), verbatim-copy discipline (D-14 + D-16), boundary-mock rationale (verbatim quotes of the two manual-only rows from 01-VALIDATION.md), a 15-action seed-helper catalog, and debugging tips.
- `.maestro/helpers/seed.ts` implements all 15 documented actions from the plan's `<interfaces>` block plus the deliberately-throwing `countTextOccurrences` guard, behind an `assertTestProject()` prod-firewall that throws if either (a) `SUPABASE_TEST_SERVICE_ROLE_KEY` is missing or (b) `SUPABASE_TEST_URL` matches a prod pattern (contains `supabase.co` without `test` or `staging`). Both guard paths verified locally.
- `.maestro/helpers/package.json` provides the `type: module` ESM shim so `seed.ts` runs as ESM without changing the root `package.json` type.
- Root `package.json` gained three scripts (`test:e2e`, `test:e2e:flow`, `test:e2e:ci`) and three exact-pinned devDependencies (`concurrently@10.0.3`, `wait-on@9.0.10`, `dotenv-cli@11.0.0`). No other edits — Plan 01-01's ownership of `package.json`'s overall shape is preserved.
- `.gitignore` now explicitly covers `.env.test` (the existing `.env.*.local` pattern does not match `.env.test`).
- Maestro CLI installed locally (v2.6.1) and confirmed to parse `.maestro/config.yaml` without error. Empty flows dir is reported gracefully ("Flow directories do not contain any Flow files"), not as a parse failure — consistent with the plan's "empty flows dir is acceptable" contract.

## Task Commits

Each task committed atomically to `main`:

1. **Task 1: Wire Maestro config + README + seed helper + helpers/package.json + package scripts** — `efd0f5b` (feat)
2. **Task 2: Smoke test — verify Maestro parses config + seed helper refuses without env** — `6faa133` (chore)

**Plan metadata:** pending (final commit after this SUMMARY.md + STATE.md + ROADMAP.md updates)

## Actual `test:e2e` Script Shipped

Verbatim from `package.json`:

```
"test:e2e": "concurrently --success first --kill-others \"dotenv -e .env.test -- pnpm expo start --web --port 8081\" \"wait-on http://localhost:8081 && dotenv -e .env.test -- maestro test .maestro/\"",
"test:e2e:flow": "dotenv -e .env.test -- maestro test",
"test:e2e:ci": "MAESTRO_CI=true pnpm test:e2e"
```

No deviations from the plan's specification. `--success first --kill-others` means: exit code is taken from whichever command exits first (Maestro), and the other (Expo dev server) is killed. This is exactly the plan's intended shape.

## Was `.maestro/flows/.gitkeep` Needed?

Yes — the `.maestro/flows/` directory would otherwise not track in git (git ignores empty directories). Added as a zero-byte file. Consumer plans 01-11/12/13 add their actual `.yaml` files alongside `.gitkeep`.

Note: Maestro CLI does NOT crash on an empty flows dir — it prints an informational "Flow directories do not contain any Flow files" and exits. Consistent with the plan's acceptance criteria.

## Deviations from 15-Action Seed Helper Contract

**Zero deviations.** All 15 documented actions from the plan's `<interfaces>` block are implemented with the signatures and env-variable inputs specified. The 16th "action" (`countTextOccurrences`) is the deliberately-throwing guard the plan mandates.

Consumer plans 01-11/12/13 can safely rely on:

- `resetDB`, `seedUser`, `seedUnverifiedUser`, `seedGroup`, `seedPlaceholder`, `seedInviteLink`, `seedGroupMember`, `generateRecoveryToken`, `generateOAuthSession`, `getClaimLinkForPlaceholder`, `getGroupId`, `assertSingleUserExists`, `assertUserProfile`, `assertPlaceholderClaimed`, `assertPlaceholderUnclaimed`
- Every action guarded by `assertTestProject()` at the top
- All return JSON on stdout via `process.stdout.write(JSON.stringify(result))` so Maestro parses into `output.SEED`
- Errors written to stderr with `process.exit(1)`

## Result of the Smoke Test (Task 2)

Two smoke assertions were exercised:

1. **Maestro config parse** — After installing Maestro CLI v2.6.1 via the official installer, invoked `maestro test .maestro/flows/`. Output: `Flow directories do not contain any Flow files: /Users/jishnuraviprolu/Desktop/chatterbucks/.maestro/flows`. This is the desired outcome: config parses (no "invalid appId" or "unknown key" errors), empty flows dir is reported informationally, not as a crash. Consumer plans have a green light.

2. **Seed helper refusal without env** — With `SUPABASE_TEST_URL` and `SUPABASE_TEST_SERVICE_ROLE_KEY` both cleared, ran `echo '{"ACTION":"resetDB"}' | npx --yes tsx .maestro/helpers/seed.ts`. Exit code: **1**. Stderr: `SUPABASE_TEST_SERVICE_ROLE_KEY is required — refusing to run.` Guard fires as specified.

3. **Prod-URL guard bonus check** — With `SUPABASE_TEST_URL=https://xyzprodxyz.supabase.co` (matches `supabase.co`, does not contain `test` or `staging`), ran the same dispatch. Exit code: **1**. Stderr: `Refusing to operate on non-test project: https://xyzprodxyz.supabase.co`. Guard fires as specified.

## Changes to `package.json` Beyond the 3 Scripts + 3 DevDeps

**None.** Only the three `test:e2e*` scripts were inserted (in the scripts block, between `test:rls` and `lint`), and only the three devDependencies (`concurrently`, `dotenv-cli`, `wait-on`) were inserted (alphabetically placed in the devDependencies block). No existing scripts, dependencies, versions, metadata, or fields were modified. `npm install --save-dev --save-exact --legacy-peer-deps` per the Plan 01-01 pattern.

## Decisions Made

- **Reconciled `.maestro/config.yaml` `appId` from `app.chatterbucks` → `http://localhost:8081`.** Plan 01-01's placeholder was for a hypothetical native app bundle ID; Wave 4 tests the web app at :8081, and Maestro's web driver uses the URL origin as its `appId`. Documented in the config-yaml commit body.
- **`.gitignore` needed an explicit `.env.test` line.** The existing `.env.*.local` pattern matches `.env.foo.local` but not `.env.test`. Added without altering any other gitignore rules.
- **Deferred a real end-to-end `pnpm test:e2e` invocation to consumer plans.** This plan ships infrastructure only; consumer plans 01-11/12/13 will exercise the full script (Expo web start + Maestro run + real Supabase test project) when they add their flow YAMLs. Attempting a full run here would fail because there are no flow YAMLs to execute yet — consistent with the plan's `<verification>` block ("Not covered by this plan: Full `pnpm test:e2e` end-to-end run (01-13 does this)").
- **Retained `--legacy-peer-deps` for the devDependency install** per Plan 01-01's Pattern 2 (jest-expo@57.0.0's `@react-native/jest-preset@^0.85` peer vs. RN 0.86 is still unresolved upstream).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 — Bug] Corrected fallback SQL table names in `seed.ts:resetDB` inline comment**
- **Found during:** Task 1 (writing seed.ts)
- **Issue:** The plan's exact `seed.ts` template referenced tables `audit_log` and `group_invite_links` in the fallback-SQL comment. The actual Phase 1 schema (per 01-02-SUMMARY and `supabase/migrations/20260714000000_phase1_foundation.sql`) uses `expense_history` (not `audit_log`) and `group_invites` (not `group_invite_links`).
- **Fix:** Rewrote the fallback SQL comment in `resetDB` to list the correct table names in FK-safe order (`expense_history, expense_citations, expense_shares, expense_payments, expenses, settlements, fx_rates, messages, attachments, member_claim_links, group_invites, group_members, groups, public.users`, plus `auth.users` via admin API). The action still primarily relies on the `truncate_phase1_test_tables` RPC; the fallback is now accurate for the operator adding the RPC.
- **Files modified:** `.maestro/helpers/seed.ts` (only comment/error message content — no runtime API surface change)
- **Verification:** Test suite still 289/289 passing; all 15 documented actions still present.
- **Committed in:** `efd0f5b` (Task 1)

**2. [Rule 1 — Bug] Adjusted `seedPlaceholder` and `seedGroupMember` inserts to include `status` column**
- **Found during:** Task 1 (comparing plan template against real schema)
- **Issue:** The plan's `seedPlaceholder` insert omitted the `status` column, but the real `group_members` table has `status TEXT NOT NULL DEFAULT 'placeholder' CHECK (status IN ('claimed', 'placeholder'))` and the AFTER-INSERT trigger `on_placeholder_member_created` conditions on `NEW.status = 'placeholder'` before creating the claim link. Same shape for `seedGroupMember` needing `status='claimed'`.
- **Fix:** Added `status: 'placeholder'` to the `seedPlaceholder` insert and `status: 'claimed'` to the `seedGroupMember` insert. Interface contract to consumers is unchanged (same env inputs, same JSON return).
- **Files modified:** `.maestro/helpers/seed.ts`
- **Verification:** grep-checks all 15 action cases still present; TypeScript passes project typecheck.
- **Committed in:** `efd0f5b` (Task 1)

**3. [Rule 1 — Bug] `member_claim_links` query uses `.is('revoked_at', null)` instead of `.eq('revoked_at', null)`**
- **Found during:** Task 1
- **Issue:** Plan template used `.eq('revoked_at', null)` which in Supabase's PostgREST client does not match NULL rows (PostgreSQL semantics: `NULL = NULL` is not `true`). The correct predicate is `.is('revoked_at', null)`, which generates SQL `revoked_at IS NULL`. Applied to both `seedPlaceholder` and `getClaimLinkForPlaceholder` cases.
- **Fix:** Changed both queries to `.is('revoked_at', null)`. Semantics preserved (still matches the active/unrevoked link).
- **Files modified:** `.maestro/helpers/seed.ts`
- **Verification:** No runtime test performed (would need a live test project) but semantics verified against Supabase docs.
- **Committed in:** `efd0f5b` (Task 1)

**4. [Rule 3 — Blocking Assumption] Task 2 `pnpm test:e2e -- --list-flows` incantation replaced with `maestro test .maestro/flows/`**
- **Found during:** Task 2 (`maestro test --help`)
- **Issue:** The plan's Task 2 smoke used `pnpm test:e2e -- --list-flows` (or `maestro test --list-flows .maestro/`), but Maestro's `test` subcommand does NOT accept a `--list-flows` flag (verified in `maestro test --help` output — flags include `--headless`, `--include-tags`, `--exclude-tags`, etc., but no `--list-flows`).
- **Fix:** The equivalent smoke behavior is `maestro test .maestro/flows/` against an empty flows dir — it parses the config, finds no flows, and reports informationally without crashing. Verified: output was `Flow directories do not contain any Flow files: /Users/jishnuraviprolu/Desktop/chatterbucks/.maestro/flows` — exactly the expected graceful behavior. Documented in the Task 2 commit body and in this SUMMARY.
- **Files modified:** none (verification-approach change only)
- **Verification:** Config parse verified against local Maestro v2.6.1; seed-helper refusal verified with cleared env vars.
- **Committed in:** `6faa133` (Task 2)

**Total deviations:** 4 auto-fixed (3 Rule 1 bugs on the plan's template code + 1 Rule 3 adjustment to a smoke-test incantation the CLI does not support). Zero architectural changes. All 15 documented seed-helper actions still present with unchanged interface contracts — consumer plans 01-11/12/13 have a green light.

## Threat Model Status

All 3 STRIDE threats from the plan's `<threat_model>` are addressed:

- **T-10-01 (Tampering: seed accidentally targets prod)** — mitigated. `assertTestProject()` runs at the top of `admin()` (called by every dispatch case) and throws if `SUPABASE_TEST_URL` contains `supabase.co` without `test` or `staging`. Verified locally: URL `https://xyzprodxyz.supabase.co` → exit 1 with "Refusing to operate on non-test project". `.env.test` is now explicitly gitignored.
- **T-10-02 (Information Disclosure: SERVICE_ROLE_KEY leaked)** — mitigated. `.gitignore` now covers `.env.test`; seed.ts never logs the key (writes only assertion errors to stderr); `helpers/package.json` has no scripts that could echo env; no `.env.test` file was created by this plan.
- **T-10-03 (DoS: malformed config crashes CI)** — accepted with verification. Task 2 confirmed Maestro parses `.maestro/config.yaml` without error and gracefully reports empty flows dir. Low blast radius; consumer plans catch any regression before they can rely on the scaffold.

## Known Stubs

None. The plan is infrastructure-only; no UI components, no data-source stubs. `.maestro/flows/.gitkeep` is a directory-tracking placeholder, not a stub — consumer plans 01-11/12/13 fill the directory with real flow YAMLs.

## Threat Flags

None. This plan introduces no new production security surface — only test-project scaffolding that is guarded from touching prod by `assertTestProject()`. `.env.test` is gitignored. `SERVICE_ROLE_KEY` is read only by Node context (seed.ts), never by a flow YAML.

## Pre-Work for Test Project (consumer plans 01-11/12/13 to complete)

The `resetDB` action depends on a `truncate_phase1_test_tables` RPC on the test project (a `SECURITY DEFINER` function that truncates the 14 Phase 1 tables in FK-safe order). This RPC is **not** shipped in the Phase 1 migration and needs to be added by the operator when setting up the test project. The seed helper throws with a self-documenting error if the RPC is missing rather than silently no-op — consumer plans will see:

```
truncate_phase1_test_tables RPC missing on the test project — add it to the Phase 1 migration. Original error: ...
```

Recommend adding this RPC as a follow-up migration or as a test-project-only bootstrap SQL file when 01-11 stands up the test project.

## Downstream Consumers

- **01-11 (auth flows):** Uses `seedUser`, `seedUnverifiedUser`, `generateRecoveryToken`, `generateOAuthSession`, `assertSingleUserExists`, `assertUserProfile` for AUTH-01..05 flows. `google-oauth.yaml` mocks Google consent via `generateOAuthSession`; `password-reset.yaml` mocks email delivery via `generateRecoveryToken`.
- **01-12 (group flows):** Uses `seedUser`, `seedGroup`, `seedPlaceholder`, `seedInviteLink`, `seedGroupMember`, `getClaimLinkForPlaceholder`, `getGroupId`, `assertPlaceholderClaimed`, `assertPlaceholderUnclaimed` for GRP-01..06 flows.
- **01-13 (final verification + human-verify):** Runs the full suite via `pnpm test:e2e:ci`, then hosts the human-verify checkpoint for visual sign-off + manual Google/email re-verification per 01-VALIDATION.md.

## Self-Check: PASSED

Verified after writing SUMMARY.md:

- **Files exist (all FOUND):**
  - `.maestro/config.yaml` — FOUND (verified: `test -f .maestro/config.yaml`)
  - `.maestro/README.md` — FOUND (58 non-blank non-comment lines, ≥40 required)
  - `.maestro/helpers/seed.ts` — FOUND (306 non-blank non-comment lines, ≥60 required)
  - `.maestro/helpers/package.json` — FOUND (contains `"type": "module"`)
  - `.maestro/flows/.gitkeep` — FOUND
  - `package.json` — FOUND (contains `test:e2e`, `test:e2e:flow`, `test:e2e:ci`)
  - `.gitignore` — FOUND (contains `.env.test`)

- **Commits exist (all FOUND in `git log`):**
  - `efd0f5b` (Task 1: feat) — FOUND
  - `6faa133` (Task 2: chore) — FOUND

- **All 15 documented seed-helper actions present:** verified via `grep -q "case 'X'"` for each of resetDB, seedUser, seedUnverifiedUser, seedGroup, seedPlaceholder, seedInviteLink, seedGroupMember, generateRecoveryToken, generateOAuthSession, getClaimLinkForPlaceholder, getGroupId, assertSingleUserExists, assertUserProfile, assertPlaceholderClaimed, assertPlaceholderUnclaimed — all present. Plus countTextOccurrences guard as specified.

- **Overall project health after both commits:**
  - `npm test` → 289/289 passing (no regressions from prior wave)
  - `npm run lint` → exit 0
  - `npm run typecheck` → exit 0 (`.maestro/helpers/seed.ts` typechecks under project tsconfig)
  - No untracked files remaining except the planning artifacts about to be committed

---

*Phase: 01-foundation-auth-groups-onboarding*
*Completed: 2026-07-15*
