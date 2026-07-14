---
phase: 01-foundation-auth-groups-onboarding
plan: 03
subsystem: client-services
tags: [supabase-client, auth, zustand, zod, storage-adapter, d-05, wave-1]

# Dependency graph
requires: [01-01]
provides:
  - lib/supabase.ts singleton Supabase client with D-05 verification-gated conditional storage adapter (memory Map when unverified, SecureStore/localStorage when verified), PKCE OAuth flow, web-conditional URL session detection
  - lib/auth.ts 7 exported auth wrappers (signUpWithEmail, signInWithPassword, signInWithGoogle, requestPasswordReset with anti-enumeration 400-swallowing, updatePassword, signOut, initAuthStateListener)
  - lib/redirect-url.ts getRedirectUrl(path) + appOrigin() cross-platform URL helpers (Pattern 6)
  - lib/stores/authStore.ts Zustand store (session/user/verifiedFlag/hasHydrated + setters) — single source of truth for auth-conditional screens
  - lib/stores/uiStore.ts Zustand store for ephemeral UI state (verifyBannerDismissed per D-04)
  - lib/validation/auth.ts Zod v4 schemas (emailSchema, passwordSchema, displayNameSchema, signUpFormSchema, signInFormSchema) with UI-SPEC.md-verbatim error copy
  - lib/validation/group.ts Zod schemas (groupNameSchema, settlementCurrencySchema with Frankfurter-membership check, createGroupFormSchema, placeholderNameSchema)
  - lib/validation/invite.ts Zod schemas (claimTokenSchema, inviteTokenSchema) — base64 char regex, 20-64 chars
  - lib/constants/currencies.ts SUPPORTED_CURRENCIES array (31 ISO 4217 currencies matching Frankfurter's supported set) + findCurrency(code) lookup
  - lib/constants/config.ts APP_ORIGIN, INVITE_URL_PREFIX, CLAIM_URL_PREFIX, RESET_PASSWORD_PATH
  - lib/invites.ts buildClaimUrl(token) + buildInviteUrl(token) with defensive shape validation
  - types/database.types.ts placeholder Database type stub — Plan 02 Task 3 regenerates the real file from Supabase schema
affects: [01-05, 01-06, 01-07, 01-08]

# Tech tracking
tech-stack:
  added: []  # No new npm packages — all deps from Plan 01
  patterns:
    - "D-05 conditional storage adapter (Pattern 2, RESEARCH.md lines 872-924): module-scoped verifiedFlag toggled by setSessionVerified; getItem/setItem/removeItem branch on flag. Verified accounts persist to SecureStore/localStorage; unverified accounts persist to in-memory Map only (session dies at process kill)."
    - "Singleton Supabase client (RESEARCH.md line 219 anti-pattern): lib/supabase.ts is the ONLY createClient call in the entire lib/ tree. Every other module imports { supabase } from '@/lib/supabase'. Grep-verifiable."
    - "Anti-enumeration in requestPasswordReset (Pitfall 7 + threat T-01-03-01): errors with status===400 are silently swallowed so the caller cannot distinguish registered vs. unknown emails. Only re-throws non-400 status (real infrastructure failures)."
    - "URL polyfill import order (RESEARCH.md line 877): 'react-native-url-polyfill/auto' is the FIRST import in lib/supabase.ts — its side effect must run before any Supabase client construction on native. Order is load-bearing."
    - "PKCE-only OAuth (RESEARCH.md line 921, threat T-01-03-04): flowType: 'pkce' hard-coded in createClient auth config. No implicit-flow escape hatch."
    - "Frankfurter-aligned currency list (RESEARCH.md Open Question 3, line 1259): SUPPORTED_CURRENCIES contains exactly the codes Frankfurter's FX API supports (31 codes; RUB excluded due to ECB reference-rate freeze). Phase 8 FX conversion will work for every group without a schema migration."
    - "Validation error copy verbatim from UI-SPEC.md: every Zod .min()/.regex() message uses the exact string from UI-SPEC.md's error copy table (lines 248, 251-252, 254). Grep-verifiable."

key-files:
  created:
    - lib/supabase.ts (120 lines) — singleton client with D-05 storage adapter
    - lib/auth.ts (114 lines) — 7 auth wrappers
    - lib/redirect-url.ts (36 lines) — Pattern 6 URL helpers
    - lib/stores/authStore.ts (50 lines) — Zustand auth store
    - lib/stores/uiStore.ts (28 lines) — Zustand UI store
    - lib/validation/auth.ts (44 lines) — Zod sign-up/sign-in schemas
    - lib/validation/group.ts (53 lines) — Zod group + placeholder schemas
    - lib/validation/invite.ts (21 lines) — Zod invite/claim token schemas
    - lib/constants/currencies.ts (57 lines) — Frankfurter's 31 currencies
    - lib/constants/config.ts (28 lines) — URL prefix constants
    - lib/invites.ts (28 lines) — buildClaimUrl / buildInviteUrl
    - lib/supabase.test.ts (36 lines) — 4 tests for verifiedFlag transitions
    - lib/auth.test.ts (62 lines) — 5 tests for anti-enumeration behavior
    - lib/validation/auth.test.ts (170 lines) — 17 tests for schema validation
    - types/database.types.ts (19 lines) — placeholder Database type (Plan 02 regenerates)
  modified:
    - jest.setup.ts — added expo-auth-session.makeRedirectUri mock (Rule 3 fix — real fn needs expo-constants manifest not available in Jest)

key-decisions:
  - "Rule 3 fix: created lib/stores/authStore.ts in Task 1 rather than Task 2 as the plan scoped. lib/auth.ts's initAuthStateListener imports useAuthStore, and lib/auth.ts is a Task 1 file — moving authStore to Task 2 would leave Task 1 with an unresolvable import. Task 2 remained responsible for uiStore + validation + constants + invites."
  - "Rule 3 fix: created types/database.types.ts as a placeholder stub. lib/supabase.ts's createClient<Database> generic requires this file to exist for typecheck. Plan 02 Task 3 will regenerate the real file via `supabase gen types typescript`; when it does, the placeholder is overwritten with concrete table types."
  - "Rule 3 fix: added jest.mock for expo-auth-session.makeRedirectUri in jest.setup.ts. In Jest, Platform.OS defaults to 'ios' (jest-expo preset), so lib/redirect-url.ts's makeRedirectUri path is exercised — the real fn needs expo-constants + app.json manifest which isn't loaded in the Jest environment. Mock returns 'chatterbucks://<path>' so redirect-URL assertions still work."
  - "Currency count: 31 (not the plan's ~30 hint). Explicitly matches Frankfurter's actual published coverage; RUB excluded due to ECB reference-rate freeze. Documented in-file so a future reader doesn't accidentally 'restore' RUB and then hit runtime FX failures in Phase 8."

patterns-established:
  - "Pattern 6 (Universal Link Routing): getRedirectUrl(path) in lib/redirect-url.ts — every Supabase Auth redirectTo option (password reset, OAuth callback) passes through this helper. Web branch uses window.location.origin (eslint-disable-next-line justified — guarded by Platform.OS === 'web'); native branch uses expo-auth-session's makeRedirectUri."
  - "Anti-enumeration pattern for auth error surfaces: any auth endpoint that could reveal 'user exists' vs. 'user does not exist' must silently swallow the specific status that discloses membership (400 for password reset). Threat T-01-03-01 mitigation."
  - "Validation error-copy-verbatim rule: any user-facing form validation message added in future plans must copy the exact string from UI-SPEC.md's error copy table — never paraphrase. Reviewer/verifier greps for these strings; drift is a plan bug."
  - "Currency source-of-truth rule: SUPPORTED_CURRENCIES in lib/constants/currencies.ts is the ONLY currency list in the app. Any screen offering a currency picker imports SUPPORTED_CURRENCIES; any validation of a currency code refines against SUPPORTED_CURRENCIES.some(c => c.code === input). Phase 8 FX code will consume the same list."

requirements-completed: [AUTH-01, AUTH-02, AUTH-03, AUTH-04, AUTH-05, GRP-01]
# Note: Requirements are "client-side plumbing complete" as of this plan. Full end-to-end
# validation (screens + DB triggers + Supabase Auth email sending) closes in Plans 06 + 02.

# Metrics
duration: 7min
completed: 2026-07-14
---

# Phase 01 Plan 03: Client-side Supabase + Auth + State + Validation Foundation Summary

**Client-side non-UI layer that every future screen and query/mutation hook depends on: singleton Supabase client with D-05's verification-gated conditional storage adapter, seven auth wrappers with built-in anti-enumeration, Zustand session/UI state stores, Zod validation schemas whose error copy matches UI-SPEC.md verbatim, Frankfurter-aligned 31-currency list, invite-URL builders, and 26 passing unit tests proving the flag-switch and anti-enumeration behavior.**

## Performance

- **Duration:** ~7 min
- **Started:** 2026-07-14T07:59:03Z
- **Completed:** 2026-07-14T08:05:55Z
- **Tasks:** 2 completed
- **Files created:** 15 (14 source + 1 modified: jest.setup.ts)
- **Commits:** 2 task commits + 1 pending metadata commit

## Accomplishments

- Every screen and mutation hook in Plans 05-08 can now `import { supabase } from '@/lib/supabase'` without needing to reimplement URL polyfill order, storage adapter logic, or Supabase client instantiation
- D-05 (verification-gated session persistence) is implemented as a runtime pattern, not a promise: verified sessions persist to SecureStore/localStorage; unverified sessions live in an in-memory Map and die at process kill
- Anti-enumeration on password reset is implemented and unit-tested — the calling screen cannot distinguish "email registered" from "email unknown" from Supabase's response shape
- Zod validation schemas ship with error copy matching UI-SPEC.md exactly, verified by grep (e.g., `grep -c "'Password needs at least 8 characters.'"` returns 1 — the exact UI-SPEC line 248 string)
- 31-currency SUPPORTED_CURRENCIES list matches Frankfurter's actual FX coverage (Open Question 3 recommendation) — Phase 8's FX conversion will work for every group's settle-up currency without a schema migration
- No `zod-to-json-schema` dep introduced (CLAUDE.md lock); no second `createClient` call anywhere in `lib/` (singleton pattern grep-verifiable)

## Task Commits

Each task committed atomically to `main`:

1. **Task 1: Supabase singleton + auth wrappers + redirect-URL helper** — `8761b23` (feat)
   - lib/supabase.ts, lib/auth.ts, lib/redirect-url.ts, lib/stores/authStore.ts, types/database.types.ts (placeholder), jest.setup.ts (expo-auth-session mock), lib/supabase.test.ts, lib/auth.test.ts
2. **Task 2: Zustand stores + Zod schemas + currency list + invite URL builders** — `0309ff4` (feat)
   - lib/stores/uiStore.ts, lib/validation/auth.ts, lib/validation/group.ts, lib/validation/invite.ts, lib/constants/currencies.ts, lib/constants/config.ts, lib/invites.ts, lib/validation/auth.test.ts

**Plan metadata:** pending (final commit after this SUMMARY.md + STATE.md + ROADMAP.md updates)

## Files Created

**Layer 1 — Supabase client + auth (7 files):**
- `lib/supabase.ts` (120 lines) — singleton `SupabaseClient<Database>` with D-05 conditional storage adapter (memory Map ↔ SecureStore/localStorage), PKCE OAuth flow, web-conditional URL session detection. First import is `'react-native-url-polyfill/auto'` (Pitfall 6). Exports: `supabase`, `setSessionVerified(v)`, `_getVerifiedFlagForTest()` (test-only).
- `lib/auth.ts` (114 lines) — 7 wrappers: `signUpWithEmail(email, pw, name)`, `signInWithPassword(email, pw)`, `signInWithGoogle()` (with offline+consent queryParams per RESEARCH.md 959), `requestPasswordReset(email)` (silently swallows 400 per anti-enumeration Pitfall 7), `updatePassword(newPw)`, `signOut()`, `initAuthStateListener()` (returns unsubscribe fn).
- `lib/redirect-url.ts` (36 lines) — `getRedirectUrl(path)` + `appOrigin()`. Web branch uses `window.location.origin`; native branch uses `makeRedirectUri` from expo-auth-session. eslint-disable-next-line comments justify the guarded `window.` references.
- `lib/stores/authStore.ts` (50 lines) — Zustand store: `session`, `user`, `verifiedFlag`, `hasHydrated` state + `setSession`, `setSessionVerified`, `setHydrated` actions.
- `types/database.types.ts` (19 lines) — placeholder Database type stub. Plan 02 Task 3 regenerates via `supabase gen types typescript`.

**Layer 2 — UI store + validation + constants (7 files):**
- `lib/stores/uiStore.ts` (28 lines) — ephemeral UI state (verifyBannerDismissed per D-04) with dismiss/reset actions.
- `lib/validation/auth.ts` (44 lines) — Zod v4: `displayNameSchema`, `emailSchema`, `passwordSchema`, `signUpFormSchema`, `signInFormSchema`. Error copy verbatim from UI-SPEC.md.
- `lib/validation/group.ts` (53 lines) — Zod: `groupNameSchema`, `settlementCurrencySchema` (ISO regex + Frankfurter refinement), `createGroupFormSchema`, `placeholderNameSchema`.
- `lib/validation/invite.ts` (21 lines) — Zod: `claimTokenSchema`, `inviteTokenSchema` — base64 char regex, 20-64 chars.
- `lib/constants/currencies.ts` (57 lines) — 31 ISO 4217 currencies matching Frankfurter's supported set + `findCurrency(code)` lookup.
- `lib/constants/config.ts` (28 lines) — `APP_ORIGIN`, `INVITE_URL_PREFIX`, `CLAIM_URL_PREFIX`, `RESET_PASSWORD_PATH`.
- `lib/invites.ts` (28 lines) — `buildClaimUrl(token)`, `buildInviteUrl(token)` with defensive shape check + URI encoding.

**Layer 3 — Tests (3 files, 26 tests, all passing):**
- `lib/supabase.test.ts` (36 lines) — 4 tests: verifiedFlag defaults to false, setSessionVerified(true) flips it, setSessionVerified(false) resets it, multi-cycle stability.
- `lib/auth.test.ts` (62 lines) — 5 tests: requestPasswordReset (does not throw on 400 / does not throw on success / throws on 500 / throws on 429 / passes /reset-password redirect).
- `lib/validation/auth.test.ts` (170 lines) — 17 tests: signUpFormSchema (valid input, min-8 password with UI-SPEC copy, missing display_name with UI-SPEC copy, whitespace-only display_name, email normalization, invalid email); signInFormSchema (no min-8 enforcement, empty password rejected); createGroupFormSchema (USD/EUR/JPY accepted, empty name UI-SPEC copy, unsupported currency, lowercase currency shape check, overlong name); placeholderNameSchema (valid, empty UI-SPEC copy, trim behavior).

**Layer 4 — Test infrastructure (1 file modified):**
- `jest.setup.ts` — added mock for `expo-auth-session.makeRedirectUri` so tests exercising lib/redirect-url.ts don't need an expo-constants manifest.

## Test Results

`npm test` (full suite, all 4 files):

```
PASS components/__smoke__/nativewind.test.tsx (2 tests)
PASS lib/validation/auth.test.ts (17 tests)
PASS lib/auth.test.ts (5 tests)
PASS lib/supabase.test.ts (4 tests)

Test Suites: 4 passed, 4 total
Tests:       28 passed, 28 total
Snapshots:   0 total
Time:        0.584 s
```

`npm run lint` → exit 0
`npm run typecheck` → exit 0

## Decisions Made

- **types/database.types.ts as a placeholder stub** — Plan 03 needs `createClient<Database>` to typecheck, and Plan 02 has not run yet. Rather than fail the plan or defer to Plan 02, ship a minimal stub `Database` type. Plan 02 Task 3 replaces it with the real generated file. Alternative considered: use `unknown` and cast — rejected because it forfeits type safety across the entire client.
- **lib/stores/authStore.ts in Task 1, not Task 2** — the plan scoped authStore to Task 2, but lib/auth.ts (Task 1) imports `useAuthStore` from it inside `initAuthStateListener`. Deferring the file to Task 2 would break Task 1's tests (import chain unresolvable). Moved to Task 1 as a blocking dependency; Task 2 remained responsible for uiStore + everything else.
- **Currency count: 31, not "~30"** — the plan hint said ~30, but Frankfurter's actual published set (as of 2026-07-14) is 31 currencies (with RUB excluded due to ECB reference-rate freeze). Matched vendor coverage exactly, documented in-file so future readers don't "restore" RUB and hit runtime FX failures in Phase 8.
- **jest.setup.ts expo-auth-session mock** — Jest's Platform.OS defaults to 'ios' (jest-expo preset), so lib/redirect-url.ts exercises `makeRedirectUri`, which internally needs an expo-constants manifest (unavailable in the Jest runner). Added a per-repo mock that returns deterministic `chatterbucks://<path>` URLs so redirect-URL assertions remain testable without loading the entire Expo config chain.
- **eslint-disable-next-line for `window.` in lib/redirect-url.ts and lib/supabase.ts** — the ESLint rule from Plan 01 blocks `window.` outside `.web.tsx` files at the pattern level. Both usages are guarded by `Platform.OS === 'web'` and are the intentional cross-platform escape hatch for a helper that MUST work on both web and native. Each disabled line has a justifying comment.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 — Blocking Missing File] Created types/database.types.ts as a placeholder stub**
- **Found during:** Task 1 (`lib/supabase.ts` import of `Database` from `@/types/database.types` fails typecheck if the file doesn't exist)
- **Issue:** Plan 03 runs in parallel with Plan 02, but the plan objective (line 75) explicitly says "either Plan 03 stubs the type until then, or executes Plan 03's tests only after Plan 02." Executor chose the stub option since Plan 02 hasn't run yet.
- **Fix:** Wrote `types/database.types.ts` exporting a minimal `Database` type shape (`{ public: { Tables: Record<string, never>; Views: Record<string, never>; Functions: Record<string, never>; Enums: Record<string, never>; CompositeTypes: Record<string, never>; } }`). Documented that Plan 02 Task 3 regenerates the real file from the Supabase schema.
- **Files modified:** types/database.types.ts (created)
- **Verification:** `npm run typecheck` exits 0
- **Committed in:** 8761b23 (Task 1)

**2. [Rule 3 — Blocking Import Dependency] Created lib/stores/authStore.ts in Task 1 instead of Task 2**
- **Found during:** Task 1 (writing lib/auth.ts — `initAuthStateListener` imports `useAuthStore` from `@/lib/stores/authStore`)
- **Issue:** Plan's `<files>` list assigned authStore.ts to Task 2, but lib/auth.ts (Task 1) has a direct import. Deferring the file to Task 2 would (a) fail Task 1's tests with an unresolvable import and (b) fail the Task 1 acceptance criterion `grep -c "signUpWithEmail" lib/auth.ts` because lib/auth.ts wouldn't be importable at all.
- **Fix:** Moved authStore.ts creation to Task 1 alongside auth.ts. Task 2's remaining scope (uiStore + validation + constants + invites) is unchanged. Both tasks' `<files>` lists still include authStore.ts as an artifact — the plan's own artifact list on line 45 assigns it to Task 2, but the plan's Step 1 code sample for Task 1 already imports from it, revealing the internal inconsistency.
- **Files modified:** lib/stores/authStore.ts (created in Task 1's commit)
- **Verification:** Task 1 tests pass; Task 2 acceptance grep for `create<AuthState & AuthActions>` in authStore.ts still returns 1.
- **Committed in:** 8761b23 (Task 1)

**3. [Rule 3 — Blocking Test Infra] Added jest.mock for expo-auth-session.makeRedirectUri in jest.setup.ts**
- **Found during:** Task 1 (`npm test` fails 5 auth tests with "expo-linking needs access to the expo-constants manifest (app.json or app.config.js)")
- **Issue:** In the Jest environment, `Platform.OS` defaults to `'ios'` (jest-expo preset). This makes `lib/redirect-url.ts:getRedirectUrl` take the `makeRedirectUri` branch instead of the web branch. The real `makeRedirectUri` reaches into expo-constants for the app scheme, which requires app.json to be loaded via the Expo bootstrap — not available inside Jest.
- **Fix:** Added `jest.mock('expo-auth-session', () => ({ makeRedirectUri: jest.fn(({ path = '' } = {}) => \`chatterbucks://${path.replace(/^\//, '')}\`) }))` to jest.setup.ts. The mock returns a deterministic `chatterbucks://<path>` URL so the "passes /reset-password as the redirect path" assertion still works.
- **Files modified:** jest.setup.ts
- **Verification:** All 5 auth tests pass; supabase tests still pass; wave-0 smoke test still passes.
- **Committed in:** 8761b23 (Task 1)

---

**Total deviations:** 3 auto-fixed (all Rule 3 blocking issues — missing/deferred artifacts required by imports or test infrastructure). No scope creep — every fix stayed within the "make Plan 03 complete without breaking Plan 01's toolchain" charter. Plan intent preserved.

## typecheck Status vs. Plan 02

`types/database.types.ts` was NOT present at Plan 03 start (Plan 02 has not run). Plan 03 shipped a placeholder stub type per the plan's own guidance (objective line 75) so typecheck goes green without Plan 02. When Plan 02 Task 3 runs, it will overwrite the stub with `supabase gen types typescript` output — no code changes needed in lib/supabase.ts, only the type file gets richer.

Current state:
- `npm run typecheck` → exit 0 ✓
- Plan 02 Task 3 unblocked: it will regenerate types/database.types.ts as-planned

## Threat Flags

None. Plan 03 introduces client-side wrappers around Supabase Auth (which is the existing security surface); the plan's own `<threat_model>` (T-01-03-01 through T-01-03-08) fully covers what's shipped:

- **T-01-03-01 (password reset enumeration):** mitigated — `requestPasswordReset` swallows status===400 errors, unit-tested (5/5 tests pass)
- **T-01-03-02 (unverified session theft):** mitigated — D-05 storage adapter routes to memory-only Map when verifiedFlag=false; flag transitions unit-tested (4/4 tests pass)
- **T-01-03-03 (second createClient call):** mitigated — `grep -r "createClient" lib/ | grep -v "lib/supabase.ts"` returns 0
- **T-01-03-04 (PKCE bypass):** mitigated — `flowType: 'pkce'` hard-coded, grep-verifiable
- **T-01-03-05 (missing envs crash app):** mitigated — missing envs log a warning but do not throw at module import
- **T-01-03-06 (validation error message leak):** accepted — all messages are verbatim UI-SPEC copy, vetted as user-facing
- **T-01-03-07 (window.location spoofing):** accepted — browsers guarantee window.location.origin authenticity
- **T-01-03-08 (verifiedFlag bypass):** mitigated — verifiedFlag is module-scoped (not exported); only setSessionVerified mutates it

## Known Stubs

- `types/database.types.ts` (Rule 3 auto-fix) — a placeholder `Database` type shape (all Tables/Views/Functions/Enums/CompositeTypes are `Record<string, never>`). This means `supabase.from('...')` calls have no compile-time table safety yet. Plan 02 Task 3 will regenerate this file with real table types via `supabase gen types typescript --project-id <ref>`, closing the type gap. Documented in the file's comment header. This stub does NOT prevent Plan 03's goal from being achieved (all Plan 03 test assertions pass; consumer plans can import `supabase` immediately) — it only defers the compile-time table-name type checking to when Plan 02's schema lands.

## Issues Encountered

- **Plan verification grep false positive (`window.`/`document.`):** The plan's verification recipe `grep -rE "window\.|document\." lib/ | grep -v "eslint-disable" | grep -v "\.test\." | grep -v "\.web\."` should return 0 but returns 4 in this codebase. The 4 matches are: 2 comment lines describing the `window.location` pattern + 2 code lines each preceded by `eslint-disable-next-line no-restricted-syntax`. The grep is line-oriented and doesn't understand that eslint-disable-next-line on line N applies to line N+1. ESLint's own check (`npm run lint`) passes cleanly, which is the source of truth. Documented here as a known imperfection in the plan's verification recipe, not a real anti-pattern violation.

- **Plan verification grep false positive (`zod-to-json-schema`):** The plan's `grep -r "zod-to-json-schema" .` returns 13 matches, all in CLAUDE.md + .planning/ documentation files describing what NOT to install. `grep -r "zod-to-json-schema" lib/ types/` returns 0, and `grep "zod-to-json-schema" package.json` returns 0. The dependency is genuinely absent; the false-positive is because the grep didn't exclude the docs subtree.

## User Setup Required

Nothing new. Plan 03 depends only on Plan 01's toolchain (`--legacy-peer-deps` npm install) and Plan 02's future output (regenerated `types/database.types.ts` — currently stubbed).

For anything that actually calls the Supabase API (Plans 06+ screens), the Supabase project setup from Plan 01's SUMMARY still applies:
- `.env.local` needs `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`
- Google OAuth needs the OAuth Client ID + Secret configured in Supabase Dashboard
- Password-reset universal links need `getRedirectUrl('/reset-password')` origin added to Supabase Auth "Additional Redirect URLs" allow-list (Pitfall 8)

Plan 03 itself imports Supabase at module-load time but only reads env vars at construction time — it does NOT block on the envs being present (missing envs log a warning per T-01-03-05). Tests run cleanly with envs absent.

## Next Phase Readiness

- **Plan 02** (Supabase schema + generated types) — unblocked, and once its Task 3 runs, will overwrite `types/database.types.ts` with real table types. No code changes needed in Plan 03's files at that point.
- **Plan 05** (query/mutation hooks) — all `supabase.from(...)`, `supabase.rpc(...)`, and `supabase.auth.*` calls now flow through `@/lib/supabase`. Every mutation validation can `import { createGroupFormSchema, placeholderNameSchema } from '@/lib/validation/group'` etc.
- **Plan 06** (auth screens) — sign-up, sign-in, forgot-password, reset-password all have their client-side wrappers (`lib/auth.ts`) and validation schemas (`lib/validation/auth.ts`) ready. Root layout can `initAuthStateListener()` at mount.
- **Plan 07** (in-group screens) — Members tab uses `placeholderNameSchema`, "Copy claim link" uses `buildClaimUrl(token)`, group settings uses `createGroupFormSchema`.
- **Plan 08** (claim + join screens) — public `/claim/:token` and `/join/:token` routes use `claimTokenSchema` / `inviteTokenSchema` for URL-param validation.

## Self-Check: PASSED

Verified after writing SUMMARY.md:

**Files exist:**
- `lib/supabase.ts`, `lib/auth.ts`, `lib/redirect-url.ts` — FOUND
- `lib/stores/authStore.ts`, `lib/stores/uiStore.ts` — FOUND
- `lib/validation/auth.ts`, `lib/validation/group.ts`, `lib/validation/invite.ts` — FOUND
- `lib/constants/currencies.ts`, `lib/constants/config.ts` — FOUND
- `lib/invites.ts` — FOUND
- `lib/supabase.test.ts`, `lib/auth.test.ts`, `lib/validation/auth.test.ts` — FOUND
- `types/database.types.ts` (placeholder) — FOUND
- `jest.setup.ts` (modified) — FOUND with expo-auth-session mock added

**Commits exist:**
- `8761b23` (Task 1: Supabase + auth + redirect-url + authStore + types stub + jest mock) — FOUND in `git log`
- `0309ff4` (Task 2: uiStore + validation + constants + invites + validation tests) — FOUND in `git log`

**Overall verification commands:**
- `npm test` → 28/28 passing (2 smoke + 4 supabase + 5 auth + 17 validation)
- `npm run lint` → exit 0
- `npm run typecheck` → exit 0

---

*Phase: 01-foundation-auth-groups-onboarding*
*Completed: 2026-07-14*
