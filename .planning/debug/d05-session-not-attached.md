---
slug: d05-session-not-attached
status: awaiting_user_verify
trigger: |
  Supabase session tokens never reach the Postgres server for authenticated RPC calls, so `auth.uid()` returns null inside SECURITY DEFINER functions. Repro on web at http://localhost:8081 with a fresh signup (email confirmation disabled on the Supabase project): sign in → land on Groups empty state → tap Create a group → fill name+currency → tap Create group → RPC POST `/rest/v1/rpc/create_group_with_creator` returns 400 with body `{"code":"P0001","details":null,"hint":null,"message":"Not signed in"}` (raised by the guard `IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'` at `supabase/migrations/20260714000000_phase1_foundation.sql:301`). Critical evidence: the failing request's Request Headers show `Authorization: Bearer sb_publishable_woA_l2LwYg2jMiVb5h8yfw_xI5wKvdm` — this is the anonymous publishable key from `.env.local`'s `EXPO_PUBLIC_SUPABASE_ANON_KEY`, NOT the user's session JWT (which would be an `eyJ…`-prefixed token). That means `supabase-js` has no session in its own in-memory state at RPC call time and is falling back to the anon key. The Groups list SELECT that ran earlier looked "successful" (HTTP 200, body `[]`) but that's indistinguishable from RLS silently returning zero rows for a null `auth.uid()` — so the "authenticated" behavior we thought we verified was actually anon-key-fallback. Suspected root cause is the D-05 conditional storage adapter at `lib/supabase.ts:47-80`. The adapter uses `verifiedFlag` (a module-scope boolean initialized to `false`) to switch between `memoryStore` (a `Map`) for unverified users and `localStorage`/`expo-secure-store` for verified users. The flag flips true only inside `initAuthStateListener` at `lib/auth.ts:109` via `setSessionVerified(session?.user?.email_confirmed_at != null)`. Race condition: when the user completes signInWithPassword, supabase-js calls `storage.setItem(session_key, session_data)` synchronously as part of the sign-in flow — but `onAuthStateChange` fires asynchronously (later tick), so `verifiedFlag` is still `false` at write time → session data lands in `memoryStore`. Then the flag flips true. Any subsequent `storage.getItem` call inspects `localStorage` (empty) instead of `memoryStore` (has it), so supabase-js's session-restore logic returns null. Even without a page reload, if supabase-js re-reads storage between requests (which some SDK versions do for session refresh), the session appears gone. On a page refresh the Map resets to empty and localStorage was never written to, so the user is effectively signed out on every hard reload — which explains why they had to sign in fresh again earlier in this UAT session. Additional smoking-gun signal I want the debugger to confirm: check the browser DevTools Application → Local Storage for any `sb-*-auth-token` key. If ABSENT, the D-05 write path never reached localStorage; if PRESENT with valid content, the read path is the bug. Either way the adapter is broken. Fix options for the session to consider (prefer approach A — the D-05 abstraction was over-engineered for a threat model that no longer justifies the fragility). A. Remove the conditional adapter entirely and always use localStorage/SecureStore. Delete `verifiedFlag`, `memoryStore`, `setSessionVerified`, and `_getVerifiedFlagForTest` from `lib/supabase.ts`. Rewrite `storage` as a straight passthrough to localStorage on web / SecureStore on native. Also delete the `setSessionVerified` call in `lib/auth.ts:109` since it will be a dead import. Update the corresponding test file (grep `verifiedFlag`, `_getVerifiedFlagForTest`, `setSessionVerified`) — remove or rewrite affected assertions. Preferred: this eliminates the class of bugs, matches Supabase's canonical setup, and the "unverified session in localStorage" threat is negligible since (i) tokens are HttpOnly-adjacent short-lived JWTs, (ii) local dev has email confirmation disabled anyway, and (iii) the app already trusts localStorage for other auth state. B. Keep D-05 but fix the race: modify `setSessionVerified` to atomically migrate any entries from `memoryStore` to the persistent backend when the flag flips false→true. Also modify `storage.getItem` to check BOTH stores in order (memory first, then persistent) regardless of flag state. C. Hybrid: keep memoryStore but ALWAYS write to persistent storage alongside memory (dual-write on setItem, read from either on getItem). Loses the "no persistent unverified session" guarantee. Verification plan: 1. After fix, hard-reload http://localhost:8081. Sign in with the Phase 2 UAT test account. On the Groups screen, DevTools Application → Local Storage should show a `sb-*-auth-token` entry with a JSON blob containing `access_token: "eyJ..."`. 2. Network tab: any subsequent Supabase REST request (e.g., the Groups SELECT that fires on mount) should have `Authorization: Bearer eyJ…` — NOT `Bearer sb_publishable_…`. 3. Tap Create a group → fill in name+currency → tap Create group → RPC succeeds (HTTP 200 with a UUID body), user lands on /groups/{id}/chat. 4. `npm run typecheck` = 0, `npm run lint` = 0, `npm test -- --silent` — updated for whichever tests reference `verifiedFlag`/`setSessionVerified`.
created: 2026-07-16T06:15:00Z
updated: 2026-07-16T23:09:34Z
phase: 02-real-time-chat-substrate
surfaced_by: Phase 2 UAT (Test 2 preflight — group creation RPC returns P0001 because supabase-js is sending anon publishable key instead of user JWT)
---

# Debug Session: d05-session-not-attached

## Symptoms

- **Expected behavior:** After a fresh signup + sign-in with email confirmation disabled on the Supabase project, all authenticated Supabase requests from the client carry `Authorization: Bearer <user_JWT>` where `<user_JWT>` starts with `eyJ...` (the access_token). Inside SECURITY DEFINER RPCs like `public.create_group_with_creator`, `auth.uid()` returns the user's UUID and the function proceeds past its `IF auth.uid() IS NULL` guard. Group creation succeeds (HTTP 200 UUID body) and user lands on `/groups/{id}/chat`.
- **Actual behavior:** RPC `POST /rest/v1/rpc/create_group_with_creator` returns HTTP 400 with body `{"code":"P0001","details":null,"hint":null,"message":"Not signed in"}`. The failing request's Request Headers show `Authorization: Bearer sb_publishable_woA_l2LwYg2jMiVb5h8yfw_xI5wKvdm` — this is the anon publishable key from `.env.local`'s `EXPO_PUBLIC_SUPABASE_ANON_KEY`. supabase-js has no session available and is falling back to the anon key on outgoing requests. Consequence: `auth.uid()` is null server-side, RPC guard raises P0001. The prior "Groups list" success (`[]`) was masking the same bug — RLS silently returns zero rows when auth.uid() is null.
- **Error messages:** RPC response body `{"code":"P0001","details":null,"hint":null,"message":"Not signed in"}` at server-side; no client-side error surfaced in the UI (screen has no `onError` on `createGroup.mutate`).
- **Timeline:** First isolated 2026-07-16 during resumed Phase 2 UAT Test 2 preflight (after currency picker fix). Bug likely existed since Phase 1 Plan 03 shipped the D-05 conditional storage adapter — Phase 1 tests used the service-role key which bypasses this code path entirely. First user-facing exercise happened only just now.
- **Reproduction:**
    1. Ensure `npm run web` is running (background task `bkh15cdd3`)
    2. Sign in with the Phase 2 UAT test account against Supabase project `zafuvmjkzgfixnzqgeex`
    3. Confirm Groups empty state renders
    4. Tap "Create a group" → land on `/groups/new`
    5. Enter group name and pick a currency (currency picker fix `163e3d6` must be in place)
    6. Tap "Create group" → observe network request to `/rest/v1/rpc/create_group_with_creator` with `Authorization: Bearer sb_publishable_...` header and HTTP 400 P0001 response

## Suspected Root Cause (user-supplied hypothesis)

The D-05 conditional storage adapter at `lib/supabase.ts:47-80` has a write-time-versus-flip-time race:

1. `verifiedFlag` initialized to `false` at module scope (`lib/supabase.ts:28`).
2. User completes signInWithPassword → supabase-js calls `storage.setItem(session_key, session_json)` while `verifiedFlag = false` → data lands in `memoryStore` (a `Map`).
3. `onAuthStateChange` callback fires later → `initAuthStateListener` in `lib/auth.ts:109` calls `setSessionVerified(session.user.email_confirmed_at != null)` → `verifiedFlag = true`.
4. Now any subsequent `storage.getItem(session_key)` reads from `localStorage`/SecureStore — which was never written to — and returns `null`.
5. supabase-js concludes no session exists and sends the anon publishable key on outgoing requests.
6. Server-side, RLS filters everything and `RAISE EXCEPTION 'Not signed in'` fires from SECURITY DEFINER functions.

Even absent the race, a page refresh clears the in-process `memoryStore` `Map`, so the session is lost on every reload.

## Proposed Fix (approach A — preferred, locked scope for this session)

1. **`lib/supabase.ts`** — rewrite the storage adapter:
   - Delete `verifiedFlag`, `memoryStore`, `setSessionVerified`, and `_getVerifiedFlagForTest` (and the `memoryStore` `Map` declaration).
   - Rewrite `storage` as an unconditional passthrough:
     - `getItem`: on web, `localStorage.getItem(key)`; on native, `SecureStore.getItemAsync(key)`.
     - `setItem`: on web, `localStorage.setItem(key, value)`; on native, `SecureStore.setItemAsync(key, value)`.
     - `removeItem`: on web, `localStorage.removeItem(key)`; on native, `SecureStore.deleteItemAsync(key).catch(() => {})`.
   - Preserve the `typeof localStorage !== 'undefined'` guards for SSR safety.
   - Preserve the eslint-disable comment for `no-restricted-syntax` where localStorage is used directly.
   - Preserve the `createClient` config (`persistSession: true`, `autoRefreshToken: true`, `detectSessionInUrl: Platform.OS === 'web'`, `flowType: 'pkce'`).

2. **`lib/auth.ts:109`** — remove the `setSessionVerified` import and call:
   - Delete `import { supabase, setSessionVerified } from '@/lib/supabase';` → `import { supabase } from '@/lib/supabase';`
   - Delete the `setSessionVerified(...)` line at 109 (inside `initAuthStateListener`).
   - The docblock at lines 101-105 should be updated to remove the reference to `verifiedFlag`.

3. **Tests** — the debug agent should:
   - Grep for `verifiedFlag`, `_getVerifiedFlagForTest`, `setSessionVerified`, `memoryStore` across the repo.
   - Update or remove test cases in `lib/supabase.test.ts` and `lib/auth.test.ts` that assert on the flag behavior. Do NOT silence — delete tests that no longer make sense (they were testing the D-05 abstraction we're removing), or replace with a simpler test asserting straight passthrough to localStorage/SecureStore.
   - Run the full suite and ensure it passes with the same 452 baseline (or 452 - N tests removed, if some D-05-specific tests are deleted).

4. **Verification (post-commit, user-side):**
   - Hard-reload http://localhost:8081. Sign in.
   - DevTools Application → Local Storage → expect a `sb-*-auth-token` entry containing `access_token: "eyJ..."`.
   - Groups list request has `Authorization: Bearer eyJ…` (not `sb_publishable_…`).
   - Create a group → RPC succeeds → land on `/groups/{id}/chat`.

## Explicit Out-of-Scope (do NOT touch this session)

- `supabase/migrations/*` — do not modify the RPC guard.
- `app/(authenticated)/groups/new.tsx` — the screen is correct.
- `lib/hooks/useCreateGroup.ts` — the mutation is correct.
- `app/(auth)/*` — sign-in/sign-up/reset are upstream and unaffected.
- Do NOT run `supabase db push` or any DB command.
- Do NOT touch `.planning/phases/02-real-time-chat-substrate/02-UAT.md`.
- Do NOT restart the dev server.

## Handoff Context

Pull `.planning/HANDOFF-2026-07-16.md` for wider context on the sweep and pending items. This surfaced immediately after the Sheet scroll fix (`163e3d6`) unblocked the currency picker.

## Current Focus

- hypothesis: D-05 conditional storage adapter loses session on write-time flag mismatch OR on page refresh (memoryStore is in-process). supabase-js reads back null, falls back to anon publishable key on all requests, causing server-side `auth.uid()` to be null.
- test: After removing D-05 in favor of straight localStorage/SecureStore passthrough, `npm run typecheck` = 0, `npm run lint` = 0, `npm test -- --silent` passes. User visually confirms: DevTools Application → Local Storage shows `sb-*-auth-token` with `access_token: "eyJ..."`; Network shows `Authorization: Bearer eyJ...`; group creation RPC returns HTTP 200 UUID.
- expecting: session persists in localStorage/SecureStore across the entire tab lifetime and hard reloads. All authenticated requests carry the user JWT.
- next_action: Await user visual confirm on http://localhost:8081. If confirmed, close session. If not, reopen with new evidence from Network/Application panels.
- reasoning_checkpoint: null
- tdd_checkpoint: null

## Evidence

- timestamp: 2026-07-16T23:05Z
  observation: Read `lib/supabase.ts` — confirmed the D-05 conditional storage adapter matches the hypothesis. `verifiedFlag` at line 28 (module scope, init `false`), `memoryStore` `Map` at line 27, `storage.setItem` at line 58-69 branches on `verifiedFlag` (writes to `memoryStore` when unverified, `localStorage`/SecureStore when verified). Sign-in flow synchronously calls `setItem` before `onAuthStateChange` fires → session data lands in `memoryStore` and is never migrated.
  action: Proceed with approach A (straight passthrough) per user-supplied fix plan.
- timestamp: 2026-07-16T23:05Z
  observation: Read `lib/auth.ts` — confirmed `setSessionVerified` is imported at line 1 and called at line 109 inside `initAuthStateListener` (`session?.user?.email_confirmed_at != null`). This is the sole call site for the D-05 flag.
  action: Update auth.ts import + delete line 109; refresh docblock at lines 101-105.
- timestamp: 2026-07-16T23:06Z
  observation: Grep for `verifiedFlag|_getVerifiedFlagForTest|setSessionVerified|memoryStore` across the repo returned hits in `lib/supabase.test.ts`, `lib/auth.test.ts`, `lib/stores/authStore.ts`, `lib/stores/uiStore.ts`, and 5 app test files. Verified — the authStore has its OWN `verifiedFlag`/`setSessionVerified` (documented in its docblock as a mirror for React consumers); these are separate from lib/supabase.ts and stay untouched. Only `lib/supabase.test.ts` (entire file) and `lib/auth.test.ts` (stale comment) touch the D-05-side identifiers.
  action: Delete `lib/supabase.test.ts` entirely; update stale comment in `lib/auth.test.ts`; leave authStore + downstream tests unchanged.
- timestamp: 2026-07-16T23:06Z
  observation: Baseline gates before fix — `npm run typecheck` exit 0. Baseline test count 452 per orchestrator handoff.
  action: Apply fix, then re-run gates.
- timestamp: 2026-07-16T23:07Z
  observation: Applied fix — rewrote `lib/supabase.ts` as straight passthrough (SecureStore on native, localStorage on web), removed `verifiedFlag`/`memoryStore`/`setSessionVerified`/`_getVerifiedFlagForTest`. Updated `lib/auth.ts` — removed `setSessionVerified` import + call at line 109, refreshed docblock. Deleted `lib/supabase.test.ts` (all 4 tests exercised the removed D-05 abstraction). Updated `lib/auth.test.ts` comment referencing setSessionVerified. Updated stale docblock in `lib/stores/authStore.ts` (removed reference to lib/supabase.ts's now-removed `verifiedFlag`).
  action: Run gates.
- timestamp: 2026-07-16T23:08Z
  observation: `npm run typecheck` exit 0. `npm run lint` exit 0 (max-warnings=0). `npm test -- --silent` = 448 tests passed, 71 suites (down from 452 / 72 — the 4 D-05 flag-transition tests + the `lib/supabase.test.ts` suite were deleted as they exercised removed code).
  action: All gates green. Update session file and hand off to user for visual confirm on http://localhost:8081.

## Eliminated

_(none — root cause matched user-supplied hypothesis exactly; no alternate hypotheses required elimination)_

## Resolution

- root_cause: The D-05 conditional storage adapter in `lib/supabase.ts` gated writes on a `verifiedFlag` module-scope boolean that flipped `false → true` only after `onAuthStateChange` fired (an async tick later than supabase-js's synchronous `storage.setItem` during sign-in). Session tokens landed in an in-process `memoryStore` `Map` that was never migrated to localStorage/SecureStore. On any subsequent `getItem` (which reads persistent storage once the flag is true), supabase-js received `null`, concluded no session existed, and fell back to the anon publishable key on all outgoing requests — causing server-side `auth.uid()` to be null and SECURITY DEFINER guards like `create_group_with_creator`'s `IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'` to fire (P0001).
- fix: Removed the D-05 conditional adapter entirely (approach A). `lib/supabase.ts` storage is now a straight passthrough — SecureStore on native, localStorage on web — matching Supabase's canonical Expo setup. Removed `verifiedFlag`, `memoryStore`, `setSessionVerified`, and `_getVerifiedFlagForTest`. Removed the `setSessionVerified` import + call from `lib/auth.ts:1,109`. Deleted `lib/supabase.test.ts` (all 4 tests exercised the removed abstraction). Updated stale D-05 comments in `lib/auth.test.ts` and `lib/stores/authStore.ts`. `lib/stores/authStore` retains its OWN separate `verifiedFlag`/`setSessionVerified` (documented as UI-consumer state, unrelated to the storage adapter).
- verification: Automated gates green — `npm run typecheck` exit 0; `npm run lint` exit 0 (max-warnings=0); `npm test -- --silent` = 448/448 passed (baseline 452 minus 4 deleted D-05-specific tests). **Awaiting user visual confirm on http://localhost:8081**: (1) hard-reload → sign in → DevTools Application → Local Storage should show a `sb-*-auth-token` entry with `access_token: "eyJ..."`; (2) any Supabase REST request in Network tab should carry `Authorization: Bearer eyJ…` (NOT `Bearer sb_publishable_…`); (3) Create a group → RPC returns HTTP 200 UUID → user lands on `/groups/{id}/chat`.
- files_changed:
  - `lib/supabase.ts` (rewrote storage adapter as passthrough; removed D-05 identifiers)
  - `lib/auth.ts` (removed `setSessionVerified` import + call; refreshed docblock)
  - `lib/supabase.test.ts` (deleted — all tests exercised removed abstraction)
  - `lib/auth.test.ts` (updated stale comment)
  - `lib/stores/authStore.ts` (updated stale docblock; no functional change)
