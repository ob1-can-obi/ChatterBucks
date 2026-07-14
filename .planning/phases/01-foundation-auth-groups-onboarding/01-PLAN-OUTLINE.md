---
phase: 01-foundation-auth-groups-onboarding
type: outline
generated: 2026-07-14
plan_count: 10
wave_count: 4
---

# Phase 1 — Plan Outline

Outline for the full Phase 1 (Foundation — Auth, Groups & Onboarding) plan set. Plans 01-01, 01-02, 01-03 already exist on disk and are reproduced here verbatim from their frontmatter. Plans 01-04 through 01-10 are new (they cover the UI-layer, data-hook, and E2E scope that the first three plans did not address).

**Phase requirements (11 total, every ID must appear in at least one plan):**
AUTH-01, AUTH-02, AUTH-03, AUTH-04, AUTH-05, GRP-01, GRP-02, GRP-03, GRP-04, GRP-05, GRP-06

**Coverage summary** (see "Requirement Coverage Cross-Check" below for the full audit):
- Every AUTH-* and GRP-* requirement appears in at least one plan.
- Requirements are distributed across schema (02), client libs (03), data hooks (06), and screen(s) that expose the behavior to the user (07–09), so no requirement is treated as "done" until its user-observable surface ships.

---

## Plan Table

| Plan ID | Objective | Wave | Depends On | Requirements |
|---------|-----------|------|------------|--------------|
| 01-01 | Bootstrap greenfield repo into a runnable Expo SDK 57 + React Native Web + NativeWind + Supabase-ready project with Jest, custom ESLint rule (Pitfall 10), Supabase CLI init, Maestro scaffold, and a Wave 0 NativeWind smoke test. | 0 | (none) | (none — toolchain) |
| 01-02 | Land Phase 1's complete Postgres schema in one migration (all tables, RLS, Data API grants, `handle_new_user`/`create_group_with_creator`/`claim_placeholder` RPCs, triggers, audit-trail skeleton), apply via `supabase db push` (blocking checkpoint), generate TypeScript types, and prove behavior with a `supabase test db` suite. | 1 | 01-01 | AUTH-01, AUTH-05, GRP-01, GRP-02, GRP-03, GRP-04, GRP-05, GRP-06 |
| 01-03 | Build the client-side non-UI layer every screen depends on: singleton Supabase client with D-05 conditional storage adapter, auth wrappers (signUp/signIn/Google/reset/updatePassword/signOut/listener), redirect-URL builder, Zustand stores (auth + UI), Zod validation schemas, currency + config constants. | 1 | 01-01 | AUTH-01, AUTH-02, AUTH-03, AUTH-04, AUTH-05, GRP-01 |
| 01-04 | Build UI-SPEC.md foundation + form primitives (7 components under `components/primitives/`): `Screen`, `HeaderBar`, `Button`, `TextInput`, `HelperText`, `LinkText`, `Banner`. NativeWind-styled RN primitives with the semantic tokens landed in 01-01. Includes RTL unit tests per primitive. No runtime dependency on Supabase — safe to build in parallel with 01-02/01-03. | 1 | 01-01 | (primitives library — no direct requirement; consumed by 07/08/09) |
| 01-05 | Build UI-SPEC.md display, list, and overlay primitives (10 components under `components/primitives/`): `Avatar`, `Pill`, `PillPlaceholder`, `ListRow`, `EmptyState`, `TabBar`, `Modal`, `ConfirmScreen`, `Sheet`, `Toast`. NativeWind-styled RN primitives with a11y roles, 44px touch targets, and the D-20 accordion tap-to-reveal behavior for `ListRow`. RTL unit tests per primitive. No file overlap with 01-04 (different component files) — runs in parallel with 01-02/01-03/01-04. | 1 | 01-01 | (primitives library — no direct requirement; consumed by 07/08/09) |
| 01-06 | Build TanStack Query data hooks over the Supabase client (`lib/hooks/`): `useGroups`, `useGroup`, `useGroupMembers`, `useProfile` (queries) and `useCreateGroup`, `useAddPlaceholder`, `useClaimPlaceholder`, `useRevokeClaim`, `useRotateInviteLink`, `useUpdateProfile`, `useDeletePlaceholder`, `useRenamePlaceholder` (mutations). Each hook wraps the corresponding Supabase call or RPC, invalidates the correct query keys, and has a unit test against `makeMockSupabase`. | 2 | 01-02, 01-03 | AUTH-05, GRP-01, GRP-02, GRP-03, GRP-04, GRP-05, GRP-06 |
| 01-07 | Build Expo Router root layout, `(auth)` group, `(authenticated)` group with session guard + auth-state listener, auth screens (`/sign-up`, `/sign-in`, `/forgot-password`, `/reset-password` including universal-link handling per D-06), and Profile screen. Wires D-04 verify-email banner and D-05 unverified-session rule. | 2 | 01-03, 01-04, 01-05 | AUTH-01, AUTH-02, AUTH-03, AUTH-04, AUTH-05 |
| 01-08 | Build Groups list (home per D-21), Create-group flow (D-01 empty-state CTA + form + currency picker), and in-group navigation shell: `groups/[id]/_layout.tsx` bottom tab bar (D-19), Chat empty state (D-08), grayed Expenses + Ledger tabs (`Coming soon` toast). | 3 | 01-05, 01-06, 01-07 | GRP-01, GRP-06 |
| 01-09 | Build Members screen (D-20 flat alphabetical list, tap-to-reveal Copy claim link / Rename / Delete for placeholders, D-14 explanatory copy near Copy button, D-17 rename/delete audit), Add-member sheet (invite link + Add-someone-by-name), Group settings (revoke reusable link, revoke claim per D-15), public invited-user preview `/join/[token]` (D-07), public claim route `/claim/[token]` with signed-out sign-up path (D-13) and signed-in full-screen confirm `/claim/[token]/confirm` (D-16). | 3 | 01-05, 01-06, 01-07 | GRP-02, GRP-03, GRP-04, GRP-05 |
| 01-10 | Ship Maestro E2E flows verifying every UI-SPEC.md acceptance scenario end-to-end against the running web app: `sign-up.yaml` (AUTH-01), `sign-in-persistence.yaml` (AUTH-02 + D-05), `password-reset.yaml` (AUTH-03), `google-oauth.yaml` (AUTH-04, mocked at Supabase boundary), `profile-edit.yaml` (AUTH-05), `create-group.yaml` (GRP-01), `invite-link-flow.yaml` (GRP-02 + D-12 already-member navigation), `add-placeholder-and-copy-link.yaml` (GRP-03 + D-14 explanatory copy), `claim-signup-flow.yaml` (GRP-04 signed-out path), `claim-signed-in-confirm.yaml` (GRP-04 D-16 full-screen confirm), `revoke-claim.yaml` (GRP-04 D-15 recovery), `members-and-groups-list.yaml` (GRP-05, GRP-06). Includes a `checkpoint:human-verify` at the end for visual regression sign-off. | 4 | 01-07, 01-08, 01-09 | AUTH-01, AUTH-02, AUTH-03, AUTH-04, AUTH-05, GRP-01, GRP-02, GRP-03, GRP-04, GRP-05, GRP-06 |

---

## Wave Structure

**Wave 0 (bootstrap):** 01-01
**Wave 1 (foundation — 4 plans parallel, zero file overlap):** 01-02 (`supabase/`, `types/`), 01-03 (`lib/`), 01-04 (`components/primitives/{Screen,HeaderBar,Button,TextInput,HelperText,LinkText,Banner}.tsx`), 01-05 (`components/primitives/{Avatar,Pill,PillPlaceholder,ListRow,EmptyState,TabBar,Modal,ConfirmScreen,Sheet,Toast}.tsx`)
**Wave 2 (integration — 2 plans parallel):** 01-06 (`lib/hooks/`), 01-07 (`app/_layout.tsx`, `app/(auth)/*`, `app/(authenticated)/{_layout,profile}.tsx`)
**Wave 3 (screens — 2 plans parallel):** 01-08 (`app/(authenticated)/{index,groups/new,groups/[id]/{_layout,chat,expenses,ledger}}.tsx`), 01-09 (`app/(authenticated)/groups/[id]/{members,settings}.tsx`, `app/(join|claim)/*`)
**Wave 4 (E2E verification):** 01-10 (`.maestro/flows/*.yaml`)

**File-ownership audit** (same-wave plans have zero `files_modified` overlap):
- Wave 1: 01-02 owns `supabase/` and `types/`; 01-03 owns `lib/` (excluding `lib/hooks/`); 01-04 owns exactly 7 component files; 01-05 owns exactly 10 component files. Disjoint.
- Wave 2: 01-06 owns `lib/hooks/`; 01-07 owns `app/_layout.tsx`, `app/(auth)/*`, `app/(authenticated)/_layout.tsx`, `app/(authenticated)/profile.tsx`. Disjoint.
- Wave 3: 01-08 owns route files under `app/(authenticated)/index.tsx`, `app/(authenticated)/groups/new.tsx`, `app/(authenticated)/groups/[id]/{_layout,chat,expenses,ledger}.tsx`. 01-09 owns `app/(authenticated)/groups/[id]/{members,settings}.tsx` + `app/join/*` + `app/claim/*`. Disjoint (note: `groups/[id]/_layout.tsx` created in 01-08 defines the tab bar; 01-09 only creates the leaf routes `members.tsx` and `settings.tsx` inside that layout, no shared file).

---

## Requirement Coverage Cross-Check

Every phase requirement must appear in at least one plan's `requirements` frontmatter. This audit confirms it:

| Requirement | Plans that address it | Notes |
|-------------|-----------------------|-------|
| AUTH-01 (email/pw sign-up) | 01-02 (users trigger, D-02 profile row), 01-03 (`signUpWithEmail`), 01-07 (`/sign-up` screen), 01-10 (Maestro `sign-up.yaml`) | End-to-end covered. |
| AUTH-02 (session persistence) | 01-03 (D-05 storage adapter, session listener), 01-07 (`/sign-in` + auth guard), 01-10 (`sign-in-persistence.yaml`) | |
| AUTH-03 (password reset) | 01-03 (`requestPasswordReset` anti-enumeration + `updatePassword`), 01-07 (`/forgot-password`, `/reset-password` universal-link handling per D-06), 01-10 (`password-reset.yaml`) | |
| AUTH-04 (Google OAuth) | 01-03 (`signInWithGoogle` + PKCE + redirect URL), 01-07 (`Or continue with Google` on sign-up + sign-in per D-03), 01-10 (`google-oauth.yaml`) | |
| AUTH-05 (profile display name + avatar) | 01-02 (users table shape), 01-06 (`useProfile`/`useUpdateProfile`), 01-07 (`/profile` screen), 01-10 (`profile-edit.yaml`) | |
| GRP-01 (create group + settle-up currency) | 01-02 (groups table + `create_group_with_creator` RPC), 01-03 (currency list + Zod validation), 01-06 (`useCreateGroup`), 01-08 (`groups/new` screen), 01-10 (`create-group.yaml`) | |
| GRP-02 (invite link) | 01-02 (`group_invite_links` table + revoke/rotate SQL), 01-06 (`useRotateInviteLink`), 01-09 (invite sheet + settings revoke UI + `/join/[token]` public preview per D-07), 01-10 (`invite-link-flow.yaml`) | |
| GRP-03 (add placeholder by name) | 01-02 (`group_members` with nullable `user_id` + auto-generate `member_claim_links` trigger), 01-06 (`useAddPlaceholder`), 01-09 (Add-someone-by-name flow + post-add Copy-claim-link confirmation with D-14 explanatory copy), 01-10 (`add-placeholder-and-copy-link.yaml`) | |
| GRP-04 (claim placeholder without duplicating) | 01-02 (`claim_placeholder` SECURITY DEFINER RPC + first-come-first-claim race guard), 01-06 (`useClaimPlaceholder` + `useRevokeClaim`), 01-09 (`/claim/[token]` signed-out sign-up path per D-13 + `/claim/[token]/confirm` full-screen confirm per D-16 + Group settings revoke per D-15), 01-10 (`claim-signup-flow.yaml`, `claim-signed-in-confirm.yaml`, `revoke-claim.yaml`) | |
| GRP-05 (view group members) | 01-02 (RLS on `group_members`), 01-06 (`useGroupMembers`), 01-09 (Members screen per D-20 with placeholder pill), 01-10 (`members-and-groups-list.yaml`) | |
| GRP-06 (list all groups user belongs to) | 01-02 (RLS + join view), 01-06 (`useGroups`), 01-08 (Groups list per D-18 with currency chip), 01-10 (`members-and-groups-list.yaml`) | |

**No unaddressed requirements. No plan has an empty `requirements` field except 01-01 (Wave 0 toolchain) and 01-04/01-05 (primitive libraries with no direct requirement — they are consumed by later plans that DO carry the requirement IDs, matching the interface-first ordering pattern).**

---

## Decision Coverage Cross-Check

Every locked decision D-01..D-21 from `01-CONTEXT.md` maps to a plan that implements it. Deferred Ideas (admin role split, cross-group self-claim, adder-approves workflow, group covers/colors, notification badges, leave-group UX, password-strength meter) do NOT appear in any plan.

| Decision | Implemented in |
|----------|----------------|
| D-01 post-signup lands on Groups + empty-state CTA | 01-07 (post-signup redirect), 01-08 (Groups empty state) |
| D-02 display name inline at signup + initials avatar until image | 01-02 (`users.display_name` NOT NULL), 01-03 (Zod schema), 01-07 (sign-up form), 01-05 (`Avatar` initials fallback) |
| D-03 email/pw primary, Google secondary | 01-07 (sign-up + sign-in screen layout) |
| D-04 dismissible verify-email banner | 01-05 (`Banner` primitive) + 01-07 (banner wired in `(authenticated)` layout) |
| D-05 verified→persistent, unverified→ephemeral session | 01-03 (conditional storage adapter), 01-07 (auth-state listener sets flag) |
| D-06 in-app `/reset-password` universal-link | 01-03 (redirect URL builder), 01-07 (`/reset-password` route + silent redirect on submit) |
| D-07 invited-user public preview page | 01-09 (`/join/[token]` public route) |
| D-08 group opens on Chat tab, empty state with `Invite people` CTA | 01-08 (in-group `_layout.tsx` defaults to Chat, empty-state screen) |
| D-09 two link types (reusable + per-placeholder claim) | 01-02 (both tables), 01-09 (both URL surfaces) |
| D-10 reusable link valid until revoked, any member can rotate | 01-02 (`group_invite_links` + RLS), 01-09 (Group settings revoke) |
| D-11 peer model — any member invites/adds/revokes | 01-02 (RLS policies allow any `group_members` row), 01-09 (UI enables actions for all members) |
| D-12 already-member reusable link click = pure navigation | 01-09 (`/join/[token]` handler branches on membership) |
| D-13 per-placeholder claim link auto-claims via `UPDATE group_members SET user_id` | 01-02 (`claim_placeholder` RPC), 01-09 (`/claim/[token]` signed-out sign-up flow) |
| D-14 explanatory copy near Copy-claim-link button | 01-09 (Members Copy-claim-link + post-add screen include word-for-word UI-SPEC.md copy) |
| D-15 wrong-hands: revoke unlinks + regenerates link | 01-02 (RPC composition), 01-06 (`useRevokeClaim`), 01-09 (Group settings) |
| D-16 already-signed-in claim = full-screen confirm | 01-05 (`ConfirmScreen` primitive), 01-09 (`/claim/[token]/confirm` route) |
| D-17 edit placeholder: any member can rename/delete unclaimed; only claimant renames themselves; audit-logged | 01-02 (audit-trail insert in RPC), 01-06 (`useRenamePlaceholder`, `useDeletePlaceholder`), 01-09 (Members tap-to-reveal actions) |
| D-18 Groups list = vertical WhatsApp/iMessage-native list with currency chip | 01-05 (`ListRow` + `Pill`), 01-08 (Groups list screen) |
| D-19 bottom tab bar Chat/Expenses/Ledger/Members with Expenses+Ledger grayed | 01-05 (`TabBar`), 01-08 (in-group `_layout.tsx`) |
| D-20 Members = single flat alpha list with placeholder pill + tap-to-reveal actions | 01-05 (`PillPlaceholder` + `ListRow` accordion), 01-09 (Members screen) |
| D-21 top-level shell = Groups list + top-right profile icon; no top-level tab bar | 01-07 (`(authenticated)/_layout.tsx`), 01-08 (Groups list header) |

---

## Notes for the Chunked Plan-Phase Follow-Ups

- **Interface-first ordering:** 01-04 and 01-05 land primitives before 01-07/01-08/01-09 consume them. 01-06 lands data hooks before 01-08/01-09 consume them. 01-02 lands `types/database.types.ts` which 01-03/01-06 both depend on (this is already noted in 01-03's frontmatter).
- **Autonomous flags:** 01-01 autonomous. 01-02 autonomous:false (checkpoint for schema push). 01-03/04/05/06 autonomous. 01-07/08/09 autonomous unless a UI decision surfaces during planning that needs `checkpoint:human-verify`. 01-10 autonomous:false (final visual sign-off checkpoint).
- **Scope compliance:** No plan implements a Deferred Idea from 01-CONTEXT.md. No plan reduces a Locked Decision to a "v1"/"static"/"placeholder" version.
- **CLAUDE.md GSD workflow enforcement respected:** every plan lands via GSD execute-plan, no direct edits outside a plan.

---

## OUTLINE COMPLETE

**Plan count:** 10 (3 existing on disk: 01-01, 01-02, 01-03; 7 new: 01-04, 01-05, 01-06, 01-07, 01-08, 01-09, 01-10)
**Wave count:** 4 (Wave 0 bootstrap; Wave 1 foundation with 4 parallel plans; Wave 2 integration with 2 parallel plans; Wave 3 screens with 2 parallel plans; Wave 4 E2E)
**Every phase requirement (AUTH-01..05, GRP-01..06) appears in at least one plan.**
**All 21 locked decisions (D-01..D-21) mapped to at least one implementing plan.**
**Every same-wave plan pair has zero `files_modified` overlap.**
