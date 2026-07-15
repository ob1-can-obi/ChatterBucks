# Maestro E2E flows — ChatterBucks Phase 1

## Purpose

Verifies every UI-SPEC.md acceptance scenario for Phase 1 end-to-end against the running web app. Flow YAMLs live in `.maestro/flows/` and are owned by plans 01-11 (auth), 01-12 (groups), and 01-13 (final verification + human-verify). This scaffold (config, README, seed helper, ESM shim, `test:e2e*` scripts) is the infrastructure those plans consume — plan 01-10 ships infrastructure only, no flow YAMLs.

## Prerequisites

- Maestro CLI installed:
  ```
  curl -Ls "https://get.maestro.mobile.dev" | bash
  ```
- `.env.test` populated at the repo root with three variables (all gitignored, never committed):
  - `SUPABASE_TEST_URL` — URL of a DEDICATED Supabase TEST project (never dev, never prod)
  - `SUPABASE_TEST_ANON_KEY` — public anon key of the same test project (also used as `EXPO_PUBLIC_SUPABASE_ANON_KEY` at bundle time so the browser client talks to the test project)
  - `SUPABASE_TEST_SERVICE_ROLE_KEY` — service-role key of the same test project. Read ONLY by `.maestro/helpers/seed.ts` from Node context; NEVER embedded in a flow YAML.
- Supabase TEST project has the Phase 1 migration applied (see `supabase/migrations/20260714000000_phase1_foundation.sql`).

## Local run — `pnpm test:e2e`

Runs the full suite against the local web app. Step-by-step, this script:

1. Starts `pnpm expo start --web --port 8081` in the background under `dotenv-cli -e .env.test` so `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY` are read from `.env.test` and the app bundles against the test project.
2. Waits for `http://localhost:8081` to be reachable (`wait-on`).
3. Invokes `maestro test .maestro/` under the same `dotenv-cli` wrapper so runScript blocks get the test envs.
4. `concurrently --success first --kill-others` tears the web dev server down when Maestro exits (pass or fail).

## Per-flow run — `pnpm test:e2e:flow`

Runs a single flow file against an already-running dev server. Assumes you already have `pnpm expo start --web --port 8081` running in another terminal.

```
pnpm test:e2e:flow .maestro/flows/sign-up.yaml
```

## CI run — `pnpm test:e2e:ci`

Sets `MAESTRO_CI=true` (Maestro's headless flag — disables interactive prompts, tightens output for log files) then delegates to `test:e2e`.

## Per-flow isolation contract

Every flow YAML written by 01-11/01-12/01-13 MUST begin with:

```yaml
appId: http://localhost:8081
---
- runScript:
    file: ../helpers/seed.ts
    env:
      ACTION: resetDB
- launchApp:
    clearState: true
```

...and end with an `assertVisible` on the expected end-state screen (never on a transient toast). This guarantees flows can run in any order.

## Selector convention

All UI primitives from `components/primitives/*` accept a `testID` prop that maps to `data-testid` on web via NativeWind's React Native Web passthrough (verified in Plan 01-04 and 01-05 SUMMARY files). Maestro's web driver selects by `id`:

```yaml
- tapOn:
    id: "signup-submit"
```

Consumer flows in 01-11/01-12 name testIDs matching what 01-07/01-08/01-09 shipped. If a shipped testID diverges from what a flow expects, source-of-truth is the actual screen file — update the flow, not the screen.

## Verbatim-copy assertions (critical)

D-14 and D-16 microcopy (revoke/rotate confirmations, claim confirmation) MUST be asserted WORD-FOR-WORD in flows. Any paraphrase is a regression that shipped the wrong string. Consumer plans should use `assertVisible: text: "..."` with the exact copy from `01-UI-SPEC.md`.

## Boundary mocks (critical — quote from 01-VALIDATION.md verbatim)

Two behaviors are documented as MANUAL-ONLY in `.planning/phases/01-foundation-auth-groups-onboarding/01-VALIDATION.md § Manual-Only Verifications`:

- "Google OAuth end-to-end flow — Requires real Google account; consent screen not automatable"
- "Password reset email delivery — Real email inbox required (Supabase test mode only stubs the send)"

The corresponding Maestro flows (`google-oauth.yaml`, `password-reset.yaml`, added by plan 01-11) mock at the Supabase Auth boundary using `admin.generateLink()` in `.maestro/helpers/seed.ts` (see the `generateOAuthSession` and `generateRecoveryToken` actions). They prove the app's post-boundary behavior — the client-side session hydration, redirect after magic-link consumption, and reset-form auto-signin. Real consent screens and real email deliverability are re-verified manually per 01-VALIDATION.md at every phase gate (captured in 01-13's human-verify checkpoint).

## Seed helper — 15 documented actions

Consumers dispatch actions via `runScript.env.ACTION`. See `.maestro/helpers/seed.ts` for the full switch. Every action starts with an `assertTestProject()` guard that throws if `SUPABASE_TEST_URL` looks like a production URL. Available actions:

- `resetDB` — truncates all Phase 1 tables via the `truncate_phase1_test_tables` RPC (add this RPC to the Phase 1 migration if missing)
- `seedUser` / `seedUnverifiedUser` — creates auth.users rows via admin API (email_confirm true/false)
- `seedGroup` — calls the `create_group_with_creator` RPC
- `seedPlaceholder` — inserts a placeholder group_members row (trigger auto-generates the claim link)
- `seedInviteLink` — creates a group_invites row
- `seedGroupMember` — links an existing user to a group
- `generateRecoveryToken` / `generateOAuthSession` — boundary mocks for password-reset and Google OAuth flows
- `getClaimLinkForPlaceholder` / `getGroupId` — read helpers
- `assertSingleUserExists` / `assertUserProfile` / `assertPlaceholderClaimed` / `assertPlaceholderUnclaimed` — assertion helpers
- `countTextOccurrences` — INTENTIONALLY throws with a self-documenting error; DOM-level counts belong in Maestro's own `assertVisible` blocks, not in Node

## Debugging

- Verbose Maestro output: `maestro test --debug-output=./maestro-debug .maestro/flows/foo.yaml` — writes screenshots + logs to `./maestro-debug/`
- Interactive selector explorer: `maestro studio`
- Common failure: seed helper exits 1 with "SUPABASE_TEST_SERVICE_ROLE_KEY is required" — you forgot the `dotenv -e .env.test` wrapper
- Common failure: `wait-on` times out — the Expo dev server hasn't finished bundling; increase timeout or start it manually first and use `pnpm test:e2e:flow` instead
