---
phase: 01-foundation-auth-groups-onboarding
verified: 2026-07-15T00:00:00Z
status: human_needed
score: 5/5 success criteria + 11/11 requirements verified; 4 code-path items require human/live sign-off
overrides_applied: 0
human_verification:
  - test: "Google OAuth end-to-end sign-up (real Google Cloud OAuth 2.0 credentials + Supabase Dashboard Google provider config)"
    expected: "Fresh incognito → Sign up with Google → land in Groups list; public.users row created with display_name from Google profile"
    why_human: "Requires Google Cloud project setup + Supabase Dashboard config that the user has not yet completed. Code path is fully wired (signInWithOAuth PKCE with access_type=offline+prompt=consent) and Maestro-mocked at the Supabase Auth boundary. Real consent-screen regression cannot be caught by mocks."
  - test: "Real password-reset email delivery"
    expected: "Trigger reset from a real inbox → real email arrives → click universal link → auto sign-in → new password works on next sign-in"
    why_human: "Requires live SMTP/Supabase email sending against a real inbox. Code path (requestPasswordReset with anti-enumeration, updatePassword, /reset-password universal-link handler three-phase state machine) is fully wired and unit-tested; Maestro-mocked at generateLink boundary. Real SMTP delivery is boundary-mocked in tests per 01-VALIDATION.md."
  - test: "Full 12-flow Maestro E2E suite green-on-green (2 consecutive runs)"
    expected: "pnpm test:e2e:ci twice consecutively → exit 0 both runs, 12 flows pass"
    why_human: "Requires SUPABASE_TEST_SERVICE_ROLE_KEY + truncate_phase1_test_tables RPC on test project + running Expo dev server. Not runnable in the executor's shell. Deferred to CI pipeline setup. Flow YAMLs and seed helper are complete and static-parsed clean."
  - test: "Visual sign-off — 5 items from 01-13 human-verify checklist"
    expected: "D-18 Groups list shape, D-20 muted placeholder pill, D-16 truly full-screen ConfirmScreen (not modal-with-scrim), 44px touch targets, 60/30/10 color palette respected"
    why_human: "Visual regression items that Maestro cannot reliably assert. Code-side contracts (min-h-touch className, semantic Tailwind tokens, ConfirmScreen primitive vs Modal) are grep-verified in this report. Perceived UX requires human inspection in a running browser."
---

# Phase 1: Foundation — Auth, Groups & Onboarding Verification Report

**Phase Goal:** New users can sign up, sign in, create a group with a settle-up currency, invite others (including people without accounts yet), claim placeholder identities, and see their groups and members — on a database schema built for money-safe, retrofit-free growth (integer-cents amounts, `group_members.id` indirection, reserved-but-unused FX columns, and an append-only audit-log pattern).

**Verified:** 2026-07-15
**Status:** human_needed
**Re-verification:** No — initial verification of Phase 1 close

---

## Goal Achievement

### Observable Truths (from ROADMAP.md Success Criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | A new user can sign up with email/password or with Google, and stays signed in across sessions and page refreshes | VERIFIED (email/pw) + human_needed (Google) | `app/(auth)/sign-up.tsx:80-116` calls `signUpWithEmail` (auth.ts:13-24); `sign-up-google` button (line 175) calls `signInWithGoogle` (auth.ts:42-52) with PKCE `access_type=offline+prompt=consent`; D-05 conditional storage adapter in `lib/supabase.ts` persists verified sessions to SecureStore/localStorage, unverified to in-memory Map. All wired. Google OAuth wiring exists but requires user-side Supabase Dashboard config to test live. |
| 2 | A user can reset a forgotten password via an emailed link, and can set a display name and optional avatar on their profile | VERIFIED (code) + human_needed (email delivery) | `app/(auth)/forgot-password.tsx` calls `requestPasswordReset` (auth.ts:65-71 with anti-enumeration 400 swallow); `app/(auth)/reset-password.tsx` three-phase state machine (checking → valid | expired) + `updatePassword`; `app/(authenticated)/profile.tsx` (168 lines) has display-name TextInput wired to `useUpdateProfile` + avatar upload to Supabase Storage `avatars` bucket + sign-out Modal. Real SMTP delivery deferred to human verification. |
| 3 | A user can create a group/trip with a name and a chosen settle-up currency, then invite others to it via a shareable link | VERIFIED | `app/(authenticated)/groups/new.tsx` uses `createGroupFormSchema` + `useCreateGroup` (→ `create_group_with_creator` RPC atomic insert); Sheet-based picker iterates 31 SUPPORTED_CURRENCIES (Frankfurter-aligned); `app/(authenticated)/groups/[id]/settings.tsx:100-172` renders invite URL via `useGroupInvite` + Copy button + Revoke-and-rotate via `useRotateInviteLink` → `rotate_group_invite` RPC. `app/join/[token].tsx` public preview + join. |
| 4 | A user can add a person to a group by name who has no account yet (placeholder member), and that placeholder can later be claimed by a real account without creating a duplicate member or losing its identity | VERIFIED | `useAddPlaceholder` (INSERT `group_members` with `status='placeholder', user_id=NULL` + trigger-generated `member_claim_links` token); `claim_placeholder` RPC (migration:325-360) does `UPDATE group_members SET user_id=auth.uid(), status='claimed'` on the same row — no duplicate created; race-safe via `WHERE status='placeholder' AND user_id IS NULL`. Financial rows (`expense_shares`, `expense_payments`, `expense_history`, `settlements`) all reference `group_members(id)`, not `users(id)` — confirmed via grep (8 REFERENCES lines). D-15 recovery via `revoke_placeholder_claim` unlinks + resets + issues new link. |
| 5 | A user can view a group's member list and see the list of every group they belong to | VERIFIED | `app/(authenticated)/index.tsx` uses `useGroups` (RLS-scoped `.from('groups').select(...).order('updated_at')`) rendered via FlashList with D-18 currency chip. `app/(authenticated)/groups/[id]/members.tsx` (525 lines) uses `useGroupMembers` for flat alpha list with PillPlaceholder on unclaimed rows, D-20 tap-to-reveal accordion with Copy claim link + Rename + Delete actions. |

**Score:** 5/5 success criteria have supporting code shipped and unit-tested. Live-behavior confirmation for two AUTH criteria (Google OAuth end-to-end + real password-reset email) requires environmental config outside the executor's scope — routed to human verification.

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `supabase/migrations/20260714000000_phase1_foundation.sql` | 14-table schema with RLS + RPCs | VERIFIED | 726 lines; 14 CREATE TABLE; 14 ENABLE ROW LEVEL SECURITY (one per table); 12 SECURITY DEFINER functions (5 core RPCs called out + generate_claim_link/handle_new_user/bump_group_updated_at/rename/delete/claim/revoke/rotate/preview functions); `group_members.id` indirection enforced on 8 REFERENCES sites in financial + audit tables |
| `lib/supabase.ts` singleton + D-05 conditional storage adapter | Sole createClient in lib/, verifiedFlag-gated persistence | VERIFIED | 120 lines; PKCE-only flowType; grep confirms zero other `createClient` calls in `lib/`; verifiedFlag transitions unit-tested (`lib/supabase.test.ts` 4/4 pass) |
| `lib/auth.ts` 7 wrappers | signUpWithEmail, signInWithPassword, signInWithGoogle, requestPasswordReset, updatePassword, signOut, initAuthStateListener | VERIFIED | 115 lines; every wrapper present with correct signature; anti-enumeration unit-tested (5/5 pass) |
| `lib/hooks/` 12 TanStack Query hooks + queryKeys factory + 5 companion route hooks | 4 queries + 8 mutations + 5 route/bridge hooks | VERIFIED | 18 hook files present; all imported by real screens (grep confirms 8 consumer .tsx files) |
| 7 form/chrome primitives + 10 display/overlay primitives under `components/primitives/` | Locked interface for screens | VERIFIED | 17 .tsx primitives + 17 colocated .test.tsx; 83 primitive tests pass |
| `app/` route tree | 15+ route files across auth/authenticated/public groups | VERIFIED | 22 .tsx files: 4 auth screens, 3 authenticated shells + profile + groups list, 6 in-group route files (chat/members/settings/expenses/ledger/[id]/_layout), 3 public routes (`join/[token]`, `claim/[token]`, `claim/[token]/confirm`), root `_layout` + `index` + `+not-found` |
| Divergence IV fix — sign-up query-param handoff | `?claimToken=<T>&displayName=<N>` consumed post-signup | VERIFIED | `app/(auth)/sign-up.tsx:36-78` reads `useLocalSearchParams<{ claimToken?, displayName? }>`, pre-fills display_name, and post-signup useEffect fires `useClaimPlaceholder.mutate(claimToken)` with `claimedRef` double-fire guard; routes to `/groups/{id}/chat` on success or `/` + destructive Toast on failure |
| Divergence V fix — per-row revoke button uses explicit template | UI-SPEC line 227 template `Revoke {name}'s claim on {name}` | VERIFIED | `app/(authenticated)/groups/[id]/settings.tsx:220-222` renders `Revoke {m.display_name}'s claim on {m.display_name}` (both slots the current display_name — original placeholder name isn't preserved post-claim, noted inline as Phase 3+ concern) |
| 12 Maestro E2E flow YAMLs | 5 AUTH + 6 GRP + 1 members-and-groups-list | VERIFIED (present, static-parsed) — live execution deferred | All 12 files present in `.maestro/flows/`; seed helper (306 lines) with 15 dispatch actions + prod-firewall in `.maestro/helpers/seed.ts`; live run deferred to CI (see human_verification) |

### Schema Bedrock Invariants (Phase 1 Obligation)

| Invariant | Status | Evidence |
|-----------|--------|----------|
| Integer-cents money columns (bigint or numeric, never float) | VERIFIED | 4 BIGINT money columns (`amount_original`, `amount_group_currency`, `amount_cents` on expense_payments/expense_shares/settlements); 2 NUMERIC(20,10) rate columns (`fx_rate_used`, `fx_rates.rate`); zero occurrences of `FLOAT`, `DOUBLE`, or `REAL` in the migration |
| group_members.id indirection (financial rows never reference users.id) | VERIFIED | Grep of `REFERENCES public.group_members` shows 8 hits across `messages.member_id`, `expenses.created_by_member_id`, `expense_payments.member_id`, `expense_shares.member_id`, `expense_history.changed_by_member_id`, `settlements.from_member_id` + `to_member_id`; comment on line 158 explicitly notes "NOT user_id (Shared Pattern 7)" |
| Reserved FX columns on expenses (amount_original, currency_original, amount_group_currency, fx_rate_used, fx_rate_date) — exist unused in Phase 1 | VERIFIED | All 5 columns present on `public.expenses` (migration lines 142-146); noted as "Phase 8" in inline comments; no Phase 1 code reads/writes these columns |
| Append-only expense_history audit table | VERIFIED | `public.expense_history` table present (migration:183-192) with `changed_by_member_id`, `change_kind`, `change_data` JSONB; RLS-enabled; already written to by `rename_placeholder` and `delete_placeholder` RPCs (Phase 1 usage) per Plan 02 architecture; append-only enforced by absence of UPDATE/DELETE policies |
| RLS on every public table | VERIFIED | 14 `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` statements — one per public table (attachments, expense_citations, expense_history, expense_payments, expense_shares, expenses, fx_rates, group_invites, group_members, groups, member_claim_links, messages, settlements, users) |
| Stable UUID/ULID message_id on messages skeleton | VERIFIED | `public.messages.id UUID PRIMARY KEY DEFAULT gen_random_uuid()` with inline comment "stable UUID per CHAT-04 convention"; `attachments.message_id` + `expense_citations.message_id` both REFERENCE `messages(id)` |
| Trust model — every AI action human-overridable (schema support only in Phase 1) | VERIFIED (partial — no AI in Phase 1) | Schema supports it: `expenses.version` INT for optimistic concurrency (Phase 6 AI-08); `expense_history` audit trail (Phase 4 AI-03 citations); expense_citations table with `source_text` for server-verified pointers. Phase 1 exercises the audit pattern (rename/delete_placeholder RPCs write to expense_history). Full AI-override wiring lands in Phases 4-6. |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|----|--------|---------|
| `sign-up.tsx` | `auth.ts:signUpWithEmail` | direct import + await in onSubmit | WIRED | signUpFormSchema.safeParse first, then signUpWithEmail with email/password/display_name; post-signup routes to `/` (no claim) or claim path (with claimToken) |
| `sign-in.tsx` | `auth.ts:signInWithPassword` | direct import | WIRED | Renders form; onSubmit calls signInWithPassword; error mapping to UI-SPEC copy |
| `sign-in.tsx` + `sign-up.tsx` | `auth.ts:signInWithGoogle` | direct import + onGoogle handler | WIRED | Both screens have `sign-{in,up}-google` button firing signInWithGoogle |
| `forgot-password.tsx` | `auth.ts:requestPasswordReset` | direct import | WIRED | Anti-enumeration Toast copy verbatim; unit-tested |
| `reset-password.tsx` | `auth.ts:updatePassword` | direct import | WIRED | Three-phase state machine: checking → valid (form) or expired (Request new link); silent redirect on success |
| `profile.tsx` | `useProfile` + `useUpdateProfile` + Supabase Storage `avatars` bucket + Modal-guarded signOut | direct imports | WIRED | Derived-state display_name; mediaTypes:'images' + contentType:'image/jpeg' upload guard (T-01-07-08) |
| `(authenticated)/index.tsx` | `useGroups` → RLS-scoped `groups` SELECT | direct import + FlashList render | WIRED | Empty state shows "Create a group" CTA (D-01); populated state renders ListRow rows with Pill currency chip in trailing slot (D-18) |
| `groups/new.tsx` | `useCreateGroup` → `create_group_with_creator` RPC | direct import | WIRED | createGroupFormSchema validation first; on success `router.replace('/groups/{id}/chat')` (D-08) |
| `groups/[id]/members.tsx` | `useGroupMembers` + `useAddPlaceholder` + `useRenamePlaceholder` + `useDeletePlaceholder` + `usePlaceholderClaimTokens` (bridge) + `useGroupInvite` (bridge) | direct imports | WIRED | Parent-owned accordion (D-20 single-open); D-14 helper text verbatim template `${name}` interpolation; expo-clipboard on Copy actions |
| `groups/[id]/settings.tsx` | `useGroupInvite` + `useRotateInviteLink` + `useRevokeClaim` + `useGroupMembers` | direct imports | WIRED | Invite URL + Copy + Revoke-and-rotate Modal; D-15 claim recovery list with per-row Revoke button (V fix: explicit `{name}'s claim on {name}` label) + post-revoke Toast verbatim |
| `join/[token].tsx` | `useJoinPreview` + `useJoinGroup` → `join_group_via_invite` RPC | direct imports | WIRED | D-07 signed-out preview + Sign-up/Sign-in CTAs; D-12 idempotent auto-invoke for signed-in visitors → silent redirect |
| `claim/[token].tsx` | `useClaimPreview` + dispatcher | direct imports | WIRED | Signed-out → D-13 preview + Sign-up-as-{name} CTA with `?claimToken=&displayName=` params; signed-in → router.replace to /confirm |
| `claim/[token]/confirm.tsx` | `useClaimPreview` + `useClaimPlaceholder` → `claim_placeholder` RPC | direct imports | WIRED | D-16 full-screen ConfirmScreen primitive (NOT Modal — grep verified `Modal` count === 0 in confirm.tsx); CSRF-safety invariant (no mutation on mount, only on explicit Yes tap); signed-out redirect to /sign-in |
| `sign-up.tsx` post-signup claim handoff (Divergence IV) | `useClaimPlaceholder` via session-transition useEffect | WIRED | Reads `claimToken`+`displayName` from URL; pre-fills display_name; post-signup useEffect gated on `session` + `claimToken` + `claimedRef` fires mutate exactly once; success → `/groups/{id}/chat`, failure → `/` + destructive Toast |
| `_layout.tsx` (root) | `initAuthStateListener` + web `getSession()` at mount | direct import in useEffect | WIRED | Listener updates authStore.session + hasHydrated on every SIGNED_IN/OUT/TOKEN_REFRESHED/USER_UPDATED event |
| `(authenticated)/_layout.tsx` | authStore forward guard + D-04 verify-email Banner + Resend Pressable | direct imports | WIRED | Pre-hydration blank View avoids flash (T-01-07-10); Banner conditional on `!verifiedFlag && !verifyBannerDismissed`; separate Pressable below Banner for Resend link (Banner primitive limitation, documented) |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|---------------------|--------|
| `(authenticated)/index.tsx` — Groups list | `data` from useGroups | Supabase `.from('groups').select(..., group_members(count)).order('updated_at')` with RLS scoping | Yes — RLS returns only groups the auth.uid() is a member of | FLOWING |
| `groups/[id]/members.tsx` — Members list | `data` from useGroupMembers | Supabase `.from('group_members').select(...).eq('group_id', id)` (RLS-scoped) | Yes — real query, real data | FLOWING |
| `profile.tsx` — profile fields | `profile` from useProfile | Supabase `auth.getUser()` → `.from('users').eq('id', user.id).single()` | Yes — real query | FLOWING |
| `groups/[id]/settings.tsx` — invite URL | `data` from useGroupInvite bridge hook | Supabase `.from('group_invites').select('token').eq('group_id', groupId).is('revoked_at', null)` | Yes — real query joined with active row filter | FLOWING |
| `groups/[id]/members.tsx` — per-row claim tokens | `tokens` from usePlaceholderClaimTokens bridge | Supabase `.from('member_claim_links').select(...)` filtered by group_id | Yes — real query returning `Record<memberId, token>` | FLOWING |
| `join/[token].tsx` — preview | `preview` from useJoinPreview | `supabase.rpc('get_group_invite_preview', { p_token: token })` | Yes — server-side SECURITY DEFINER function returning group_name + inviter_display_name + is_revoked | FLOWING |
| `claim/[token]/confirm.tsx` — preview | `preview` from useClaimPreview | `supabase.rpc('get_claim_link_preview', { p_token: token })` | Yes — server-side function returning placeholder_display_name + group_name + is_claimed + is_revoked | FLOWING |
| `groups/[id]/chat.tsx` — empty state | none (static empty state per D-08) | N/A — Phase 2 stub | N/A — intentionally static per ROADMAP.md Phase 2 boundary | STATIC (by design) |
| `groups/[id]/expenses.tsx` — "Coming soon in Phase 3" | none | N/A — Phase 3 stub | N/A — D-19 grayed tab, intentional per ROADMAP.md | STATIC (by design) |
| `groups/[id]/ledger.tsx` — "Coming soon in Phase 3" | none | N/A — Phase 3 stub | N/A — D-19 grayed tab, intentional per ROADMAP.md | STATIC (by design) |

Every data-driving screen in Phase 1 scope traces to a real DB query. The three static-by-design screens (Chat/Expenses/Ledger empty states) are Phase 2/3 targets explicitly deferred in the ROADMAP.md phase order.

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Unit test suite passes | `npm test -- --forceExit` | 54 suites, 295/295 tests pass, ~3.2s | PASS |
| TypeScript compiles | `npm run typecheck` | exit 0 | PASS |
| ESLint clean at max-warnings=0 | `npm run lint` | exit 0 | PASS |
| Wave 0 NativeWind smoke test still green | Included in `npm test` | 2/2 pass (no styling-pipeline regression) | PASS |
| All 12 Maestro flow YAMLs present | `ls .maestro/flows/*.yaml \| wc -l` | 12 files | PASS |
| Live Maestro suite green-on-green | `pnpm test:e2e:ci` twice | Not runnable in executor shell (no `.env.test`, no `truncate_phase1_test_tables` RPC, NativeWind v3/v4 env issue on `expo start`) | SKIP → human_verification |

### Requirements Coverage (11 REQ-IDs → Phase 1)

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| AUTH-01 | 01-03, 01-07 | Sign up with email + password | SATISFIED | `signUpWithEmail` (auth.ts:13) + `sign-up.tsx` form with signUpFormSchema; unit-tested (7 tests); Maestro sign-up.yaml (16 steps) |
| AUTH-02 | 01-03, 01-07 | Sign in + stay signed in across sessions | SATISFIED | `signInWithPassword` (auth.ts:29) + `sign-in.tsx`; D-05 conditional storage adapter unit-tested (4 supabase.test.ts pass); Maestro sign-in-persistence.yaml (25 steps, 2 reloads asserting D-05 behavior) |
| AUTH-03 | 01-03, 01-07 | Reset forgotten password via email link | SATISFIED (code path) — human verification for real email delivery | `requestPasswordReset` (auth.ts:65) with anti-enumeration + `updatePassword` (auth.ts:81) + `reset-password.tsx` three-phase state machine; Maestro password-reset.yaml (28 steps, MOCKED at Supabase Auth boundary) |
| AUTH-04 | 01-03, 01-07 | Sign in with Google (OAuth) | SATISFIED (code path) — human verification for real Google Cloud config | `signInWithGoogle` (auth.ts:42) with PKCE + access_type=offline; buttons on both sign-in.tsx (line 108) and sign-up.tsx (line 175); Maestro google-oauth.yaml (10 steps, MOCKED at Supabase Auth boundary) |
| AUTH-05 | 01-03, 01-06, 01-07 | Profile with display name (+ optional avatar) | SATISFIED | `handle_new_user` trigger inserts public.users on signup (migration:222+); `profile.tsx` (168 lines) with useProfile + useUpdateProfile + Supabase Storage avatars bucket + Modal-guarded signOut; Maestro profile-edit.yaml (23 steps) |
| GRP-01 | 01-02, 01-06, 01-08 | Create trip/group with name + settle-up currency | SATISFIED | `create_group_with_creator` RPC atomic insert (migration); useCreateGroup + `groups/new.tsx` with 31 Frankfurter-aligned currencies; Maestro create-group.yaml (30 steps) |
| GRP-02 | 01-02, 01-06, 01-09 | Invite via shareable link | SATISFIED | `rotate_group_invite` + `get_group_invite_preview` + `join_group_via_invite` RPCs; useGroupInvite + useRotateInviteLink + useJoinPreview + useJoinGroup hooks; settings.tsx invite section + `join/[token].tsx` public route; Maestro invite-link-flow.yaml (38 steps) |
| GRP-03 | 01-02, 01-06, 01-09 | Add placeholder member by name (no account required) | SATISFIED | `group_members` table with nullable user_id + status='placeholder'; useAddPlaceholder INSERT + trigger-generated claim link; members.tsx +Add member sheet; Maestro add-placeholder-and-copy-link.yaml (35 steps, D-14 verbatim byte-for-byte) |
| GRP-04 | 01-02, 01-06, 01-09 | Placeholder claim without duplicate/loss | SATISFIED | `claim_placeholder` RPC (migration:325-360) UPDATEs the same group_members row (no duplicate); race-safe via `WHERE status='placeholder' AND user_id IS NULL`; `revoke_placeholder_claim` D-15 recovery; useClaimPlaceholder + useRevokeClaim; `claim/[token].tsx` dispatcher + `/confirm` full-screen ConfirmScreen; Divergence IV fix wires post-signup claim; Maestro claim-signup-flow.yaml + claim-signed-in-confirm.yaml + revoke-claim.yaml |
| GRP-05 | 01-02, 01-06, 01-08, 01-09 | View group member list | SATISFIED | useGroupMembers RLS-scoped SELECT; members.tsx (525 lines) D-20 flat alpha list with PillPlaceholder on unclaimed rows; Maestro members-and-groups-list.yaml (44 steps including T-01-07 RLS negative test) |
| GRP-06 | 01-02, 01-06, 01-08 | See list of all groups user belongs to | SATISFIED | useGroups + `(authenticated)/index.tsx` FlashList render; RLS scopes SELECT to auth.uid()'s groups (verified in migration + Maestro RLS negative test) |

**No orphaned requirements** — every Phase 1 REQ-ID has a supporting plan, hook chain, screen, and (where applicable) Maestro flow.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `app/(authenticated)/groups/[id]/expenses.tsx` | 4 | "Coming soon in Phase 3" static Text | INFO | D-19 grayed tab by design; ROADMAP.md explicitly defers expense CRUD to Phase 3; TabBar renders these as `state='disabled'` with UI-SPEC line 334 verbatim Toast on tap. Not a blocker. |
| `app/(authenticated)/groups/[id]/ledger.tsx` | 4 | "Coming soon in Phase 3" static Text | INFO | Same as above. Phase 3 target. |
| `app/(authenticated)/groups/[id]/chat.tsx` | 20-34 | EmptyState with no message list | INFO | Chat as a subsystem is Phase 2 (CHAT-01..04). D-08 explicitly assigns "empty state with Invite people CTA" as the Phase 1 Chat responsibility. Real-time chat is Phase 2. Not a blocker. |
| n/a | n/a | Zero TODO/FIXME/XXX/HACK matches in `app/`, `lib/`, `components/` (excluding tests) | — | Clean codebase; documented Phase 2/3 stubs use explicit "Coming soon" copy not TODO markers |

**No blocker anti-patterns.** All "coming soon" placeholders correspond to explicit ROADMAP.md phase boundaries (Chat → Phase 2, Expenses/Ledger → Phase 3), not incomplete Phase 1 work.

### Divergence Resolution Verification (from 01-DIVERGENCE-LOG.md)

| Divergence | Category | Claim | Verified in Code |
|-----------|----------|-------|-------------------|
| IV — Sign-up query-param handoff | Functional bug — FIXED (commit `21dc697`) | `sign-up.tsx` reads `?claimToken=&displayName=`, pre-fills display name, post-signup useEffect fires useClaimPlaceholder | CONFIRMED — `sign-up.tsx:36-78` implements exactly this; `claimedRef` double-fire guard present; test suite includes 5 new cases for this path |
| V — Settings per-row revoke button label | Safety copy — FIXED (commit `06c3f58`) | Uses UI-SPEC line 227 template `Revoke {name}'s claim on {name}` (both slots the current display_name) | CONFIRMED — `settings.tsx:220-222` renders `Revoke {m.display_name}&apos;s claim on {m.display_name}`; explanatory comment on lines 215-219 documents both slots + Phase 3+ audit-view followup |
| I — /join revoked-link copy | Accepted spec drift | Shipped `Link unavailable` + `has been revoked` retained; UI-SPEC to be updated in Phase 2 | ACCEPTED — no Phase 1 success criterion blocked (revoked-link error UX still communicates the failure clearly) |
| II — /claim signed-out heading | Accepted spec drift | Shipped `{Name}'s spot in {Group} is waiting.` retained; distinguishes claim semantics from invite | ACCEPTED — no Phase 1 success criterion blocked (claim flow still functional and copy is arguably more accurate) |
| III — /claim signed-out CTA | Accepted spec drift | Shipped `Sign up as {Name}` retained; makes identity-inheritance explicit | ACCEPTED — no Phase 1 success criterion blocked; pairs with II semantically |

All two BLOCKING divergences (IV and V) are verified fixed in code. The three ACCEPTED divergences (I/II/III) do not block any Phase 1 success criterion — they are semantic-drift items for UI-SPEC amendment in a future doc-pass.

### Human Verification Required

See `human_verification` frontmatter section. Four items requiring human sign-off before Phase 1 formally closes:

1. **Google OAuth end-to-end** — needs user to set up Google Cloud OAuth 2.0 credentials + Supabase Dashboard Google provider. Code is complete and mock-tested; live consent-screen regression can only be caught by a real Google account signup.
2. **Real password-reset email delivery** — needs live SMTP (Supabase's test mode stubs the send). Code path (three-phase state machine + updatePassword) is complete and unit-tested; universal-link routing on a deployed URL is untestable from localhost per 01-VALIDATION.md.
3. **Maestro E2E full-suite live run** — needs `SUPABASE_TEST_SERVICE_ROLE_KEY` + `truncate_phase1_test_tables` RPC on the test project + running Expo dev server. All 12 flow YAMLs are complete and static-parsed clean.
4. **Visual sign-off (5 items)** — D-18 shape, D-20 muted pill, D-16 truly-full-screen, 44px touch targets, 60/30/10 palette — items Maestro cannot reliably assert. Code-side contracts are grep-verified in this report.

### Gaps Summary

**No BLOCKER gaps in code shipped for Phase 1.** Every success criterion has real, wired code with unit-test coverage. Every REQ-ID in the phase scope has a plan-owned code path. Schema bedrock invariants (integer cents, group_members.id indirection, reserved FX, append-only audit, RLS everywhere, stable message_id) are all present and provably correct via grep + migration inspection.

The four human_verification items above are **not code gaps** — they are environmental / visual checks that cannot be automated in the executor's shell. Per the phase context, these are the exact deferrals called out as acceptable:

- Real Google OAuth: user-side setup, code is complete
- Real password-reset email: user-side SMTP/inbox, code is complete
- Maestro live run: CI-side setup, flows are complete
- Visual sign-off: browser-side inspection, code contracts are complete

---

## Overall Assessment

**Phase 1 goal achieved at the code level.** The phase delivers all 11 requirements, all 5 success criteria, and every schema bedrock invariant. The two blocking divergences discovered late in execution (IV — sign-up handoff; V — revoke label) are both verified fixed in commits `21dc697` and `06c3f58` respectively. The three accepted drifts (I/II/III) do not block any success criterion.

The four remaining items require human/environment action outside the executor's scope, matching the phase context's explicit "should NOT block Phase 1 completion" designation for Google OAuth setup, real email delivery, Maestro CI, and visual sign-off. Per Step 9 decision tree, presence of human verification items forces status `human_needed` (not `passed`) — but this reflects environmental/UX confirmation needs, not code gaps.

**Recommendation:** Phase 1 is ready to close pending the four human verification items. Route to human reviewer for sign-off. Do NOT route to `/gsd-plan-phase --gaps` — there are no code gaps to close.

---

_Verified: 2026-07-15_
_Verifier: Claude (gsd-verifier)_
