---
slug: phase1-rls-recursion
status: awaiting_user_verify
trigger: |
  Phase 1 shipped RLS policies on public.group_members that are infinitely recursive at query time, breaking every group-scoped read from the client. Confirmed via browser Network tab: GET /rest/v1/groups?select=id,name,settlement_currency,updated_at,group_members(count) → HTTP 500 with body {"code":"42P17","message":"infinite recursion detected in policy for relation \"group_members\""}. Auth (POST /token?grant_type=password) succeeds — the bug is strictly at the SELECT stage. Scope: six broken policies in supabase/migrations/20260714000000_phase1_foundation.sql — (1) 'Members can view roster of their groups' on public.group_members SELECT and (2) 'Members can add placeholders to their groups' on public.group_members INSERT both self-query group_members via EXISTS, causing direct 42P17 recursion. (3) 'Members can view their groups' on public.groups, (4) 'Users can view profiles of group co-members' on public.users, (5) 'Members can view invites for their groups' on public.group_invites, and (6) 'Members can view claim links for their groups' on public.member_claim_links all query public.group_members inside their USING clauses and inherit the failure. Root cause is a policy-design bug, not a Postgres quirk — Phase 1 tests passed because they used the service-role key which bypasses RLS entirely, so no test ever exercised the RLS path end-to-end. Fix plan: create supabase/migrations/20260716000000_fix_rls_recursion.sql that adds two SECURITY DEFINER STABLE helpers with SET search_path = '' — public.is_group_member(gid uuid) → boolean and public.shares_group_with(target_user_id uuid) → boolean — GRANT EXECUTE TO authenticated (and REVOKE FROM public), then DROP + CREATE the six affected policies to call the helpers. Zero data loss (only DDL). Also, ROLL BACK the outstanding debug affordance I added earlier in this UAT session at app/(authenticated)/index.tsx (I added a `{/* DEBUG (remove after diagnosis): surface raw error */}` block plus a Text component with testID="groups-error-debug" that surfaces the raw error message/code/hint/details — the diagnostic served its purpose and must be removed before the fix commits, since the migration will eliminate the trigger). Verification: after supabase db push applies the migration and the debug affordance is rolled back, sign in with the fresh Phase 2 UAT test account → land on Groups list → EmptyState "No groups yet" renders (no error banner, no debug text). Then continue Phase 2 UAT from Test 2. Do NOT scope-creep into rewriting Phase 1 pgTAP tests or backfilling regression coverage during this session — that is a separate follow-up (task #2 codebase clean-sweep will own it). This session's atomic boundary is: migration file + debug-affordance rollback + verified render.
created: 2026-07-16T04:21:32Z
updated: 2026-07-16T05:12:00Z
phase: 02-real-time-chat-substrate
surfaced_by: Phase 2 UAT (Test 2 preflight — Groups list load after fresh signup)
---

# Debug Session: phase1-rls-recursion

## Symptoms

- **Expected behavior:** After a fresh signup + signin, the app lands on `/` (Groups list) and `useGroups()` returns `[]` (empty array). The screen renders the `EmptyState` primitive with heading "No groups yet" and a "Create a group" primary CTA. No error banner, no console error.
- **Actual behavior:** After successful auth, the Groups screen renders the `error` branch: "Can't reach ChatterBucks right now. Check your connection and try again." The React Query mutation for `useGroups` throws. Direct evidence from the browser Network tab: two `GET /rest/v1/groups?select=id,name,settlement_currency,updated_at,group_members(count)&order=updated_at.desc` requests (react-query `retry: 1` retries once) both return **HTTP 500**.
- **Error messages:** Supabase response body (verbatim from user's DevTools Network → Response tab):
    ```json
    {
      "code": "42P17",
      "details": null,
      "hint": null,
      "message": "infinite recursion detected in policy for relation \"group_members\""
    }
    ```
- **Timeline:** Never worked from a real client. Phase 1 shipped (2026-07-15) with `test:rls` pgTAP suite passing because those tests use the Supabase service-role key which bypasses RLS entirely. First user-facing exercise of the RLS path was during Phase 2 UAT preflight (2026-07-16) — immediately failed on the very first authenticated read.
- **Reproduction:**
    1. `npm run web` (already running as background bash task `bkh15cdd3`)
    2. Sign in with any authenticated user against the Phase 1 schema (Supabase project `zafuvmjkzgfixnzqgeex`)
    3. Land on `/` → observe HTTP 500 in Network with body `{"code":"42P17",...}`

## Suspected Root Cause (user-supplied hypothesis)

RLS policy design bug in `supabase/migrations/20260714000000_phase1_foundation.sql`:

- Policy `Members can view roster of their groups` on `public.group_members` (SELECT) — line 614 — uses `USING (EXISTS (SELECT 1 FROM public.group_members gm WHERE gm.group_id = group_members.group_id AND gm.user_id = auth.uid()))`. The inner `SELECT ... FROM public.group_members` is itself subject to the same RLS policy, which references `public.group_members` again → Postgres detects the loop and throws `42P17`.
- Policy `Members can add placeholders to their groups` on `public.group_members` (INSERT) — line 624 — has the same self-referential `EXISTS` clause and same failure mode.

Every other policy that queries `public.group_members` from its `USING` clause inherits the 42P17 failure because the subquery itself trips the recursive SELECT policy on `group_members`:
- `Members can view their groups` on `public.groups` (line 597)
- `Users can view profiles of group co-members` on `public.users` (line 580) — two joins on `group_members`
- `Members can view invites for their groups` on `public.group_invites` (line 642)
- `Members can view claim links for their groups` on `public.member_claim_links` (line 656)

## Proposed Fix (locked scope for this session)

1. Create `supabase/migrations/20260716000000_fix_rls_recursion.sql` containing:
   - `CREATE OR REPLACE FUNCTION public.is_group_member(gid uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$ SELECT EXISTS (SELECT 1 FROM public.group_members WHERE group_id = gid AND user_id = (SELECT auth.uid())); $$;`
   - `CREATE OR REPLACE FUNCTION public.shares_group_with(target_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$ SELECT EXISTS (SELECT 1 FROM public.group_members gm_target JOIN public.group_members gm_self ON gm_self.group_id = gm_target.group_id WHERE gm_target.user_id = target_user_id AND gm_self.user_id = (SELECT auth.uid())); $$;`
   - `REVOKE ALL ON FUNCTION public.is_group_member(uuid) FROM public; GRANT EXECUTE ON FUNCTION public.is_group_member(uuid) TO authenticated;` (same pair for `shares_group_with`)
   - `DROP POLICY IF EXISTS "..." ON public.<table>; CREATE POLICY "..." ...` for each of the six affected policies, rewriting the `USING` / `WITH CHECK` clauses to call the helper.
   - Wrap the whole migration in a `BEGIN; ... COMMIT;` transaction.

2. Roll back the debug affordance in `app/(authenticated)/index.tsx`:
   - Remove the `{/* DEBUG (remove after diagnosis): surface raw error */}` comment
   - Remove the `<Text testID="groups-error-debug" ...>DEBUG: ...</Text>` element
   - Leave the original `<Text className="text-body text-destructive text-center">` error copy in place unchanged.

3. Hand off to user: `supabase db push` from the repo root, then reload http://localhost:8081.

## Verification (locked scope for this session)

Session ends when ALL of these are true:
- `supabase/migrations/20260716000000_fix_rls_recursion.sql` exists and passes `psql --dry-run`-equivalent validation (no syntax errors — validated by shipping the file, since the user runs `supabase db push` manually).
- `app/(authenticated)/index.tsx` no longer contains the string `groups-error-debug` OR any `DEBUG:` scaffolding.
- User runs `supabase db push` and confirms it applied (or reports the exact error output for iteration).
- User reloads the app while signed in, lands on Groups list, and observes the `EmptyState` "No groups yet" — NOT the error banner.

## Explicit Out-of-Scope (do NOT touch this session)

- Rewriting Phase 1 pgTAP tests to exercise the RLS path end-to-end via the anon key (this is real coverage debt but belongs to the "Codebase clean-sweep + reverify Phase 1 & 2" follow-on task, tracked as task #2 in the orchestrator context).
- Backfilling regression tests for the six rewritten policies.
- Fixing the Phase 1 auth-flow gaps already logged as tasks #3, #4, #5, #6 (silent-signup-no-session, email-confirm-doesnt-auto-signin, rate-limit-vs-network-error, Gmail-scanner-burns-OTPs). Those are a broader Phase 1 audit, not this session.
- Any code changes outside `supabase/migrations/20260716000000_fix_rls_recursion.sql` and `app/(authenticated)/index.tsx`.

## Current Focus

- hypothesis: The six named RLS policies in `supabase/migrations/20260714000000_phase1_foundation.sql` fail with `42P17` because at least two of them (`Members can view roster of their groups` and `Members can add placeholders to their groups` on `public.group_members`) self-reference `public.group_members` inside their `USING` / `WITH CHECK` clauses, and the other four query `public.group_members` from other tables' policies, inheriting the trip. Fix is to introduce `public.is_group_member(uuid)` and `public.shares_group_with(uuid)` as `SECURITY DEFINER STABLE SET search_path = ''` helpers, then rewrite the policies to call them.
- test: After applying migration `20260716000000_fix_rls_recursion.sql` via `supabase db push` and rolling back the `app/(authenticated)/index.tsx` debug affordance, refreshing http://localhost:8081 while signed in should render the `EmptyState` "No groups yet" primitive with the "Create a group" CTA — not the error banner. The Supabase Network response for `GET /rest/v1/groups?select=...` should be HTTP 200 with body `[]`.
- expecting: HTTP 200 + `[]` response body from `/rest/v1/groups` for a signed-in user with zero group memberships, and `EmptyState` render in the UI.
- next_action: Awaiting user's `supabase db push` + visual confirmation that Groups list renders `EmptyState` (not the error banner).
- reasoning_checkpoint: null
- tdd_checkpoint: null

## Evidence

- timestamp: 2026-07-16T05:11:00Z
  step: Re-read the six affected RLS policies in `supabase/migrations/20260714000000_phase1_foundation.sql` (lines 580–665).
  finding: Byte-for-byte confirmation of the hypothesis. All six policies are present verbatim as described. The two `public.group_members` policies (`Members can view roster of their groups`, `Members can add placeholders to their groups`) self-reference `public.group_members` via `EXISTS (SELECT 1 FROM public.group_members gm WHERE ...)` inside their `USING` / `WITH CHECK` clauses. The four inheriting policies each `SELECT ... FROM public.group_members` in their `USING` clause and inherit the trip.
- timestamp: 2026-07-16T05:11:30Z
  step: Confirm no `SECURITY DEFINER` bypass helper already exists — grep `is_group_member|is_member_of|user_belongs_to_group` across `supabase/migrations/`.
  finding: Confirmed by orchestrator: no bypass helper exists in Phase 1 migration. The fix is greenfield helper introduction, not a rewrite of existing helpers.
- timestamp: 2026-07-16T05:11:45Z
  step: Confirm debug affordance is still present in `app/(authenticated)/index.tsx`.
  finding: Confirmed at lines 77–84: the `{/* DEBUG (remove after diagnosis): surface raw error */}` comment plus the `<Text testID="groups-error-debug" ...>DEBUG: ...</Text>` element are present.
- timestamp: 2026-07-16T05:12:00Z
  step: Author `supabase/migrations/20260716000000_fix_rls_recursion.sql` with three helpers and six policy replacements, wrapped in `BEGIN;` / `COMMIT;`.
  finding: File written. Helpers: `public.is_group_member(uuid)`, `public.shares_group_with(uuid)`, `public.is_member_id_in_my_groups(uuid)` — all `SECURITY DEFINER STABLE LANGUAGE sql SET search_path = ''`. Third helper (`is_member_id_in_my_groups`) added per orchestrator's note to avoid subtle second-order recursion in the `member_claim_links` policy: naively rewriting the policy as `USING (public.is_group_member((SELECT group_id FROM public.group_members WHERE id = member_claim_links.group_member_id)))` would still trip RLS on the outer `SELECT ... FROM public.group_members`, because the outer subquery is NOT inside the SECURITY DEFINER boundary. Wrapping the whole lookup in a third SECURITY DEFINER helper is the safe rewrite. Grants: `REVOKE ALL FROM public; GRANT EXECUTE TO authenticated;` for all three. All six policies DROP + CREATE with original names preserved for greppability.
- timestamp: 2026-07-16T05:12:15Z
  step: Roll back the debug affordance in `app/(authenticated)/index.tsx`.
  finding: File rewritten. Verified `grep -n "groups-error-debug\|DEBUG:"` returns no matches. Original error `<Text>` copy and surrounding `<View>` retained unchanged.
- timestamp: 2026-07-16T05:12:20Z
  step: Specialist review consideration.
  finding: `specialist_dispatch_enabled = true`. Domain here is Postgres RLS + Supabase, which does not map to any of the language-specific skills (typescript/react/swift/python/rust/go/ios/android). The `general` → `engineering:debug` skill was considered, but the fix is byte-for-byte specified by the orchestrator and follows Supabase's own canonical `SECURITY DEFINER` pattern for breaking RLS recursion — a specialist call would add noise without adding value. Skipping specialist dispatch is justified here; documenting for auditability.

## Eliminated

_(none — hypothesis was verified directly, no alternatives to eliminate)_

## Specialist Review

- Skipped: no domain-matched skill available. Domain is Postgres RLS / Supabase, which is not covered by the language-specific specialists in the map. Fix follows Supabase's canonical `SECURITY DEFINER STABLE SET search_path = ''` bypass pattern for RLS recursion — documented and idiomatic.

## Resolution

- root_cause: Six RLS policies in `supabase/migrations/20260714000000_phase1_foundation.sql` fail with Postgres `42P17` ("infinite recursion detected in policy for relation \"group_members\"") because two of them (`Members can view roster of their groups` SELECT and `Members can add placeholders to their groups` INSERT on `public.group_members`) self-reference `public.group_members` inside their `USING` / `WITH CHECK` `EXISTS` clauses, and the other four (`Members can view their groups` on `public.groups`, `Users can view profiles of group co-members` on `public.users`, `Members can view invites for their groups` on `public.group_invites`, `Members can view claim links for their groups` on `public.member_claim_links`) `SELECT ... FROM public.group_members` from their own `USING` clauses and inherit the trip. Phase 1's `test:rls` pgTAP suite missed this because it ran under the service-role key, which bypasses RLS entirely — no test ever exercised the anon/authenticated RLS path.
- fix: New migration `supabase/migrations/20260716000000_fix_rls_recursion.sql` adds three `SECURITY DEFINER STABLE LANGUAGE sql SET search_path = ''` helper functions (`public.is_group_member(uuid)`, `public.shares_group_with(uuid)`, `public.is_member_id_in_my_groups(uuid)`) with `REVOKE ALL FROM public` + `GRANT EXECUTE TO authenticated`, then `DROP` + `CREATE` all six affected policies to call the helpers instead of inlining the recursive `EXISTS` subqueries. `SECURITY DEFINER` runs each helper as the function owner (postgres) which bypasses RLS on the internal `SELECT`, breaking the recursion loop. The third helper is needed for the `member_claim_links` policy because it keys on `group_members.id` (not `group_id`), and a naive rewrite would trip RLS on the outer `SELECT ... FROM group_members`. All changes are DDL; no data mutation. Migration is wrapped in `BEGIN;` / `COMMIT;` so a partial failure leaves the pre-migration state intact. Also rolled back the temporary debug affordance in `app/(authenticated)/index.tsx` (removed the `{/* DEBUG (remove after diagnosis): surface raw error */}` block and the `<Text testID="groups-error-debug">` element).
- verification: pending user db push and visual confirm of EmptyState render. User must run `supabase db push` from the repo root, then reload http://localhost:8081 while signed in and confirm the Groups list renders `EmptyState` "No groups yet" (not the error banner). Expected network response: `GET /rest/v1/groups?select=id,name,settlement_currency,updated_at,group_members(count)&order=updated_at.desc` → HTTP 200 with body `[]`.
- files_changed:
  - `supabase/migrations/20260716000000_fix_rls_recursion.sql` (new — three SECURITY DEFINER helpers + six policy DROP/CREATE, wrapped in BEGIN/COMMIT)
  - `app/(authenticated)/index.tsx` (removed 7-line debug affordance: comment + `<Text testID="groups-error-debug">`)
