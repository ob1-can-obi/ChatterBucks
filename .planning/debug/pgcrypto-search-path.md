---
slug: pgcrypto-search-path
status: awaiting_user_verify
trigger: |
  Phase 1 migration RPC `create_group_with_creator` and related SECURITY DEFINER functions fail with Postgres error 42883 `function gen_random_bytes(integer) does not exist` when called by the authenticated client. Auth headers are correct (Bearer eyJ… — user JWT); the failure is server-side inside the RPC. Root cause: `gen_random_bytes` is a pgcrypto extension function. The migration at `supabase/migrations/20260714000000_phase1_foundation.sql:9` installs pgcrypto without explicit `WITH SCHEMA extensions`. Four SECURITY DEFINER functions use `SET search_path = ''` — so bare `gen_random_bytes(24)` calls fail to resolve regardless of which schema pgcrypto ended up in. Four call sites at lines 260, 319, 397, 427. Fix by writing a new migration `supabase/migrations/20260716000001_qualify_pgcrypto_calls.sql` that CREATE OR REPLACE those four functions with `SET search_path = 'extensions, public'` (defensive against both schemas). Then apply via `supabase db push` (orchestrator authorized to use shared password from earlier in session). Visual confirm: reload http://localhost:8081, create group → RPC returns HTTP 200 UUID → land on /groups/{id}/chat.
created: 2026-07-16T07:00:00Z
updated: 2026-07-16T07:30:00Z
phase: 02-real-time-chat-substrate
surfaced_by: Phase 2 UAT (Test 2 preflight — group creation RPC returns 42883 after d05 fix restored session)
---

# Debug Session: pgcrypto-search-path

## Symptoms

- **Expected behavior:** RPC `create_group_with_creator` executes end-to-end, calling `gen_random_bytes(24)` internally to produce an invite-link token, and returns the new group's UUID. User lands on `/groups/{id}/chat`.
- **Actual behavior:** RPC POST `/rest/v1/rpc/create_group_with_creator` returns HTTP 404 with body `{"code":"42883","hint":"No function matches the given name and argument types. You might need to add explicit type casts.","message":"function gen_random_bytes(integer) does not exist"}`. Server-side execution fails inside the function body.
- **Error messages:** Postgres 42883, exact message above. Proxy-Status: `PostgREST; error=42883`.
- **Timeline:** First isolated 2026-07-16 during Phase 2 UAT Test 2 preflight, after d05-session-not-attached fix restored the JWT on outgoing requests. Latent since Phase 1 migration shipped — no test ever exercised the RPC path from an authenticated client.
- **Reproduction:**
  1. Ensure `npm run web` is running
  2. Sign in with the Phase 2 UAT test account
  3. Tap Create a group → fill name+currency → tap Create group
  4. Observe HTTP 404 + 42883 body from `/rest/v1/rpc/create_group_with_creator`

## Suspected Root Cause (user-supplied hypothesis)

`gen_random_bytes` is a pgcrypto function. Migration installs pgcrypto without `WITH SCHEMA extensions`, so it might land in `public` (older Supabase behavior) or `extensions` (newer). Four SECURITY DEFINER functions use `SET search_path = ''` — an empty search_path forces every function reference to be schema-qualified. Bare `gen_random_bytes(24)` calls fail regardless of pgcrypto's actual schema.

## Proposed Fix (approach B — search_path SET, preferred)

Write a NEW migration `supabase/migrations/20260716000001_qualify_pgcrypto_calls.sql`:

- `BEGIN;` / `COMMIT;` wrapper.
- CREATE OR REPLACE each of the four affected functions with the SAME body but change `SET search_path = ''` → `SET search_path = 'extensions, public'`. This resolves `gen_random_bytes` regardless of install schema. It preserves the SECURITY DEFINER hardening intent (still explicit search_path).
- The four functions:
  - `public.generate_claim_link()` — trigger function, migration lines 250-282, uses gen_random_bytes at 260
  - `public.create_group_with_creator(TEXT, CHAR)` — lines 290-330, gen_random_bytes at 319
  - `public.revoke_placeholder_claim(UUID)` — lines 363-403, gen_random_bytes at 397
  - `public.rotate_group_invite(UUID)` — lines 406-433, gen_random_bytes at 427
- Do NOT modify `20260714000000_phase1_foundation.sql`. Do NOT modify the RLS-recursion migration or Phase 2 migration.
- Preserve every other aspect of each function verbatim: signature, DECLARE block, body statements, RETURNS type, LANGUAGE, SECURITY DEFINER, GRANT EXECUTE.

Apply via `supabase db push` at end of session (shared password authorized for dev use).

## Verification Plan

1. New migration file exists at `supabase/migrations/20260716000001_qualify_pgcrypto_calls.sql`.
2. `npm run typecheck` = 0, `npm run lint` = 0, `npm test -- --silent` = 448 (unchanged).
3. `supabase db push --include-all --password $PASS` applies cleanly.
4. User reloads http://localhost:8081, taps Create a group → fills name+USD → taps Create group → RPC returns HTTP 200 UUID → lands on `/groups/{id}/chat`.

## Explicit Out-of-Scope

- Do NOT modify original Phase 1 migration.
- Do NOT modify Phase 2 or RLS-recursion migrations.
- Do NOT modify client code.
- Do NOT touch `.planning/phases/02-real-time-chat-substrate/02-UAT.md`.
- Do NOT restart the dev server.
- Do NOT rewrite function bodies beyond the search_path SET.

## Current Focus

- hypothesis: All four SECURITY DEFINER functions with `SET search_path = ''` fail because pgcrypto's `gen_random_bytes` isn't reachable without schema qualification. Setting `search_path = 'extensions, public'` on the four functions resolves the reference across both possible install schemas.
- test: After the migration applies via `supabase db push`, create-group RPC returns HTTP 200 UUID and Test 2 UAT can proceed.
- expecting: RPC returns UUID, user lands on chat screen.
- next_action: Awaiting user visual confirm — reload http://localhost:8081 and create a group. If RPC returns UUID and route lands on `/groups/{id}/chat`, mark resolved.
- reasoning_checkpoint: null
- tdd_checkpoint: null

## Evidence

- timestamp: 2026-07-16T07:15:00Z
  observation: Read Phase 1 migration lines 240-433. Confirmed the four gen_random_bytes call sites are inside four distinct functions, each with `SECURITY DEFINER SET search_path = ''`:
    - `public.generate_claim_link()` @ line 260 (trigger fn on group_members INSERT)
    - `public.create_group_with_creator(TEXT, CHAR)` @ line 319 (RPC)
    - `public.revoke_placeholder_claim(UUID)` @ line 397 (RPC)
    - `public.rotate_group_invite(UUID)` @ line 427 (RPC)
    Also noted `public.claim_placeholder(TEXT)` @ line 327 has the same `SET search_path = ''` clause but does not call gen_random_bytes, so is outside this bug's scope and intentionally left unchanged.
- timestamp: 2026-07-16T07:16:00Z
  observation: Read Phase 1 migration line 684-693 (GRANT EXECUTE block). Three of the four affected functions have grants (`create_group_with_creator`, `revoke_placeholder_claim`, `rotate_group_invite` — all `TO authenticated`). `generate_claim_link()` is a trigger fn with no grant, which is expected. Grants defensively re-applied in the new migration for self-containment.
- timestamp: 2026-07-16T07:22:00Z
  observation: Authored `supabase/migrations/20260716000001_qualify_pgcrypto_calls.sql`. BEGIN/COMMIT wrapper. Four CREATE OR REPLACE statements preserving every byte of function body except the search_path change (`''` → `'extensions, public'`). Signatures and RETURNS/LANGUAGE/SECURITY DEFINER preserved. Header comment references this debug session file.
- timestamp: 2026-07-16T07:24:00Z
  observation: Gate results — `npm run typecheck` exit 0, `npm run lint` exit 0, `npm test -- --silent` 448/448 pass. Test count matches baseline (this is a DB-only fix, no client code touched).
- timestamp: 2026-07-16T07:26:00Z
  observation: `supabase db push --include-all` applied `20260716000001_qualify_pgcrypto_calls.sql` cleanly against the remote database. Output: "Applying migration 20260716000001_qualify_pgcrypto_calls.sql... Finished supabase db push."

## Eliminated

- (Approach A — install pgcrypto explicitly `WITH SCHEMA extensions`) not chosen: would require modifying the Phase 1 migration, which is out of scope. Approach B (SET search_path) is defensive across both possible install schemas without touching Phase 1.
- (Client-side auth) ruled out by the trigger context: the request reaches PostgREST with a valid Bearer JWT — the 42883 is raised inside the function body, not at the auth boundary.

## Resolution

- root_cause: |
    Phase 1 migration hardened four SECURITY DEFINER functions with `SET search_path = ''`. That empty search_path prevents Postgres from resolving `gen_random_bytes(integer)` — a pgcrypto extension function whose home schema (`extensions` or `public`) isn't on the empty path. Every bare call inside those function bodies raises Postgres 42883, surfaced as HTTP 404 + `{"code":"42883",...}` by PostgREST.
- fix: |
    New migration `supabase/migrations/20260716000001_qualify_pgcrypto_calls.sql` CREATEs OR REPLACEs the four affected functions with `SET search_path = 'extensions, public'` — defensive across both possible pgcrypto install schemas — while preserving every other aspect of each function verbatim (signature, DECLARE block, body, RETURNS, LANGUAGE, SECURITY DEFINER). GRANT EXECUTE re-applied for the three RPCs. Phase 1 migration is not modified.
- verification: |
    Automated gates green: `npm run typecheck` = 0, `npm run lint` = 0, `npm test -- --silent` = 448/448 (unchanged from baseline — this is a DB-only fix). `supabase db push --include-all` applied the migration cleanly against the remote database. Awaiting user visual confirm — reload http://localhost:8081, sign in, tap Create a group, fill name+USD, tap Create group; expect HTTP 200 UUID from `/rest/v1/rpc/create_group_with_creator` and route to `/groups/{id}/chat`.
- files_changed:
    - supabase/migrations/20260716000001_qualify_pgcrypto_calls.sql (NEW)
