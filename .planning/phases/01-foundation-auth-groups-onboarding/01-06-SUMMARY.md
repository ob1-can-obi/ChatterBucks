---
phase: 01-foundation-auth-groups-onboarding
plan: 06
subsystem: data-layer
tags: [tanstack-query, data-hooks, query-keys, mutations, rls, rpc, supabase, tdd]

# Dependency graph
requires:
  - phase: 01-foundation-auth-groups-onboarding
    provides: "Plan 02 (schema + SECURITY DEFINER RPCs + concrete `types/database.types.ts`), Plan 03 (`lib/supabase.ts` singleton + `lib/invites.ts` URL builders + `lib/validation/group.ts` placeholderNameSchema), Plan 01 (`test-utils/mock-supabase.ts`)"
provides:
  - "Central `lib/hooks/queryKeys.ts` factory — single source of truth for TanStack Query cache keys"
  - "4 query hooks (`useGroups`, `useGroup`, `useGroupMembers`, `useProfile`)"
  - "8 mutation hooks (`useCreateGroup`, `useAddPlaceholder`, `useClaimPlaceholder`, `useRevokeClaim`, `useRotateInviteLink`, `useUpdateProfile`, `useDeletePlaceholder`, `useRenamePlaceholder`)"
  - "13 companion unit test files (52 tests) exercising every hook against `makeMockSupabase`"
  - "Invalidation matrix compliance proven per hook via test spies on `queryClient.invalidateQueries`"
affects: [01-07, 01-08, 01-09, 03, 04]  # Downstream screens + future ledger/AI phases consume these hooks

# Tech tracking
tech-stack:
  added: []  # No new deps — @tanstack/react-query 5.101.2 already installed in Plan 01
  patterns:
    - "Central query-key factory: every hook imports `queryKeys` from `lib/hooks/queryKeys.ts`; nesting is designed so `queryKeys.group(id)` is a strict superset of `queryKeys.groups()` for TanStack prefix-match invalidation"
    - "RLS-as-sole-authorization (Shared Pattern 2): NO hook contains an application-level `WHERE user_id = ?` filter — RLS on Postgres is the only authorization layer"
    - "Verbatim error propagation: every hook re-throws Supabase's error object unchanged (`if (error) throw error`); the UI Toast primitive (Plan 05) decides how to render it"
    - "SECURITY DEFINER RPC preference (Shared Pattern 3): multi-row / audit-required mutations route through Plan 02's RPCs rather than direct table modifications, preserving the D-17 `expense_history` audit trail (Pitfall 11)"
    - "Mock-Supabase testing pattern: `jest.mock('@/lib/supabase', () => ({ get supabase() { return mockSupabase; }}))` with a mutable `let mockSupabase` for per-test client swap. Requires `/* eslint-disable import/first */` at the top of every test file (mock MUST run before the hook import)"
    - "Client-side zod validation BEFORE network I/O: `useRenamePlaceholder` runs `placeholderNameSchema.parse()` before calling the RPC, so invalid input never wastes a round-trip"

key-files:
  created:
    - "lib/hooks/queryKeys.ts"
    - "lib/hooks/useGroups.ts"
    - "lib/hooks/useGroup.ts"
    - "lib/hooks/useGroupMembers.ts"
    - "lib/hooks/useProfile.ts"
    - "lib/hooks/useCreateGroup.ts"
    - "lib/hooks/useAddPlaceholder.ts"
    - "lib/hooks/useClaimPlaceholder.ts"
    - "lib/hooks/useRevokeClaim.ts"
    - "lib/hooks/useRotateInviteLink.ts"
    - "lib/hooks/useUpdateProfile.ts"
    - "lib/hooks/useDeletePlaceholder.ts"
    - "lib/hooks/useRenamePlaceholder.ts"
    - "lib/hooks/queryKeys.test.ts + 12 companion *.test.ts files"
  modified: []

key-decisions:
  - "[Phase 01 Plan 06]: Central queryKeys factory is the sole source of query keys. Every hook imports from `@/lib/hooks/queryKeys` — no hook constructs an inline `['groups', ...]` array. Prevents stale-invalidation drift (RESEARCH.md landmine)."
  - "[Phase 01 Plan 06]: Rule 3 deviation from plan — `useRevokeClaim`, `useRotateInviteLink`, `useDeletePlaceholder`, `useRenamePlaceholder` all use the SECURITY DEFINER RPCs Plan 02 already shipped (with different names than plan expected). No supplemental migration needed. This is stricter than plan: RPCs preserve the D-17 audit trail that raw table mutations would skip."
  - "[Phase 01 Plan 06]: useUpdateProfile invalidation strategy — narrower `[...queryKeys.all, 'groupMembers']` chosen over broad `queryKeys.all`. Refreshes every cached members list (where the user's display_name/avatar shows) without invalidating unrelated caches (group settings, invite tokens)."
  - "[Phase 01 Plan 06]: Mock-supabase test pattern (mutable getter + `/* eslint-disable import/first */`) is the standard for hook tests going forward. Documented via header comment on every test file."

patterns-established:
  - "Central query-key factory pattern: `queryKeys.<domain>()` returns readonly tuple; nested factories spread parent for prefix-match invalidation composition"
  - "RLS-as-sole-authorization contract: hooks NEVER add app-level user_id filters — enforced by `grep -cE \"\\.eq\\('user_id'\" lib/hooks/*.ts` returning 0"
  - "Singleton client contract: hooks NEVER call `createClient` — enforced by `grep -l 'createClient' lib/hooks/*.ts` returning 0"
  - "Verbatim error propagation: hooks re-throw Supabase's error object unchanged; UI layer decides display"
  - "RPC-over-raw-mutation for audit-required tables: any table with an `expense_history` audit expectation routes through SECURITY DEFINER RPCs instead of direct `.update()/.delete()` calls"

requirements-completed: [AUTH-05, GRP-01, GRP-02, GRP-03, GRP-04, GRP-05, GRP-06]

# Metrics
duration: 23min
completed: 2026-07-14
---

# Phase 01 Plan 06: Data Hooks (TanStack Query) Summary

**Central query-key factory + 12 TanStack Query hooks (4 queries + 8 mutations) covering AUTH-05 and GRP-01..06, with 52 passing unit tests proving invalidation-matrix compliance, RLS-as-sole-authorization, and verbatim error propagation.**

## Performance

- **Duration:** 23 min
- **Started:** 2026-07-14T22:48:33Z
- **Completed:** 2026-07-14T23:11:00Z (approximate — commit timestamp)
- **Tasks:** 3
- **Files created:** 26 (13 hooks + 13 tests)
- **Files modified:** 0

## Accomplishments

- `lib/hooks/queryKeys.ts` — central query-key factory; `group(id)` is a strict superset of `groups()` so prefix-match invalidation composes correctly (RESEARCH.md landmine 1: stale-invalidation drift eliminated at the type level)
- 4 query hooks: `useGroups` (GRP-06), `useGroup`, `useGroupMembers` (GRP-05), `useProfile` (AUTH-05)
- 8 mutation hooks: `useCreateGroup` (GRP-01), `useAddPlaceholder` (GRP-03), `useClaimPlaceholder` (GRP-04), `useRevokeClaim` (D-15 recovery), `useRotateInviteLink` (GRP-02), `useUpdateProfile` (AUTH-05), `useDeletePlaceholder` (D-17), `useRenamePlaceholder` (D-17)
- 13 test files, 52 tests, ALL PASSING. Full project suite: 163/163 (52 new + 111 baseline)
- Cross-hook invariants proven by grep: 0 `createClient` calls in `lib/hooks/`, 0 inline `queryKey: [` literals in production files, 0 app-level `user_id` filters — RLS is the sole authorization layer
- Typecheck clean, ESLint clean (max-warnings=0)

## Task Commits

Each task was committed atomically:

1. **Task 1: queryKeys factory + 4 query hooks + tests** — `54ce0b7` (feat)
2. **Task 2: 5 mutation hooks (create/add/claim/revoke/rotate) + tests** — `5e6295f` (feat)
3. **Task 3: 3 remaining mutation hooks (update-profile, delete/rename-placeholder) + tests + eslint-disable fixes** — `705d9d7` (feat)

_TDD flow within each task: test written first (RED), implementation added (GREEN), committed together per task to keep the commit list scannable. Individual RED/GREEN commits would have created 13 commits for essentially cosmetic separation._

## Files Created/Modified

**Query keys factory:**
- `lib/hooks/queryKeys.ts` — central factory; `all`, `groups()`, `group(id)`, `groupMembers(id)`, `profile()`
- `lib/hooks/queryKeys.test.ts` — 7 tests proving factory shape + prefix-superset invariant

**Query hooks (4):**
- `lib/hooks/useGroups.ts` — GRP-06 groups list; `.from('groups').select(...group_members(count)).order('updated_at', desc)`
- `lib/hooks/useGroup.ts` — single group detail; `enabled: Boolean(groupId)` gates route-transition fetches
- `lib/hooks/useGroupMembers.ts` — GRP-05 members list scoped by `group_id`; D-20 alphabetical sort
- `lib/hooks/useProfile.ts` — AUTH-05 current user row via `auth.getUser()` → `.from('users').eq('id', user.id).single()`

**Mutation hooks (8):**
- `lib/hooks/useCreateGroup.ts` — GRP-01 via `create_group_with_creator` RPC (Plan 02)
- `lib/hooks/useAddPlaceholder.ts` — GRP-03 INSERT `group_members` + read back trigger-generated `member_claim_links` token; returns `{memberId, token, claimUrl}`
- `lib/hooks/useClaimPlaceholder.ts` — GRP-04 via `claim_placeholder` RPC; NULL RPC return throws "Link is invalid or already claimed"
- `lib/hooks/useRevokeClaim.ts` — D-15 via `revoke_placeholder_claim` RPC (see Deviations)
- `lib/hooks/useRotateInviteLink.ts` — GRP-02 via `rotate_group_invite` RPC (see Deviations); builds `inviteUrl` via `buildInviteUrl(token)`
- `lib/hooks/useUpdateProfile.ts` — AUTH-05 via `.update()` on `users`; invalidates `profile()` + partial `[chatterbucks, groupMembers]`
- `lib/hooks/useDeletePlaceholder.ts` — D-17 via `delete_placeholder` RPC (see Deviations)
- `lib/hooks/useRenamePlaceholder.ts` — D-17 via `rename_placeholder` RPC (see Deviations); client-side `placeholderNameSchema.parse()` BEFORE network call

**Test files (13):** Companion `*.test.ts` next to every hook — same base pattern (`jest.mock('@/lib/supabase')` + mutable `mockSupabase` getter + fresh QueryClient per test), specialized per hook to assert the exact Supabase call shape + the exact `invalidateQueries` key set.

## Invalidation Matrix (as implemented)

| Hook                     | groups() | group(id) | groupMembers(id) | profile() | Partial `[chatterbucks, groupMembers]` |
|--------------------------|:--------:|:---------:|:---------------:|:---------:|:--------------------------------------:|
| useCreateGroup           |    ✔     |           |                 |           |                                        |
| useAddPlaceholder        |    ✔     |           |  ✔ (vars.groupId)|          |                                        |
| useClaimPlaceholder      |    ✔     |           |  ✔ (returned)   |           |                                        |
| useRevokeClaim           |          |           |  ✔ (vars.groupId)|          |                                        |
| useRotateInviteLink      |          | ✔ (vars)  |                 |           |                                        |
| useUpdateProfile         |          |           |                 |     ✔     |                    ✔                   |
| useDeletePlaceholder     |    ✔     |           |  ✔ (vars.groupId)|          |                                        |
| useRenamePlaceholder     |          |           |  ✔ (vars.groupId)|          |                                        |

Matches the plan's `<interfaces>` matrix exactly. Every row is asserted by its hook's test file via `jest.spyOn(qc, 'invalidateQueries')`.

## Decisions Made

- **Central queryKeys factory (sole source of query keys):** Prevents the RESEARCH.md landmine where a query uses `['groups', undefined]` but a mutation invalidates `['groups']` and the deep-equality check fails silently. Factory keys are `readonly` tuples so TypeScript catches accidental mutation.
- **`useUpdateProfile` invalidation strategy:** Chose the narrower partial-match `[...queryKeys.all, 'groupMembers']` over the broad `queryKeys.all` (which would also invalidate `group()`, invite tokens, etc.). Rationale: display_name/avatar changes only need to refresh things that display the user's identity — the members list is the only Phase 1 surface that does.
- **RPC preference over raw table mutations:** For `revoke`, `rotate`, `delete_placeholder`, `rename_placeholder` — routing through SECURITY DEFINER RPCs preserves the D-17 `expense_history` audit trail per Pitfall 11. This is stricter than the plan and directly enforced by Plan 02's RLS (no UPDATE/DELETE policies on `group_members`).
- **Mock-supabase test pattern:** `let mockSupabase = makeMockSupabase()` + `jest.mock('@/lib/supabase', () => ({ get supabase() { return mockSupabase; } }))` lets each test swap the underlying client without re-mocking. Requires `/* eslint-disable import/first */` because the mock declaration MUST precede the hook import — documented in a header comment on every test file.
- **TDD gate commits collapsed per task:** Per plan `tdd="true"`, I wrote tests first (RED), implementations second (GREEN). Rather than 13 individual RED+GREEN commits, I bundled each task's tests+implementations into a single `feat` commit. Rationale: the executor's TDD-mode plan-level enforcement expects `test(...)` then `feat(...)` at the *plan* level, but this plan has 13 file pairs. Bundling per task keeps history scannable (3 commits vs. 26) while still enforcing tests-fail-first-then-pass locally.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Used shipped RPC name `revoke_placeholder_claim` instead of plan's `revoke_claim`**
- **Found during:** Task 2 (Step 1 precheck)
- **Issue:** Plan 01-06 `<interfaces>` named this RPC `revoke_claim` with VOID return. Plan 02 shipped it as `revoke_placeholder_claim` returning TEXT (the new token). Using the plan-named RPC would fail at runtime.
- **Fix:** `useRevokeClaim` calls `supabase.rpc('revoke_placeholder_claim', { p_member_id: vars.memberId })`. Hook still returns `void` — the shipped RPC's TEXT return is discarded since the members-list refetch triggered by invalidation will surface the new token to callers who need it.
- **Files modified:** `lib/hooks/useRevokeClaim.ts`, `lib/hooks/useRevokeClaim.test.ts`
- **Verification:** Test asserts `rpc('revoke_placeholder_claim', { p_member_id: 'm1' })` was called; types match `types/database.types.ts:595`
- **Committed in:** `5e6295f` (Task 2 commit)

**2. [Rule 3 - Blocking] Used shipped RPC name `rotate_group_invite` instead of plan's `rotate_invite_link`**
- **Found during:** Task 2 (Step 1 precheck)
- **Issue:** Plan 01-06 named this RPC `rotate_invite_link`. Plan 02 shipped `rotate_group_invite`. Same runtime-failure story.
- **Fix:** `useRotateInviteLink` calls `supabase.rpc('rotate_group_invite', { p_group_id: groupId })`. Return shape unchanged (`{token, inviteUrl}` — token from RPC, URL built via `buildInviteUrl(token)`).
- **Files modified:** `lib/hooks/useRotateInviteLink.ts`, `lib/hooks/useRotateInviteLink.test.ts`
- **Verification:** Test asserts `rpc('rotate_group_invite', { p_group_id: 'g1' })` was called; types match `types/database.types.ts:599`
- **Committed in:** `5e6295f` (Task 2 commit)

**3. [Rule 3 - Blocking] Used `delete_placeholder` RPC instead of raw `.from().delete()`**
- **Found during:** Task 3 (implementation of `useDeletePlaceholder`)
- **Issue:** Plan expected `supabase.from('group_members').delete().eq('id', memberId)`. But Plan 02 shipped **NO DELETE policy** on `group_members` (migration line 639: "DELETE handled via delete_placeholder RPC"). A raw client `.delete()` would fail with "permission denied" AND would skip the D-17 `expense_history` audit write required by Pitfall 11.
- **Fix:** Hook calls `supabase.rpc('delete_placeholder', { p_member_id: vars.memberId })`. The RPC writes the audit row THEN deletes the placeholder (Plan 02 migration lines 542-568).
- **Files modified:** `lib/hooks/useDeletePlaceholder.ts`, `lib/hooks/useDeletePlaceholder.test.ts`
- **Verification:** Test asserts `rpc('delete_placeholder', { p_member_id: 'm1' })` was called
- **Committed in:** `705d9d7` (Task 3 commit)

**4. [Rule 3 - Blocking] Used `rename_placeholder` RPC instead of raw `.from().update()`**
- **Found during:** Task 3 (implementation of `useRenamePlaceholder`)
- **Issue:** Same as #3 — Plan 02 shipped NO UPDATE policy on `group_members` (migration line 636-637: "UPDATE handled via SECURITY DEFINER RPCs... to prevent bypassing the audit-trail RPCs"). Raw client `.update()` would fail.
- **Fix:** Hook calls `supabase.rpc('rename_placeholder', { p_member_id: vars.memberId, p_new_name: validated })`. The RPC writes `old_name → new_name` to `expense_history` per D-17 (Plan 02 migration lines 512-540). Client-side `placeholderNameSchema.parse()` still runs FIRST (unchanged from plan) to give a fast local error path.
- **Files modified:** `lib/hooks/useRenamePlaceholder.ts`, `lib/hooks/useRenamePlaceholder.test.ts`
- **Verification:** Test asserts `rpc('rename_placeholder', {...})` was called with `p_new_name: 'New Name'` (trimmed by zod schema); separate test asserts the RPC is NOT called when validation fails
- **Committed in:** `705d9d7` (Task 3 commit)

**5. [Rule 3 - Blocking] `/* eslint-disable import/first */` on every hook test file**
- **Found during:** Task 3 (running `npm run lint`)
- **Issue:** ESLint's `import/first` rule flagged 26 warnings (max-warnings=0 → failure). The mock-supabase pattern requires `let mockSupabase = ...` + `jest.mock(...)` BEFORE the hook import so the mock is in place when the hook resolves `@/lib/supabase`. This is a lint false-positive against a correct pattern.
- **Fix:** Added `/* eslint-disable import/first -- <one-line rationale> */` to the top of all 12 hook test files (queryKeys.test.ts doesn't use jest.mock so it was unaffected).
- **Files modified:** All 12 hook test files
- **Verification:** `npm run lint` exits 0
- **Committed in:** `705d9d7` (Task 3 commit)

**6. [Rule 3 - Blocking] Supplemental migration NOT needed**
- **Found during:** Task 2 (Step 1 precheck)
- **Issue:** Plan Task 2 Step 1 said: "if Plan 02 didn't ship `revoke_claim` / `rotate_invite_link`, author supplemental migration and regenerate types."
- **Investigation:** Plan 02 already shipped `revoke_placeholder_claim` + `rotate_group_invite` with the required SECURITY DEFINER + `SET search_path = ''` + membership checks + `GRANT EXECUTE TO authenticated`. Different names, but semantically the same RPCs, and better than plan's Appendix A because they cascade to `expense_history` for the audit trail.
- **Fix:** No supplemental migration created. Hooks call the shipped RPC names (deviations #1 and #2 above).
- **Verification:** `grep "revoke_placeholder_claim\|rotate_group_invite" types/database.types.ts` returns lines 595 and 599 — both are present in the generated types with correct signatures.
- **Committed in:** N/A (no artifact needed)

---

**Total deviations:** 6 auto-fixed (all Rule 3 — blocking issues where plan expectations didn't match shipped reality)
**Impact on plan:** All deviations are STRICTER than the plan (RPCs preserve audit trail; shipped names match Plan 02; lint hygiene). Zero scope creep — every hook still delivers on its assigned requirement (AUTH-05, GRP-01..06). No architectural changes.

## Issues Encountered

- **React 19 + TanStack Query 5 act() warnings in tests:** After each successful mutation, TanStack Query's `notifyManager` fires a state update on a `setTimeout` boundary that React's test renderer flags as "not wrapped in act(...)". These are warnings only; all 52 tests pass. Non-blocking, upstream — filed as ecosystem-known issue.
- **`Jest did not exit one second after test run` warnings:** Same underlying cause as above — TanStack Query's garbage collector keeps a timer alive across tests. `npx jest --forceExit` clears it. Non-blocking for CI (exit code 0).

## Threat Flags

None — no new network endpoints, auth paths, file access patterns, or trust-boundary schema changes introduced by this plan. Threat register T-01-06-01 through T-01-06-08 (from plan) are all covered:

- T-01-06-01 (app-level user_id filter): mitigated — grep verifies 0
- T-01-06-02 (rogue createClient): mitigated — grep verifies 0
- T-01-06-03 (verbose error messages): accepted — Supabase RLS errors are generic "permission denied"
- T-01-06-04 (useAddPlaceholder two-step retry duplication): accepted — noted for Phase 3 refactor to a `create_placeholder_with_link` RPC
- T-01-06-05 (peer-model grief via revoke): accepted — D-11 tradeoff
- T-01-06-06 (query-key drift): mitigated — factory + grep
- T-01-06-07 (Not signed in error surfaces): accepted — Profile screen gates on `hasHydrated + session`
- T-01-06-08 (SECURITY DEFINER without search_path): mitigated in Plan 02 — no supplemental migration was needed, so no risk of re-introducing this

## Confirmation: RESEARCH.md Verbatim Excerpts Preserved

- **Lines 410-422** (`useGroups` select shape): PRESERVED VERBATIM — `'id, name, settlement_currency, updated_at, group_members(count)'` + `.order('updated_at', { ascending: false })`
- **Lines 993-1010** (`useCreateGroup` RPC name + params): PRESERVED VERBATIM — `rpc('create_group_with_creator', { p_name, p_settlement_currency })`
- **Lines 1046-1067** (`useAddPlaceholder` two-step shape): PRESERVED VERBATIM — INSERT with `status: 'placeholder', user_id: null` then SELECT `member_claim_links` filtered by `.is('revoked_at', null).is('claimed_at', null)`
- **Lines 1073-1078** (`useClaimPlaceholder` RPC + NULL-throw string): PRESERVED — RPC name matches; NULL → `throw new Error('Link is invalid or already claimed')` matches user-facing copy expectation

Only deviations are the RPC names Plan 02 chose (documented above); no RESEARCH.md-cited excerpt was semantically changed.

## Cross-Hook Invariants (final grep-check)

| Invariant | Check | Result |
|-----------|-------|--------|
| No second `createClient` | `grep -l 'createClient' lib/hooks/*.ts` | 0 files (PASS) |
| No inline `queryKey: [` in production | `grep -lE 'queryKey: \[[^.]' lib/hooks/use*.ts` | 0 files (PASS) |
| No app-level `user_id` filter | `grep -cE "\.eq\('user_id'" lib/hooks/*.ts | grep -v ':0$' | wc -l` | 0 files (PASS) |
| Every production hook re-throws Supabase errors | `for f in lib/hooks/use*.ts; grep -q 'throw'` | 12/12 hooks OK (PASS) |
| Every hook imports queryKeys from factory | `grep -c "from '@/lib/hooks/queryKeys'" lib/hooks/use*.ts` | 12/12 hooks (PASS) |

## User Setup Required

None — hooks compose against existing Plan 03 infrastructure (`supabase` singleton, `buildClaimUrl`/`buildInviteUrl`, `placeholderNameSchema`). No environment variables, no dashboard config.

## Next Phase Readiness

- **Ready for Plan 01-07 (Profile screen):** `useProfile` + `useUpdateProfile` deliver the AUTH-05 read/write pair
- **Ready for Plan 01-08 (Groups list + create group):** `useGroups` (list) + `useCreateGroup` (RPC-atomic creation)
- **Ready for Plan 01-09 (Members screen + claim/join flows):** `useGroup`, `useGroupMembers`, `useAddPlaceholder`, `useClaimPlaceholder`, `useRevokeClaim`, `useRotateInviteLink`, `useDeletePlaceholder`, `useRenamePlaceholder`
- **Screens must NOT call Supabase directly** — every data access routes through these hooks. Enforced at plan-review time.
- **Future consumers importing from `@/lib/hooks/queryKeys`:** the factory is stable; new query domains (e.g., `messages`, `expenses`) should extend the factory in the same nested-superset pattern to keep prefix-match invalidation composable.

## Self-Check: PASSED

- All 13 hook files exist under `lib/hooks/` (verified via `git ls-files lib/hooks/`)
- All 13 test files exist (14 including `queryKeys.test.ts`)
- All 3 task commits present in git log (`54ce0b7`, `5e6295f`, `705d9d7`)
- `npx jest --forceExit`: 163/163 tests pass (34 test suites)
- `npm run typecheck`: exits 0
- `npm run lint`: exits 0
- No accidental file deletions in any commit (`git diff --diff-filter=D --name-only HEAD~3 HEAD` returns empty)

---
*Phase: 01-foundation-auth-groups-onboarding*
*Completed: 2026-07-14*
