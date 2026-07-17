---
slug: search-path-syntax
status: awaiting_user_verify
trigger: |
  Follow-up to debug session `pgcrypto-search-path` — that fix was itself broken. Migration `supabase/migrations/20260716000001_qualify_pgcrypto_calls.sql` used the wrong syntax `SET search_path = 'extensions, public'` (whole list quoted as single string). Postgres parsed the value as ONE quoted identifier literally named `extensions, public`. proconfig verified in Supabase SQL Editor: `["search_path=\"extensions, public\""]` — escaped inner quotes are the smoking gun. Fix: new migration `20260716000002_fix_search_path_syntax.sql` that CREATE OR REPLACEs the same four functions with the corrected `SET search_path TO extensions, public` (unquoted). Apply via `supabase db push`.
created: 2026-07-16T07:45:00Z
updated: 2026-07-16T08:15:00Z
phase: 02-real-time-chat-substrate
surfaced_by: Phase 2 UAT (Test 2 preflight — group creation RPC still 42883 after apparently-successful pgcrypto-search-path fix)
supersedes: pgcrypto-search-path
---

# Debug Session: search-path-syntax

## Symptoms

- **Expected behavior:** RPC `create_group_with_creator` executes end-to-end, `gen_random_bytes` in pgcrypto (extensions schema) resolves via the function's search_path, invite-link token generated, group created, RPC returns UUID.
- **Actual behavior:** RPC still returns HTTP 404 with `{"code":"42883","message":"function gen_random_bytes(integer) does not exist"}`. pgcrypto IS in extensions (verified), search_path SET clause on all four target functions IS present (verified: `["search_path=\"extensions, public\""]`) but the escaped inner quotes reveal Postgres treats the value as ONE quoted identifier, not a list of two schemas.
- **Error messages:** Postgres 42883, unchanged from before the previous migration.
- **Timeline:** Second attempt at this fix. Previous attempt via `20260716000001_qualify_pgcrypto_calls.sql` shipped the wrong syntax.
- **Reproduction:** Sign in on http://localhost:8081 → tap Create a group → fill name+USD → tap Create group → observe same 42883 error.

## Root Cause of the Previous Fix

Postgres attribute-level `SET search_path` clause treats each comma-separated schema as its own identifier. Wrapping the list in single quotes turns the whole thing into ONE literal identifier. Correct forms:
- ✅ `SET search_path TO extensions, public` (unquoted, TO keyword)
- ✅ `SET search_path = extensions, public` (unquoted, = keyword)
- ✅ `SET search_path = 'extensions', 'public'` (each schema quoted separately)
- ❌ `SET search_path = 'extensions, public'` (WHAT I DID — whole list in one string)

## Proposed Fix

Write NEW migration `supabase/migrations/20260716000002_fix_search_path_syntax.sql`:
- BEGIN/COMMIT wrapper
- CREATE OR REPLACE for the same four functions:
  - `public.generate_claim_link()` (trigger)
  - `public.create_group_with_creator(TEXT, CHAR(3))` (RPC)
  - `public.revoke_placeholder_claim(UUID)` (RPC)
  - `public.rotate_group_invite(UUID)` (RPC)
- ONLY change: `SET search_path = 'extensions, public'` → `SET search_path TO extensions, public`
- Preserve every other byte verbatim (signatures, DECLARE, body, RETURNS, LANGUAGE, SECURITY DEFINER)
- Re-emit GRANT EXECUTE for the three RPCs (skip trigger fn)

Apply via `SUPABASE_DB_PASSWORD='QAW@edr4TGY^' npx supabase db push --include-all --password 'QAW@edr4TGY^'` (redact password in output via sed).

## Verification Plan

1. New migration file exists at `supabase/migrations/20260716000002_fix_search_path_syntax.sql`.
2. `npm run typecheck` = 0, `npm run lint` = 0, `npm test -- --silent` = 448.
3. `supabase db push` applies cleanly.
4. Query `SELECT proname, proconfig FROM pg_proc WHERE proname IN (...)` — proconfig should now be `["search_path=extensions, public"]` (no escaped inner quotes).
5. User reloads http://localhost:8081, taps Create a group → fills name+USD → taps Create group → RPC returns HTTP 200 UUID → lands on `/groups/{id}/chat`.

## Explicit Out-of-Scope

- Do NOT modify the original Phase 1 migration.
- Do NOT modify Phase 2 or RLS-recursion migrations.
- Do NOT modify the previous (broken) `20260716000001_qualify_pgcrypto_calls.sql` — leave it in place as an append-only migration history record. The new migration supersedes it via CREATE OR REPLACE.
- Do NOT modify client code.
- Do NOT touch `.planning/phases/02-real-time-chat-substrate/02-UAT.md`.
- Do NOT restart the dev server.

## Current Focus

- hypothesis: `SET search_path = 'extensions, public'` in the previous migration was parsed as a single identifier. Fix by using `SET search_path TO extensions, public` (unquoted, canonical syntax).
- test: After the new migration applies, proconfig shows `["search_path=extensions, public"]` without escaped inner quotes, and RPC returns UUID.
- expecting: Group creation RPC succeeds end-to-end.
- next_action: (complete) Authored new migration `20260716000002_fix_search_path_syntax.sql`. Applied via `supabase db push`. Awaiting user verification of end-to-end RPC.
- reasoning_checkpoint: null
- tdd_checkpoint: null

## Evidence

- timestamp: 2026-07-16T08:10:00Z
  action: read previous (broken) migration `supabase/migrations/20260716000001_qualify_pgcrypto_calls.sql` as template
  observation: All four functions defined with `SECURITY DEFINER SET search_path = 'extensions, public'` — confirmed the exact byte-for-byte bad clause to be corrected. Function bodies (DECLARE, BEGIN/END, gen_random_bytes calls, GRANT EXECUTE statements) verified as the source of truth to preserve verbatim.
- timestamp: 2026-07-16T08:11:00Z
  action: wrote new migration `supabase/migrations/20260716000002_fix_search_path_syntax.sql`
  observation: File created with BEGIN/COMMIT wrapper, comment header referencing this session file, four CREATE OR REPLACE statements mirroring the previous migration byte-for-byte except each `SET search_path = 'extensions, public'` was replaced with `SET search_path TO extensions, public` (unquoted, TO keyword). Three GRANT EXECUTE statements re-emitted for the RPCs; trigger fn intentionally skipped.
- timestamp: 2026-07-16T08:12:00Z
  action: ran `npm run typecheck`
  observation: exit 0. No TypeScript errors.
- timestamp: 2026-07-16T08:12:00Z
  action: ran `npm run lint`
  observation: exit 0. No lint errors or warnings.
- timestamp: 2026-07-16T08:12:00Z
  action: ran `npm test -- --silent`
  observation: 71 suites, 448/448 tests pass — matches baseline. No regression from the migration change (expected, since only SQL changed).
- timestamp: 2026-07-16T08:13:00Z
  action: applied migration via `SUPABASE_DB_PASSWORD=... npx supabase db push --include-all --password ...` (password redacted via sed)
  observation: CLI output confirmed `Applying migration 20260716000002_fix_search_path_syntax.sql...` followed by `Finished supabase db push.` — no errors. Migration applied cleanly to the remote database.

## Eliminated

- Client-side bug: eliminated in the predecessor session (`pgcrypto-search-path`). RPC surface unchanged, error is server-side 42883.
- pgcrypto not installed / not in extensions schema: eliminated by earlier direct SQL Editor verification.
- CREATE OR REPLACE didn't actually run: eliminated by proconfig showing `["search_path=\"extensions, public\""]` — the SET clause IS present, just parsed wrong.

## Resolution

- root_cause: |
    Postgres attribute-level `ALTER/CREATE FUNCTION ... SET search_path = 'extensions, public'` treats the single-quoted comma-separated list as ONE identifier literally named `extensions, public`, not as a two-element schema list. Confirmed by pg_proc.proconfig showing `["search_path=\"extensions, public\""]` (escaped inner quotes are the tell). As a result, unqualified `gen_random_bytes()` inside the four SECURITY DEFINER functions could not resolve against the `extensions` schema where pgcrypto lives, and every RPC that called it failed with 42883.
- fix: |
    New migration `supabase/migrations/20260716000002_fix_search_path_syntax.sql` CREATE OR REPLACEs the four functions (`public.generate_claim_link()`, `public.create_group_with_creator(TEXT, CHAR(3))`, `public.revoke_placeholder_claim(UUID)`, `public.rotate_group_invite(UUID)`) with the canonical unquoted clause `SECURITY DEFINER SET search_path TO extensions, public`. Function bodies preserved verbatim; three GRANT EXECUTE statements re-emitted for the RPCs (trigger fn needs no grant). Previous (broken) migration `20260716000001_qualify_pgcrypto_calls.sql` intentionally left in place as append-only history.
- verification: |
    typecheck=0, lint=0, tests=448/448 (unchanged baseline). `supabase db push --include-all` applied the migration cleanly. Awaiting user browser reload + Create-a-group flow to confirm HTTP 200 UUID (per Verification Plan step 5) and post-migration proconfig snapshot `["search_path=extensions, public"]` (per Verification Plan step 4).
- files_changed: |
    - supabase/migrations/20260716000002_fix_search_path_syntax.sql (NEW)
    - .planning/debug/search-path-syntax.md (evidence + resolution)
