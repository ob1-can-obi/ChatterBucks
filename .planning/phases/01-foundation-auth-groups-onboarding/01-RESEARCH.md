# Phase 1: Foundation — Auth, Groups & Onboarding - Research

**Researched:** 2026-07-14
**Domain:** Greenfield Expo SDK 57 + React Native Web + Supabase (Postgres 17) foundation with money-safe schema bedrock, Supabase Auth (email/password + Google OAuth), and a two-link invite system (reusable group link + per-placeholder claim link) built on `group_members.id` indirection.
**Confidence:** HIGH — every version and Supabase pattern verified live against npm registry and Supabase official docs on 2026-07-14; every upstream architectural decision (integer minor units, `group_members` indirection, reserved FX columns, append-only audit table) is inherited verbatim from CONTEXT.md and the project-level research (SUMMARY.md, ARCHITECTURE.md, STACK.md, PITFALLS.md), all of which are HIGH-confidence documents.

## Summary

Phase 1 is a greenfield bootstrap of a **web-first Expo SDK 57 + Expo Router + React Native Web (TypeScript) app** talking to a **Supabase project on Postgres 17** using `@supabase/supabase-js@2.110.3`. Every architectural decision — the stack, the schema shape, the money-safety invariants, the two link types, the peer permissions model, first-come-first-claim, session persistence tied to verification — is **already locked upstream in `01-CONTEXT.md`, `.planning/research/SUMMARY.md`, `.planning/research/ARCHITECTURE.md`, and `./CLAUDE.md`**. Nothing in this phase is exploratory; this research is a prescriptive execution surface for the planner.

The single most important discipline in this phase is **front-loading four schema decisions the product will not fully exercise until Phase 3 or 8**: integer minor units (`bigint`/`numeric(12,0)`) even in the reserved FX columns, `group_members.id` indirection with nullable `user_id`, reserved-but-unused FX columns on `expenses`, and an append-only `expense_history` audit table. These are cheap on day one and migration-expensive after real financial rows exist. The second most important discipline is **RLS on every table from day one, no exceptions** — Supabase since 2026-05-30 defaults new tables to *not* auto-exposed via the Data API, so plans must explicitly grant Data API access (or route through RLS-scoped views/Edge Functions) as part of each migration.

**Primary recommendation:** Scaffold with `npx create-expo-app@latest chatterbucks --template blank-typescript` (Expo Router preinstalled at SDK 57), install the exact locked stack, land one initial migration establishing all Phase 1 tables + reserved-for-Phase-3-and-8 tables under RLS, wire Supabase Auth (email/password + Google OAuth) with an `on_auth_user_created` trigger writing a `public.users` profile row, and build the ~13 screens the UI-SPEC inventories on top of ~13 hand-built NativeWind primitives. The `group_members.id` indirection pattern is the load-bearing detail — every future financial row will reference `group_members(id)`, never `users(id)`, so getting this row shape right in Phase 1 makes placeholder-claim a single-row UPDATE in Phase 3 instead of a data migration.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Onboarding Flow:**
- **D-01 — Post-signup landing (no invite):** Sign-up → Groups list. No forced create-group step, no tour. The empty state on Groups is a big "Create a group" CTA. First aha moment is the user's own decision to create.
- **D-02 — Profile fields at sign-up:** Display name is required inline on the sign-up form (single form: email + password + display name). Avatar is optional, uploadable later from the profile screen. Initials-based avatar shown until an image is uploaded.
- **D-03 — Auth method visual priority:** Email/password form is primary; "Or continue with Google" appears as a secondary option below it.
- **D-04 — Email verification:** Not required to create/join a group. A dismissible verify banner is shown across the app until confirmation.
- **D-05 — Session persistence tied to verification state:** Verified accounts stay signed in effectively forever (rolling refresh — Supabase default: ~1h access token auto-refreshed by a long-lived refresh token, rotated on use). Unverified accounts must re-sign-in every time the app is reopened (session does not persist across app close). This gives verification a real user benefit and caps typo-email account persistence.
- **D-06 — Password reset flow:** Emailed reset link opens an in-app `/reset-password` route with a new-password form; user is auto-signed-in on submit. No Supabase-hosted reset UI. Reset link is a universal link so it works identically web-first now and native later.
- **D-07 — Invited-user first-run (via invite link, not signed up yet):** Public preview page shows group name + inviter identity ("Sarah invited you to Trip to Japan"). CTA → sign-up form (display name pre-filled from placeholder if the link is a per-placeholder claim link) → auto-lands inside the group.
- **D-08 — Empty group first-view (group creator):** Group opens on the Chat view (Chat is the group's home view). Empty state shows prominent "Invite people" CTA and a smaller "Add someone by name" secondary link.

**Invite Link Mechanics:**
- **D-09 — Two link types:** (1) One **reusable group link** per group, Discord-style; (2) **per-placeholder claim links** generated when someone is added by name — accepting a claim link auto-claims that specific placeholder's identity + expense history.
- **D-10 — Reusable link lifetime:** Valid until manually revoked. No expiration, no use cap. Any member can revoke/rotate the link from group settings.
- **D-11 — Invite/add/revoke permissions:** Peer model — any group member can copy the reusable link, add placeholder members, generate per-placeholder claim links, and revoke/rotate the reusable link. No admin/owner role split in Phase 1.
- **D-12 — Already-a-member clicks the reusable link:** Deep-link directly into the group. No join action, no confirmation modal, no toast — treat as pure navigation.

**Placeholder → Real Account Claim:**
- **D-13 — Primary claim path (per-placeholder claim link):** Unique per-placeholder link tied to specific `group_members.id`. Recipient signup auto-claims via `UPDATE group_members SET user_id = ? WHERE id = ?`.
- **D-14 — Explanatory copy on the claim link UI:** Short helper string explains what the link does near the "Copy claim link" button.
- **D-15 — Wrong-hands claim handling:** First-come-first-claim, revocable. Any group member can revoke — unlinks account, resets placeholder to unclaimed, invalidates used link, generates new claim link.
- **D-16 — Already-signed-in user clicks a claim link:** Full-screen explicit confirmation — "Claim Bob's identity in [Group]? His existing expenses will become yours." — with clear yes/no.
- **D-17 — Editing unclaimed placeholders:** Any group member can rename or delete an unclaimed placeholder. Once claimed, only the claimant can edit their own display name. Rename/delete actions are recorded in audit trail.

**Member/Group List Surface:**
- **D-18 — Groups list (top-level home):** Vertical list, WhatsApp/iMessage-native shape. Each row: group name, member count or activity preview, settle-up currency chip. Sorted by most-recent-activity by default. No card grid, no cover colors.
- **D-19 — In-group navigation shell:** Bottom tab bar inside group scope with four tabs: **Chat** (home, Phase 1 stub), **Expenses**, **Ledger**, **Members**. Expenses and Ledger grayed/"coming soon" in Phase 1.
- **D-20 — Members view (in-group):** Single flat member list sorted alphabetically. Unclaimed placeholders marked with inline pill "○ not signed up". Tapping placeholder reveals: **Copy claim link**, **Rename**, **Delete**.
- **D-21 — Top-level app shell:** Minimal — Groups list is primary; Profile/Settings icon in top-right opens profile screen. No top-level bottom tab bar.

### Claude's Discretion

- Rate-limits and abuse controls on link creation, signup, and claim endpoints. Choose reasonable Supabase defaults; document in plan.
- Exact URL shape for reusable group links and per-placeholder claim links (subdomain vs path segment, opaque token vs signed JWT). Optimize for shortness (SMS-friendly) and non-guessability. No length preference from user.
- Placeholder-member `status` enum values beyond claimed/unclaimed (e.g., soft-deleted, revoked). Introduce only what Phase 1 flows require.
- Exact form/UI polish for password strength requirements, error messaging, keyboard-avoiding view behavior.
- Whether display-name uniqueness is enforced per group. Recommendation: "no uniqueness enforcement — two Bobs is a real trip scenario."

### Deferred Ideas (OUT OF SCOPE)

- **Admin/owner role split** (D-11 chose peer model) — revisit as v2 permissions feature.
- **Cross-group placeholder self-claim** ("You might be one of these placeholders") — explicitly rejected in favor of per-link claim.
- **Adder-approves-each-claim workflow** — rejected in favor of first-come-first-claim + revoke.
- **Group covers / colors / emoji** — v1.x polish, not Phase 1.
- **Notification badges** — deferred to Phase 2+ (chat) / Phase 6+ (AI pings).
- **Leave-group action UX placement** — assume Members-tab overflow menu; refine when relevant.
- **Password strength meter, wrong-password lockout, brute-force protection specifics** — standard Supabase Auth defaults for Phase 1.
- **Apple Sign-In** — v2 concern per REQUIREMENTS.md NAT-03; not a Phase 1 blocker since web-first.
- **Chat, expense CRUD, ledger math, FX conversion, presence/typing, AI participant** — schema anticipates them, code does not implement them in Phase 1.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| AUTH-01 | User can sign up with email and password | Supabase Auth `signUp({ email, password, options: { data: { display_name } } })` — writes to `auth.users`, `on_auth_user_created` trigger writes `public.users` profile row with display_name from raw_user_meta_data. See "Supabase Auth Integration" section. |
| AUTH-02 | User can sign in and stay signed in across sessions and page refreshes | Supabase Auth `signInWithPassword` + `autoRefreshToken: true`. Session persistence gated by verification state per D-05: verified → `persistSession: true` with `expo-secure-store` adapter; unverified → in-memory session only (does not survive app close). See "Session Persistence Strategy" section. |
| AUTH-03 | User can reset a forgotten password via email link | Supabase Auth `resetPasswordForEmail(email, { redirectTo: universalLink('/reset-password') })` → deep link opens `/reset-password?token=…` → `updateUser({ password })` → auto-signed-in. See "Password Reset Flow" section. |
| AUTH-04 | User can sign in with Google (OAuth) | Supabase Auth `signInWithOAuth({ provider: 'google', options: { redirectTo, skipBrowserRedirect: false } })`. Web-first: use PKCE flow (Supabase default). See "Google OAuth Configuration" section. |
| AUTH-05 | User has a profile with a display name (and optional avatar) | `public.users` table with `display_name` (required), `avatar_url` (nullable). Avatar upload uses `expo-image-picker` → Supabase Storage `avatars` bucket → public URL written to `avatar_url`. See "Data Model" section. |
| GRP-01 | User can create a trip/group with a name and a chosen settle-up currency | `groups` table with `name`, `settlement_currency char(3)`, `created_by uuid REFERENCES public.users(id)`. Insert paired with `group_members` insert for creator. RLS: authenticated users can INSERT; SELECT gated by membership. |
| GRP-02 | User can invite others to a group via a shareable invite link | `group_invites` table with reusable-link token (one active per group). Route: `/join/:groupToken`. Rotate = insert new active row + mark old inactive. RLS: any group member can INSERT/UPDATE. See "Invite Link Mechanics" section. |
| GRP-03 | User can add a person to a group by name (placeholder member) | `group_members` insert with `user_id = NULL`, `display_name = '{name}'`, `status = 'placeholder'`. Simultaneously generate per-placeholder `member_claim_links` row. RLS: any group member can INSERT. |
| GRP-04 | A placeholder member can later be claimed/linked to a real account without losing expense history | `member_claim_links` table with unique token per `group_members.id`. Signup or already-signed-in flow → `UPDATE group_members SET user_id = auth.uid(), status = 'claimed' WHERE id = ?`. Revoke: reset `user_id = NULL`, invalidate link, generate new. See "Placeholder Claim Flow" section. |
| GRP-05 | User can view a group's members | `SELECT * FROM group_members WHERE group_id = ?` joined with `public.users` for real members. Sort alphabetically by `COALESCE(users.display_name, group_members.display_name)`. RLS: only members can SELECT. |
| GRP-06 | User can see a list of all groups they belong to | `SELECT groups.* FROM groups JOIN group_members ON group_members.group_id = groups.id WHERE group_members.user_id = auth.uid()`. Sorted by `groups.updated_at DESC` (most recent activity). |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

The following are **locked directives** from `./CLAUDE.md`. Any deviation must be explicitly justified in the plan:

- **Stack (locked):** Expo SDK 57 + React Native 0.86 + React 19.2 + Expo Router 57 + NativeWind 4.2.6 + Supabase Postgres 17 + `@supabase/supabase-js` 2.110.3 + `expo-image` 57 + `expo-image-picker` 57.0.2 + `@shopify/flash-list` 2.3.2 + `zustand` 5.0.14 + `@tanstack/react-query` 5.101.2 + `zod` 4.4.3 + `dinero.js` 2.0.2 + `react-native-url-polyfill` 3.0.0 + `expo-secure-store` 57.0.0 + `@react-native-async-storage/async-storage` 3.1.1. TypeScript 5.9.x baseline (7.0.2 permitted after `expo-doctor`/lint/CI spike).
- **Web-first architecture** — every screen must render correctly under React Native Web via Expo Router. No raw DOM elements (`<div>`, `<p>`) outside `.web.tsx` files.
- **Money = integer minor units** everywhere. `bigint`/`numeric(12,0)` in Postgres, never `float`/`double`. Applies even to reserved FX columns Phase 1 does not populate.
- **New Architecture (Fabric/TurboModules/JSI) is mandatory** from SDK 55+ — every native module must be New Architecture-compatible.
- **Do NOT use NativeWind v5** — it is npm `preview` tag only. Use 4.2.6.
- **Do NOT add `zod-to-json-schema`** — unmaintained, no Zod v4 support. Use Zod v4's native `z.toJSONSchema()`.
- **Do NOT add a second API layer (tRPC/GraphQL)** in front of Supabase for basic CRUD — use `supabase-js` typed client directly. Reserve Edge Functions for custom server logic (Phase 4+ Claude calls, Phase 8 FX cron).
- **Assume new Supabase tables are NOT auto-exposed to Data API** — explicitly grant Data API access (or route through RLS-scoped views/Edge Functions) as part of each migration. Default changed 2026-05-30.
- **shadcn does not apply** (per 01-UI-SPEC.md) — hand-build NativeWind primitives instead.
- **GSD Workflow Enforcement:** All file changes must go through a GSD command; direct edits outside a GSD workflow are forbidden unless explicitly bypassed.

## Architectural Responsibility Map

Every Phase 1 capability mapped to the tier that primarily owns it. The planner uses this to sanity-check that no capability is misassigned (e.g., no auth logic accidentally landing in the browser tier).

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Sign-up / sign-in / password reset (email + Google) | Supabase Auth (managed) | Client (form UI, session bootstrap) | Auth is a managed subsystem; client only holds forms + calls SDK methods + persists session token via `expo-secure-store`. |
| `on_auth_user_created` → `public.users` profile row | Database (trigger) | — | Must run atomically at signup; a client-side "then insert profile" call is subject to race and partial failure. Trigger is standard Supabase pattern. |
| Session persistence gated by verification state (D-05) | Client (SDK config) | Supabase Auth (verification state source) | The rule "verified stays, unverified goes on close" is a client-side storage-adapter choice — pass a conditional storage adapter to the Supabase client. |
| Groups list / group creation / member list / profile screen | Client (Expo Router screens) | Supabase Postgres (via `supabase-js`) | Straight CRUD over PostgREST-generated API — no server layer needed. RLS enforces access. |
| Reusable group invite link generation + revoke/rotate | Client → Postgres (RLS-gated INSERT/UPDATE) | — | Peer permissions model (D-11) means any group member can call — RLS policy checks membership. Token generation via `pgcrypto`'s `gen_random_bytes` (server-side) to guarantee non-guessability. |
| Per-placeholder claim link generation | Database (trigger on `group_members` insert) | Client (reads and displays link) | Token must be created deterministically on placeholder insert; trigger avoids "who is responsible for creating the link" ambiguity. Alternative: client generates, but trigger is more robust to future callers (Phase 4 AI worker will also add placeholders). |
| Placeholder claim (via link, signed-out flow) | Client (sign-up + claim) → Database (transaction) | Supabase Auth | Sign-up completes → single txn: `UPDATE group_members SET user_id = auth.uid(), status = 'claimed' WHERE id = ?` scoped by validated claim token. |
| Placeholder claim (via link, already-signed-in flow) | Client (full-screen confirm per D-16) → Database (transaction) | — | Full-screen confirm before the UPDATE; token validated server-side (RLS + explicit SECURITY DEFINER function). |
| Revoke claim / rotate reusable link | Client (settings UI) → Database (UPDATE) | — | Peer permissions; RLS gates on membership. |
| Universal-link routing (`/reset-password`, `/join/:token`, `/claim/:token`) | Expo Router (client) | EAS Hosting (web deploy) | Phase 1 is web-first — routes resolve as direct URLs. Native universal-link setup (`.well-known/apple-app-site-association`) deferred to native phase per PROJECT.md. |
| Row-Level Security on every table | Database (Postgres policies) | — | RLS is the *only* authorization layer for the direct-supabase-js pattern; without it, membership boundaries do not exist. |
| Avatar upload | Client (`expo-image-picker` + `expo-image-manipulator`) → Supabase Storage | Database (write `avatar_url` to `public.users`) | Standard Storage upload flow; RLS on the `avatars` bucket ensures a user can only write their own. |

## Standard Stack

### Core

All versions verified live against `npm view <pkg> version` on 2026-07-14 [VERIFIED: npm registry]. Every version matches the STACK.md picks exactly — no drift since 2026-07-13 research.

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `expo` | 57.0.4 | Managed React Native framework (build, EAS, native modules) | Expo SDK 57 is the current stable dist-tag as of 2026-07-14 [VERIFIED: `npm view expo version`]. Bundles React Native 0.86 + React 19.2. Mandatory New Architecture. |
| `expo-router` | 57.0.4 | File-based navigation, identical on web/native | Metro bundles both web and native as of SDK 54+ — one bundler, one router config. Static rendering to HTML deployable via EAS Hosting. [CITED: STACK.md §Core Technologies, verified against expo.dev/changelog] |
| `react-native` | 0.86.0 | Native UI runtime | Bundled by Expo 57; do not hand-pin. [VERIFIED: `npm view react-native version`] |
| `react` / `react-dom` | 19.2.7 | UI library | Ships with RN 0.86/Expo 57. [VERIFIED: `npm view react version`] |
| `react-native-web` | current per `expo install` | Web target for RN components | Adds ~30-40KB gzipped over bare React DOM — acceptable for an authenticated app. [CITED: STACK.md §1] |
| `typescript` | 5.9.x baseline (7.0.2 permitted) | Type safety across client + Edge Functions + tool schemas | 7.0.2 is npm `latest` as of 2026-07-14 [VERIFIED]. Metro strips types via Babel not `tsc`, so bundler risk is low — but verify `typescript-eslint` + CI before upgrading. Recommend: start on 5.9.x for Wave 0, spike TS 7 within Phase 1 if time permits. [CITED: STACK.md §Core Technologies, MEDIUM confidence on ecosystem catch-up] |
| `@supabase/supabase-js` | 2.110.3 | Client SDK for Postgres + Auth + Storage + Realtime + Edge Functions | Current stable. Requires `react-native-url-polyfill` (import at app entry) + a storage adapter on RN. [VERIFIED: `npm view @supabase/supabase-js version`] |
| Postgres (managed by Supabase) | 17 | Relational DB — ledger, audit trail, RLS | Supabase default 2026 (PG14 deprecated 2026-07-01). [CITED: STACK.md §Core Technologies] |
| `nativewind` | 4.2.6 (stable) | Tailwind-utility styling shared native+web | **Do NOT use v5** — only npm `preview` tag. [VERIFIED: `npm view nativewind version` returns 4.2.6] |
| `tailwindcss` | 4.3.2 (managed by `expo install`) | Underlying utility CSS engine | [VERIFIED: `npm view tailwindcss version`] |
| `zod` | 4.4.3 | Runtime schema validation (form validation, invite token shapes, future tool schemas) | v4 ships `z.toJSONSchema()` — single source of truth for schemas. Do NOT add `zod-to-json-schema`. [VERIFIED: `npm view zod version`] |
| `dinero.js` | 2.0.2 | Currency-safe monetary arithmetic (installed but unused in Phase 1) | Install now to lock the pattern; Phase 3 uses it. [VERIFIED: `npm view dinero.js version`] |

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `zustand` | 5.0.14 | Client-side state (auth session slice, verify-email banner dismissed state, current-group-id) | Default for RN state in 2026 — 1.2KB, no boilerplate. Pair with TanStack Query. [VERIFIED] |
| `@tanstack/react-query` | 5.101.2 | Server-state caching, mutations, pagination (groups list, members list, invite link fetches) | Use for anything fetched via `supabase-js`. In Phase 2+, feed Realtime events into cache via `queryClient.setQueryData`. [VERIFIED] |
| `@shopify/flash-list` | 2.3.2 | Virtualized lists (Groups list, Members list) | Even in Phase 1, use FlashList from day one for Groups list and Members list — a Groups list can accumulate 20+ groups and Members list can hit 10+. v2 dropped `estimatedItemSize` requirement. [VERIFIED] |
| `expo-image` | 57.0.0 | Image rendering/caching (avatars) | Use instead of RN core `Image` for caching. [VERIFIED] |
| `expo-image-picker` | 57.0.2 | Avatar capture (camera/gallery), full web support | Web support matters for Phase 1's phone-web-first plan. [VERIFIED] |
| `expo-image-manipulator` | 57.0.2 | Client-side resize before avatar upload | Installed now for the pattern; Phase 5 uses it for receipts. Convert iOS HEIC → JPEG (Supabase Storage accepts all, but downstream Claude vision in Phase 5 only accepts JPEG/PNG/GIF/WebP). [VERIFIED] |
| `react-native-url-polyfill` | 3.0.0 | `URL`/`fetch` polyfill for Supabase client on RN | Import once at app entry (before any Supabase call). Non-optional for RN. [VERIFIED] |
| `@react-native-async-storage/async-storage` | 3.1.1 | Storage adapter (unverified sessions, non-credential data) | Bundled with Supabase quickstart. Use `expo-secure-store` for the session token specifically. [VERIFIED] |
| `expo-secure-store` | 57.0.0 | Verified-user session token persistence | Use for the auth credential (session refresh token) on verified users; more secure than AsyncStorage (Keychain on iOS, EncryptedSharedPreferences on Android). Web fallback: localStorage. [VERIFIED] |
| `date-fns` | 4.4.0 | Date formatting (group created-at, message-timestamp placeholders) | Lighter than Moment/Luxon; use native `Intl` for currency formatting on the currency chip. [VERIFIED] |
| `@sentry/react-native` | 8.18.0 (with `@sentry/react-native/expo` config plugin) | Crash reporting + perf monitoring | Verify native init wires up correctly — a JS-only install gives false-sense coverage. Optional in Phase 1 but recommended before Phase 2. [VERIFIED] |
| `eslint-config-expo` | 57.0.0 + `prettier` | Lint/format | Expo's own config as base, do not hand-roll. [VERIFIED] |

### Development Tools

| Tool | Purpose | Notes |
|------|---------|-------|
| EAS Build / EAS Submit / EAS Update | Native builds, OTA updates (future) | Not exercised in Phase 1 (web-first), but scaffolding accepts it out of the box. |
| EAS Hosting | Deploy static-rendered web target | Deploy target for the phone-dimension web app. |
| `expo-doctor` | Pre-flight dependency/config sanity check | Run in CI on every PR; catches Architecture mismatches. Mandatory before SDK upgrades. |
| Jest + React Native Testing Library | Unit/component tests | Standard RN testing pair; works across native/web. |
| Maestro | E2E testing (sign-up, create-group, invite-link claim flows) | YAML-driven, lower maintenance than Detox for a small team. Recommended for Phase 1 sign-up + claim-link E2E. |
| Supabase CLI (`supabase/cli`) | Local dev DB, migrations, generated types | `supabase gen types typescript --project-id <id>` generates typed Postgres client — mandatory for `supabase-js` type safety. |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Supabase | Convex + Clerk | Convex's TS-native reactive queries are appealing but less natural fit for relational ledger/audit; adds second vendor for auth. Rejected upstream in SUMMARY.md. |
| Supabase Realtime (deferred to Phase 2) | Stream Chat | Stream is $499/mo starting; wait until post-revenue and only if chat UI polish is limiting. |
| Expo/RN Web | Bare RN + manual RNW config | Loses EAS. Only if a native module Expo can't accommodate blocks you. |
| Hand-built primitives | shadcn/ui | shadcn is React web only — breaks native build. Rejected in UI-SPEC. |
| `@react-native-async-storage/async-storage` for session token | `expo-secure-store` | AsyncStorage is unencrypted; session refresh token is a credential — use SecureStore. Decision applies conditionally per D-05. |
| `zod-to-json-schema` | Zod v4 `z.toJSONSchema()` | The third-party package is unmaintained and has no Zod v4 support. Locked in CLAUDE.md. |

### Installation

Exact command sequence for Phase 1 Wave 0:

```bash
# Scaffold (Expo SDK 57, TypeScript template, Expo Router preinstalled)
npx create-expo-app@latest chatterbucks --template blank-typescript

cd chatterbucks

# Core cross-platform / navigation (verify pins match Expo SDK 57)
npx expo install expo-router react-native-web react-dom

# Supabase client + RN plumbing
npm install @supabase/supabase-js
npx expo install @react-native-async-storage/async-storage expo-secure-store react-native-url-polyfill

# Money math (installed now, unused until Phase 3)
npm install dinero.js

# Validation + schemas
npm install zod

# State + data
npm install zustand @tanstack/react-query

# Chat/list performance + styling
npx expo install @shopify/flash-list
npm install nativewind@4.2.6  # PIN — do not let a range pull v5-preview
npx expo install tailwindcss

# Avatar upload
npx expo install expo-image expo-image-picker expo-image-manipulator

# Dates
npm install date-fns

# Error tracking (optional in Phase 1)
npx expo install @sentry/react-native

# Dev dependencies
npm install -D typescript@5.9 @types/react eslint eslint-config-expo prettier
npm install -D jest @testing-library/react-native
npm install -D supabase  # Supabase CLI (or use global install)

# Post-install checks
npx expo-doctor
```

**Version verification:** All package versions above verified against `npm view <pkg> version` on 2026-07-14 [VERIFIED: npm registry]. If any version drifts before Phase 1 execution, planner should re-verify via `npm view` before locking `package.json`.

## Architecture Patterns

### System Architecture Diagram

Phase 1 is a subset of the full ChatterBucks architecture (see `.planning/research/ARCHITECTURE.md` for the complete diagram). Only the components shipped in Phase 1 are shown here:

```
┌──────────────────────────────────────────────────────────────────────┐
│                CLIENT (Expo Router / React Native Web)                │
│                                                                        │
│  (auth)/sign-up      (authenticated)/index          /profile          │
│  (auth)/sign-in            │                             │            │
│  /reset-password           ▼                             │            │
│  /join/:token       Groups list (GRP-06)                 │            │
│  /claim/:token             │                             │            │
│                             ▼                             │            │
│                     /groups/new (GRP-01)                 │            │
│                             │                             │            │
│                             ▼                             │            │
│    /groups/[id]/chat  |  /expenses (grayed) | /ledger (grayed)        │
│                        \  /                                            │
│                         \/                                             │
│                    /groups/[id]/members (GRP-03, GRP-05)              │
│                    /groups/[id]/settings (GRP-02, GRP-04)             │
│                                                                        │
│  Zustand: auth session slice, banner-dismissed, current-group-id     │
│  TanStack Query: groups, members, invites (via supabase-js)          │
└─────────┬────────────────────────────────────────┬──────────────────┘
          │ supabase-js (PostgREST auto-generated)   │ Supabase Auth SDK
          │ + RLS enforcing membership boundaries    │ (email/pw, OAuth,
          ▼                                          │  password reset)
┌──────────────────────────────────────────────────────────────────────┐
│                SUPABASE (managed) — Postgres 17                        │
│                                                                        │
│  auth schema (managed)                 public schema                  │
│  ────────────────────                  ────────────                   │
│  auth.users                            public.users (profile)         │
│      │                                     │                           │
│      └──(trigger)──> on_auth_user_created──┘                          │
│                                                                        │
│                       groups                                          │
│                       group_members  (nullable user_id, D-13 core)    │
│                       group_invites  (reusable link, D-09)            │
│                       member_claim_links  (per-placeholder, D-09)     │
│                                                                        │
│                       messages       (skeleton, CHAT-04 convention)   │
│                       attachments    (skeleton, Phase 2 fills in)     │
│                                                                        │
│                       expenses       (reserved cols, Phase 3 fills)   │
│                       expense_payments  (skeleton)                    │
│                       expense_shares    (skeleton)                    │
│                       expense_citations (skeleton, Phase 4 fills)     │
│                       expense_history   (audit skeleton, Phase 3+)    │
│                       settlements       (skeleton)                    │
│                       fx_rates          (skeleton, Phase 8 fills)     │
│                                                                        │
│  RLS ENABLED ON EVERY TABLE, no exceptions                           │
│  Data API access explicitly granted per table (2026-05-30 default)   │
│                                                                        │
│  Storage: `avatars` bucket (public read, auth-only write, RLS)       │
└──────────────────────────────────────────────────────────────────────┘
```

### Recommended Project Structure

Aligns with `.planning/research/ARCHITECTURE.md` project structure but includes only Phase 1 files:

```
chatterbucks/
├── app.json                       # Expo config (scheme, deep links, splash)
├── app.config.ts                  # or .ts if dynamic values needed
├── package.json
├── tsconfig.json
├── babel.config.js                # NativeWind Babel plugin
├── tailwind.config.js             # Tailwind + NativeWind config
├── metro.config.js                # NativeWind Metro integration
├── global.css                     # Tailwind directives
│
├── app/                           # Expo Router file-based routes
│   ├── _layout.tsx                # Root layout — providers (QueryClient, Zustand init, Supabase, Sentry), URL polyfill import
│   ├── (auth)/                    # Route group — unauthenticated flows
│   │   ├── _layout.tsx            # Redirect to (authenticated) if session exists
│   │   ├── sign-up.tsx            # AUTH-01, AUTH-04, AUTH-05 (D-02)
│   │   ├── sign-in.tsx            # AUTH-02 (D-03)
│   │   ├── forgot-password.tsx    # AUTH-03 request form
│   │   └── reset-password.tsx     # AUTH-03 new-password form (universal link target, D-06)
│   ├── (authenticated)/           # Route group — session-required
│   │   ├── _layout.tsx            # Auth guard — redirect to /sign-in if no session; VerifyBanner (D-04)
│   │   ├── index.tsx              # Groups list (GRP-06, D-18, D-21)
│   │   ├── profile.tsx            # AUTH-05 (D-02)
│   │   └── groups/
│   │       ├── new.tsx            # Create group (GRP-01)
│   │       └── [id]/
│   │           ├── _layout.tsx    # Bottom tab bar (D-19)
│   │           ├── chat.tsx       # Empty state stub (D-08)
│   │           ├── expenses.tsx   # Grayed stub (D-19 "Coming soon")
│   │           ├── ledger.tsx     # Grayed stub (D-19 "Coming soon")
│   │           ├── members.tsx    # GRP-03, GRP-05, D-20
│   │           └── settings.tsx   # GRP-02 (revoke link), GRP-04 (unlink claim)
│   ├── join/
│   │   └── [token].tsx            # Reusable-link preview (GRP-02, D-07, D-12)
│   └── claim/
│       ├── [token].tsx            # Claim-link preview / signup (GRP-04, D-07, D-13)
│       └── [token]/confirm.tsx    # Full-screen already-signed-in confirm (D-16)
│
├── components/                    # Hand-built NativeWind primitives (13 total per UI-SPEC)
│   ├── Screen.tsx
│   ├── Button.tsx
│   ├── TextInput.tsx
│   ├── ListRow.tsx
│   ├── Avatar.tsx
│   ├── Pill.tsx
│   ├── TabBar.tsx
│   ├── Modal.tsx
│   ├── Sheet.tsx
│   ├── Banner.tsx                 # VerifyEmailBanner uses this
│   ├── Toast.tsx
│   ├── EmptyState.tsx
│   └── ConfirmScreen.tsx          # Full-screen destructive confirm (D-16 only)
│
├── lib/                           # Non-UI utilities
│   ├── supabase.ts                # createClient with URL polyfill + conditional storage adapter (D-05)
│   ├── auth.ts                    # signUp/signIn/signOut/resetPassword wrappers + verification-state helpers
│   ├── invites.ts                 # generateInviteToken/validateToken/revokeInvite (server functions if needed)
│   ├── queries/                   # TanStack Query hooks
│   │   ├── useGroups.ts
│   │   ├── useGroup.ts
│   │   ├── useMembers.ts
│   │   └── useInvites.ts
│   ├── mutations/
│   │   ├── useCreateGroup.ts
│   │   ├── useAddPlaceholder.ts
│   │   ├── useClaimPlaceholder.ts
│   │   ├── useRevokeClaim.ts
│   │   ├── useRotateInvite.ts
│   │   └── useUpdateProfile.ts
│   ├── stores/                    # Zustand
│   │   ├── authStore.ts
│   │   └── uiStore.ts             # banner-dismissed, toasts
│   ├── validation/                # Zod schemas
│   │   ├── auth.ts
│   │   ├── group.ts
│   │   └── invite.ts
│   └── constants/
│       ├── currencies.ts          # ISO 4217 list for settle-up currency picker (GRP-01)
│       └── config.ts              # App URL, invite URL prefix
│
├── supabase/                      # Managed by Supabase CLI
│   ├── config.toml
│   ├── migrations/
│   │   └── 20260714000000_phase1_foundation.sql
│   └── functions/                 # Edge Functions (reserved — none needed in Phase 1 if triggers cover it)
│
└── types/
    └── database.types.ts          # Generated via `supabase gen types typescript`
```

**Structure rationale:**
- **Route groups `(auth)` and `(authenticated)`** enforce the auth boundary at the layout level — no per-screen `useAuthGuard()` boilerplate.
- **`groups/[id]/_layout.tsx` owns the tab bar** — the four Phase 1 tabs (chat/expenses/ledger/members) live under this layout, so `_layout.tsx` renders the `TabBar` primitive with active tab derived from `usePathname()`.
- **`lib/supabase.ts` is the ONLY module that calls `createClient`** — every other module imports the singleton. This prevents accidentally creating a second client with a different storage adapter (D-05 requires the storage adapter to swap based on verification state).
- **`lib/mutations/` and `lib/queries/` are named colocated hooks** — TanStack Query prefers this pattern. Each hook wraps a specific `supabase-js` call and exports typed data.
- **`supabase/migrations/` is the source of truth for schema** — never hand-edit tables in the dashboard. Run `supabase db push` in CI.

### Pattern 1: Direct `supabase-js` from client, RLS as sole authorization layer

**What:** Client screens call `supabase-js` methods directly (no tRPC/GraphQL/custom API layer). Every table has RLS enabled with policies that check `auth.uid()` against `group_members.user_id`.

**When to use:** All basic CRUD in Phase 1 — groups list, members list, invite creation, profile update. No custom server logic exists in Phase 1 that would justify Edge Functions (reserved for Phase 4+ Claude calls, Phase 8 FX cron).

**Example (Groups list — GRP-06):**
```typescript
// Source: Supabase official pattern, verified via docs 2026-07-14
// lib/queries/useGroups.ts
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';

export function useGroups() {
  return useQuery({
    queryKey: ['groups'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('groups')
        .select('id, name, settlement_currency, updated_at, group_members(count)')
        .order('updated_at', { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}
```

The `WHERE user_id = auth.uid()` scoping is NOT in this query — it lives in the RLS policy on `groups`:
```sql
-- Source: Supabase RLS docs
CREATE POLICY "Users can view groups they are members of"
  ON groups FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM group_members
      WHERE group_members.group_id = groups.id
        AND group_members.user_id = (SELECT auth.uid())
    )
  );
```

**Anti-pattern to avoid:** Adding a `WHERE user_id = ?` filter in application code. This creates two authorization layers that must stay in sync. RLS-only is the whole point of the direct-supabase-js pattern.

### Pattern 2: Conditional storage adapter for session persistence (D-05)

**What:** The Supabase client is instantiated once with a storage adapter whose behavior depends on the verified state of the current session. Verified → durable storage (`expo-secure-store` on native, `localStorage` on web); unverified → in-memory storage (nothing survives app close).

**When to use:** Session persistence gated by any per-user condition. In Phase 1, D-05 makes this a first-class requirement.

**Example:**
```typescript
// Source: Supabase Auth docs + custom adapter pattern
// lib/supabase.ts
import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// Runtime-switchable storage — verified users get durable, unverified get in-memory
const memoryStore = new Map<string, string>();

const conditionalStorage = {
  getItem: async (key: string) => {
    // Consult session verification state (populated at signIn/refresh)
    if (isCurrentSessionVerified()) {
      if (Platform.OS === 'web') return localStorage.getItem(key);
      return await SecureStore.getItemAsync(key);
    }
    return memoryStore.get(key) ?? null;
  },
  setItem: async (key: string, value: string) => {
    if (isCurrentSessionVerified()) {
      if (Platform.OS === 'web') return localStorage.setItem(key, value);
      return await SecureStore.setItemAsync(key, value);
    }
    memoryStore.set(key, value);
  },
  removeItem: async (key: string) => {
    if (Platform.OS === 'web') localStorage.removeItem(key);
    else await SecureStore.deleteItemAsync(key);
    memoryStore.delete(key);
  },
};

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: conditionalStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: Platform.OS === 'web', // required for OAuth redirect + password-reset link on web
  },
});
```

**`isCurrentSessionVerified()` reads from a Zustand store updated by an `onAuthStateChange` listener** — when Supabase Auth reports a verified email, flip the flag and migrate the token from memory → SecureStore.

**Alternative considered:** Two `createClient` instances (one memory, one secure), swapping at verification time. Rejected — swapping clients mid-session risks losing the current session state and complicates the singleton import pattern.

### Pattern 3: Trigger-based profile row creation (AUTH-01, AUTH-05)

**What:** A Postgres trigger on `auth.users` inserts a corresponding `public.users` profile row atomically at signup. Display name comes from `raw_user_meta_data.display_name` (set by the client via `signUp({..., options: { data: { display_name } }})`).

**When to use:** Any signup flow where profile data must exist by the time the session is valid. Alternative (client-side "then insert") is subject to race and partial failure.

**Example:**
```sql
-- Source: Supabase official docs (supabase.com/docs/guides/auth/managing-user-data)
-- verified via WebFetch 2026-07-14
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.users (id, display_name, avatar_url)
  VALUES (
    new.id,
    COALESCE(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)),
    NULL
  );
  RETURN new;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();
```

**Warning from official docs (verbatim):** *"If the trigger fails, it could block signups, so test your code thoroughly."* Plan MUST include a test that exercises the trigger with (a) valid metadata, (b) missing display_name (fallback to email prefix), (c) Google OAuth where display_name comes from `raw_user_meta_data.full_name` — verify all three paths write a row.

### Pattern 4: `group_members.id` indirection (D-13, core of upstream architecture)

**What:** Every future financial row (Phase 3+) references `group_members(id)`, never `users(id)`. `group_members.user_id` is nullable — placeholder members exist as first-class `group_members` rows with no `users` row.

**When to use:** Any product where "people in a financial ledger" ≠ "people with accounts." Required by GRP-03 + GRP-04.

**Example schema shape:**
```sql
CREATE TABLE public.group_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  user_id UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,  -- NULLABLE
  display_name TEXT NOT NULL,        -- always present, even for claimed members
  status TEXT NOT NULL DEFAULT 'placeholder' CHECK (status IN ('claimed', 'placeholder')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  claimed_at TIMESTAMPTZ NULL,       -- non-null iff status = 'claimed'

  -- Unique per group: a real user can only be one member of a group
  UNIQUE (group_id, user_id) -- Postgres treats multiple NULLs as distinct, so this doesn't block placeholders
);

CREATE INDEX group_members_group_id_idx ON public.group_members (group_id);
CREATE INDEX group_members_user_id_idx ON public.group_members (user_id) WHERE user_id IS NOT NULL;
```

**Claim operation (GRP-04, D-13):**
```sql
UPDATE public.group_members
SET user_id = auth.uid(),
    display_name = COALESCE(NULLIF(display_name, ''), (SELECT display_name FROM public.users WHERE id = auth.uid())),
    status = 'claimed',
    claimed_at = now()
WHERE id = :placeholder_id
  AND status = 'placeholder';  -- first-come-first-claim guard
```

If zero rows affected, another user already claimed it — return the D-15 error copy to the caller.

### Pattern 5: Per-placeholder claim link generated via trigger (D-13)

**What:** A trigger on `group_members` INSERT (`WHERE status = 'placeholder'`) generates a unique cryptographic token and inserts a `member_claim_links` row. This ensures the link always exists when a placeholder is created, regardless of which caller (client, future AI worker, admin tool) inserted the row.

**Example schema:**
```sql
CREATE TABLE public.member_claim_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_member_id UUID NOT NULL REFERENCES public.group_members(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,           -- URL-safe base64 of gen_random_bytes(24)
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at TIMESTAMPTZ NULL,          -- non-null iff revoked (D-15 recovery)
  claimed_at TIMESTAMPTZ NULL           -- non-null iff used
);

CREATE UNIQUE INDEX member_claim_links_active_per_member_idx
  ON public.member_claim_links (group_member_id)
  WHERE revoked_at IS NULL AND claimed_at IS NULL;

CREATE OR REPLACE FUNCTION public.generate_claim_link()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF new.status = 'placeholder' THEN
    INSERT INTO public.member_claim_links (group_member_id, token)
    VALUES (
      new.id,
      encode(gen_random_bytes(24), 'base64')  -- ~32-char URL-safe token
    );
  END IF;
  RETURN new;
END;
$$;

CREATE TRIGGER on_placeholder_member_created
  AFTER INSERT ON public.group_members
  FOR EACH ROW EXECUTE PROCEDURE public.generate_claim_link();
```

**Token security:** `gen_random_bytes(24)` (24 bytes = 192 bits entropy, ≥ base64 32 chars) is cryptographically strong. Do NOT use `md5()` or `random()` — those are predictable.

**Revoke-and-rotate (D-15):**
```sql
-- Step 1: revoke the current active link
UPDATE public.member_claim_links
SET revoked_at = now()
WHERE group_member_id = :member_id
  AND revoked_at IS NULL AND claimed_at IS NULL;

-- Step 2: reset the placeholder
UPDATE public.group_members
SET user_id = NULL, status = 'placeholder', claimed_at = NULL
WHERE id = :member_id;

-- Step 3: a new claim link is generated by the trigger on the next row insert...
-- but we need to insert a new claim link here since the placeholder row wasn't recreated
-- (the trigger only fires on INSERT). Insert manually:
INSERT INTO public.member_claim_links (group_member_id, token)
VALUES (:member_id, encode(gen_random_bytes(24), 'base64'));
```

**Alternative considered:** Client generates the token. Rejected — a token generated client-side is only as strong as the client's PRNG, and any future non-client caller (Phase 4 AI worker) would need to re-implement generation.

### Pattern 6: Universal-link routing for reset/join/claim (D-06, D-09, D-13)

**What:** Reset-password, group-join, and claim-link URLs resolve via Expo Router's file-based routing. On web (Phase 1 target) they're direct URLs; the native build layer (deferred to a later phase) will add `.well-known/apple-app-site-association` + Android App Links.

**When to use:** Any deep-link route that must work identically on web and native.

**Configuration:**
```json
// app.json
{
  "expo": {
    "name": "ChatterBucks",
    "slug": "chatterbucks",
    "scheme": "chatterbucks",   // custom scheme fallback (native only, Phase 1 doesn't exercise)
    "web": {
      "bundler": "metro",
      "output": "static"          // static rendering for EAS Hosting deploy
    },
    "plugins": [
      "expo-router",
      "expo-secure-store"
    ]
  }
}
```

```typescript
// lib/redirect-url.ts
// Source: Supabase Expo deep-linking docs, verified via WebFetch 2026-07-14
import { makeRedirectUri } from 'expo-auth-session';
import { Platform } from 'react-native';

export function getRedirectUrl(path: string): string {
  if (Platform.OS === 'web') {
    return `${window.location.origin}${path}`;
  }
  return makeRedirectUri({ path });
}

// Usage in password reset (AUTH-03):
await supabase.auth.resetPasswordForEmail(email, {
  redirectTo: getRedirectUrl('/reset-password'),
});
```

**Universal link caveat from Supabase docs:** *"Supabase does not currently support hosting the AASA file"* — for native support later, host it on your own domain. This is a **deferred concern**, not a Phase 1 blocker. Phase 1 only exercises the web path.

### Pattern 7: `groups.updated_at` maintained via trigger for D-18 sort order

**What:** D-18 requires the Groups list sorted by "most-recent-activity" (Phase 1: most-recently-created since chat doesn't exist yet). Model this as `groups.updated_at`, updated by triggers on descendant tables — Phase 1 will only have `messages` (skeleton) to touch it, so `updated_at = created_at` in practice for Phase 1. The trigger exists so Phase 2+ inserts on `messages` naturally bump it without client changes.

```sql
CREATE OR REPLACE FUNCTION public.bump_group_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE public.groups SET updated_at = now() WHERE id = new.group_id;
  RETURN new;
END;
$$;

-- Attach this to messages in Phase 2; Phase 1 just needs the function in place
```

### Anti-Patterns to Avoid

- **Filtering by `user_id` in application code instead of RLS:** Creates dual authorization layers that drift. RLS is the single source of truth.
- **Directly writing to `expenses`/`expense_shares`/`expense_payments` tables from Phase 1 code:** These tables exist in Phase 1 as schema-reservations only. Phase 1 code MUST NOT insert or update rows in them. Any Phase 1 test that does so is a bug.
- **Using `user_id` on financial rows in Phase 1 migrations:** Even in the reserved `expense_payments`/`expense_shares` skeleton, use `member_id UUID NOT NULL REFERENCES group_members(id)` — never `user_id`. This is the entire point of Pattern 4.
- **Storing money as `float`/`double`/`real`/`numeric` without a scale of 0:** Even in the reserved FX columns. Use `bigint` or `numeric(12,0)`.
- **Auto-exposing tables to the Data API:** As of 2026-05-30, new Supabase projects default to *not* auto-exposing new tables. Plans must explicitly `GRANT SELECT, INSERT, UPDATE, DELETE ON <table> TO anon, authenticated;` or configure via the dashboard. Skipping this means the client gets 401/403 with a confusing message.
- **Building screens on shadcn/ui or plain HTML:** shadcn breaks native, HTML breaks native. Hand-build on RN primitives with NativeWind per UI-SPEC.
- **Storing session refresh token in `AsyncStorage`:** Use `expo-secure-store` (or `localStorage` on web). AsyncStorage is unencrypted plaintext.
- **Using `md5`/`random()` for invite/claim tokens:** Use `gen_random_bytes()` for cryptographic strength.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Email/password authentication | Custom auth | Supabase Auth `signUp`/`signInWithPassword` | Handles verification email, rate limiting, secure password hashing, session refresh, JWTs. Reimplementing is a security foot-gun. |
| OAuth with Google | Manual OAuth 2.0 flow | Supabase Auth `signInWithOAuth({ provider: 'google' })` | Handles the redirect dance, PKCE, code exchange, session creation. |
| Password reset email delivery | Custom SMTP | Supabase Auth `resetPasswordForEmail` | Ships an email template, secure token generation, expiration handling. |
| Session refresh + token rotation | Custom refresh logic | Supabase Auth `autoRefreshToken: true` | Rolling refresh with rotation-on-use is what "verified stays signed in effectively forever" means (D-05). Custom implementations leak tokens. |
| Session storage (native) | AsyncStorage wrapper | `expo-secure-store` | Keychain (iOS) / EncryptedSharedPreferences (Android) — encrypted at rest. |
| Cryptographic token generation for invite/claim links | `Math.random()` / `crypto.randomUUID().replace()` | `gen_random_bytes(24)` in Postgres (via `pgcrypto`) | Server-side generation with entropy sourced from OS CSPRNG. |
| Row-level authorization | Application-code `if (user.id === row.owner_id)` | Postgres RLS policies | RLS enforces at the database — impossible to bypass by adding a new API route. |
| Row-level identity ↔ auth linkage | Custom `users` table with password hashes | `auth.users` (managed by Supabase) + `public.users` profile via trigger | Supabase's `auth.users` is the credential store; keeping profile in `public.users` isolates the mutable profile from the immutable identity. |
| Universal-link handling on web | Custom `pathname` matching | Expo Router file-based routes | `app/reset-password.tsx` is the route; Expo Router does the rest. |
| Currency formatting | Custom locale-aware string builder | `Intl.NumberFormat(locale, { style: 'currency', currency: 'USD' })` | Browser/RN both ship `Intl`. Phase 1 currency chip (D-18) is just the 3-letter ISO code, so this isn't even exercised, but the pattern is locked. |
| List virtualization | `ScrollView` + `map()` | `@shopify/flash-list` (v2) | Groups list (20+ groups) and Members list (10+ rows) benefit from FlashList's item recycling even at small size. |

**Key insight:** Supabase Auth, Postgres RLS, and Postgres triggers together eliminate ~2,000 lines of what would be custom "auth + authz + profile bootstrap" code. The temptation in Phase 1 will be to add "just one small helper" that duplicates a feature these already provide — resist.

## Runtime State Inventory

*Not applicable — Phase 1 is greenfield. No existing runtime state exists to inventory (no databases, no OS-registered services, no build artifacts, no live service configs).*

## Common Pitfalls

Grounded in `.planning/research/PITFALLS.md`. Only pitfalls **relevant to Phase 1** are surfaced here — the AI/receipt/multi-currency/presence pitfalls are addressed by later phases.

### Pitfall 1: Adding a table without RLS enabled (silent authorization bypass)

**What goes wrong:** A new table is created without `ALTER TABLE ... ENABLE ROW LEVEL SECURITY;`, so it's globally readable by any authenticated user (or worse, by `anon`).

**Why it happens:** Postgres does not enable RLS by default. Supabase's dashboard shows a red warning icon but the migration doesn't error.

**How to avoid:** Every `CREATE TABLE` in the Phase 1 migration MUST be immediately followed by:
```sql
ALTER TABLE public.<table> ENABLE ROW LEVEL SECURITY;
CREATE POLICY "..." ON public.<table> FOR SELECT USING (...);
CREATE POLICY "..." ON public.<table> FOR INSERT WITH CHECK (...);
-- etc for UPDATE/DELETE as applicable
```

**Warning signs:** `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND rowsecurity = false;` returns any Phase 1 table. Wave 0 must include a test that asserts this query returns zero rows.

### Pitfall 2: Forgetting to grant Data API access on new tables (2026-05-30 default change)

**What goes wrong:** Table has RLS + policies but `supabase-js` returns HTTP 401 or "permission denied" — because since 2026-05-30, new tables are NOT auto-exposed to the Data API.

**Why it happens:** This is a recent policy change. Training data and pre-2026-05 docs say the opposite.

**How to avoid:** Every table migration includes:
```sql
GRANT SELECT, INSERT, UPDATE, DELETE ON public.<table> TO authenticated;
GRANT SELECT ON public.<table> TO anon;  -- only if unauthenticated read is intentional
```
Or route through RLS-scoped views/Edge Functions. Document the choice.

**Warning signs:** Client gets "permission denied for table X" errors despite policies being present.

### Pitfall 3: `on_auth_user_created` trigger fails and blocks all signups

**What goes wrong:** The trigger throws (e.g., a NOT NULL constraint on a column the trigger didn't populate, or a UNIQUE violation because a display_name conflict wasn't handled) and the entire `auth.users` INSERT rolls back — signup silently fails.

**Why it happens:** Supabase's own docs warn about this: *"If the trigger fails, it could block signups, so test your code thoroughly."*

**How to avoid:** Trigger MUST handle all three signup paths:
1. Email/password with `display_name` in metadata → use it
2. Email/password with NO `display_name` (defense-in-depth) → fall back to `split_part(email, '@', 1)`
3. Google OAuth → `raw_user_meta_data` contains `full_name`, `name`, `email` — check `full_name` first, then `name`, then fallback

Do not `RAISE EXCEPTION` inside the trigger for anything except truly-unrecoverable states. Log warnings via `RAISE NOTICE` instead.

**Warning signs:** Wave 0 tests must include: sign up via email/password + Google OAuth, verify `public.users` row exists after each with a non-null `display_name`.

### Pitfall 4: Placeholder-member unique constraint blocks multiple placeholders per group

**What goes wrong:** A `UNIQUE (group_id, user_id)` constraint on `group_members` blocks adding two placeholders with `user_id = NULL` in Postgres versions that treat NULLs as distinct... actually Postgres DOES treat multiple NULLs in unique columns as distinct (unlike SQL Server). But if someone adds `UNIQUE (group_id, user_id, display_name)`, they'll block "two Bobs in one group" (which the user explicitly said should be allowed).

**Why it happens:** Someone applies "obvious" uniqueness constraints without thinking through placeholder semantics.

**How to avoid:** The ONLY uniqueness on `group_members` is `UNIQUE (group_id, user_id)` — which allows unlimited placeholder rows per group because multiple NULLs are distinct in PostgreSQL. Do NOT add a uniqueness constraint including `display_name`.

**Warning signs:** Adding a second placeholder named "Bob" fails; adding two placeholders (any names) fails.

### Pitfall 5: First-come-first-claim race allows double-claim

**What goes wrong:** Two people click the same claim link simultaneously; both `UPDATE`s succeed, second silently overwrites first.

**Why it happens:** Naive claim logic `UPDATE group_members SET user_id = ? WHERE id = ?` has no guard.

**How to avoid:** The `WHERE` clause must include the current unclaimed state as a guard:
```sql
UPDATE group_members
SET user_id = auth.uid(), status = 'claimed', claimed_at = now()
WHERE id = :placeholder_id
  AND status = 'placeholder'
  AND user_id IS NULL;
```
If `rowCount === 0`, another caller already claimed — return D-15's "already claimed" error copy. Additionally, the `member_claim_links` row should be marked `claimed_at = now()` in the same transaction; use the partial unique index `WHERE revoked_at IS NULL AND claimed_at IS NULL` to enforce "at most one active link per member."

**Warning signs:** Concurrent test (two `UPDATE`s in parallel) succeeds twice. Only one should succeed.

### Pitfall 6: OAuth redirect on web loses session

**What goes wrong:** After Google OAuth completes, the browser redirects to `/#access_token=...` but the client isn't listening for the fragment.

**Why it happens:** `detectSessionInUrl` defaults to `true` on the JS client but is only useful in browser contexts. In some Expo/RNW configurations it isn't invoked.

**How to avoid:** In `createClient`, explicitly set `detectSessionInUrl: Platform.OS === 'web'`. On web, the root `_layout.tsx` should call `supabase.auth.getSession()` at mount to trigger the URL parse.

**Warning signs:** User signs in with Google, lands on `/#access_token=xyz`, but `useSession()` returns null.

### Pitfall 7: Password reset link expires or is single-use, error handling missing

**What goes wrong:** User clicks a reset link 25 hours later (Supabase default expiry: 24h), lands on `/reset-password` with no valid token, sees a blank form, submits, gets a cryptic Supabase error.

**Why it happens:** Client didn't validate token before rendering form.

**How to avoid:** `/reset-password` route mounts → attempt `supabase.auth.getSession()` first (Supabase Auth automatically consumes the code from the URL and creates a session); if no session, render the "expired link" state per UI-SPEC error copy. Only render the new-password form if a valid session exists.

**Warning signs:** Manual test — copy a reset link, wait past expiry, click, see broken UX.

### Pitfall 8: Universal link `redirectTo` not in Supabase allow-list

**What goes wrong:** Password reset email uses `redirectTo: https://chatterbucks.app/reset-password` but Supabase project Site URL settings only list `http://localhost:8081` — email link 404s.

**Why it happens:** Supabase requires all `redirectTo` values to be in the project's "Additional Redirect URLs" allow-list.

**How to avoid:** Deployment checklist item — add production URL(s) to Supabase Auth settings before shipping. Wave 0 test in a preview environment must use its actual URL, not `localhost`.

**Warning signs:** Reset emails deliver but link takes user to a 404 or Supabase-hosted default page instead of `/reset-password`.

### Pitfall 9: NativeWind v4 Babel/Metro misconfiguration → styles don't apply

**What goes wrong:** Utility classes like `bg-blue-500` are in the JSX but render with no styles.

**Why it happens:** NativeWind 4 requires specific `babel.config.js` + `metro.config.js` + `tailwind.config.js` + `global.css` integration. Any one missing or misordered breaks silently.

**How to avoid:** Follow the [NativeWind 4 setup guide](https://www.nativewind.dev/docs/getting-started/installation) exactly, and verify with a smoke test — render `<View className="bg-red-500 h-10" />` on both web and native; if it's not red, config is broken. Wave 0 must include this smoke test.

**Warning signs:** Any `className` prop that doesn't produce visible styling.

### Pitfall 10: Web-only code silently breaks the (future) native build

**What goes wrong:** A developer reaches for `<div>`, `window.location`, or `document.querySelector` in a Phase 1 screen. Web works fine; the future native build breaks.

**Why it happens:** It's faster to reach for the web primitive than the RN one. Nothing fails until the native build is attempted.

**How to avoid:** Lint rule — flag raw DOM elements, `window.`, `document.` outside `*.web.tsx` files. All layout containers use `<View>`; all text uses `<Text>`. For platform-conditional logic use `Platform.OS` guard or `.web.tsx` file splits. Even in Phase 1 (web-first), maintain the discipline.

**Warning signs:** Grep for `<div|<p |<span |window\.|document\.` in `.tsx`/`.ts` files outside `.web.tsx` returns matches.

### Pitfall 11: Non-user privacy for placeholder members (PITFALLS.md #12)

**What goes wrong:** Placeholder "Bob" is added with financial context (implicit — no financial data in Phase 1, but the model exists), no consent from Bob, no path for Bob to correct or remove.

**Why it happens:** "Add by name" is the fastest UX; visibility/correction/deletion rights are easy to skip.

**How to avoid:** Phase 1 implements the model correctly (`group_members` as first-class identity) and the claim + revoke flows (D-13, D-15, D-17). Phase 1 does NOT hold financial data yet, but the pattern must exist. Document (in code/README) that any group member can rename/delete an unclaimed placeholder (D-17). Log rename/delete actions to `expense_history` (which exists as a table in Phase 1's migration even though it's not "used") so the pattern is established.

**Warning signs:** A placeholder is renamed with no audit record; no user-facing "who added this placeholder and when" exposed anywhere.

## Code Examples

Verified patterns for Phase 1 implementation.

### Supabase Client Initialization (Pattern 2)

```typescript
// Source: Supabase Expo quickstart + custom conditional storage
// lib/supabase.ts
import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { Database } from '@/types/database.types';

const memoryStore = new Map<string, string>();
let verifiedFlag = false; // updated by onAuthStateChange listener

export const setSessionVerified = (v: boolean) => { verifiedFlag = v; };

const storage = {
  getItem: async (key: string) => {
    if (verifiedFlag) {
      return Platform.OS === 'web'
        ? localStorage.getItem(key)
        : await SecureStore.getItemAsync(key);
    }
    return memoryStore.get(key) ?? null;
  },
  setItem: async (key: string, value: string) => {
    if (verifiedFlag) {
      if (Platform.OS === 'web') localStorage.setItem(key, value);
      else await SecureStore.setItemAsync(key, value);
    } else {
      memoryStore.set(key, value);
    }
  },
  removeItem: async (key: string) => {
    if (Platform.OS === 'web') localStorage.removeItem(key);
    else await SecureStore.deleteItemAsync(key).catch(() => {});
    memoryStore.delete(key);
  },
};

export const supabase = createClient<Database>(
  process.env.EXPO_PUBLIC_SUPABASE_URL!,
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!,
  {
    auth: {
      storage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: Platform.OS === 'web',
      flowType: 'pkce', // secure OAuth flow
    },
  }
);
```

### Sign-Up with Display Name (AUTH-01, AUTH-05)

```typescript
// Source: Supabase Auth docs
// lib/auth.ts
export async function signUpWithEmail(
  email: string,
  password: string,
  displayName: string,
) {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { display_name: displayName },  // read by trigger
      emailRedirectTo: getRedirectUrl('/'),
    },
  });
  if (error) throw error;
  return data;
}
```

### Google OAuth (AUTH-04)

```typescript
// Source: Supabase Auth OAuth docs
export async function signInWithGoogle() {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: getRedirectUrl('/'),
      queryParams: { access_type: 'offline', prompt: 'consent' },
    },
  });
  if (error) throw error;
  return data;
}
```

### Password Reset Request (AUTH-03)

```typescript
export async function requestPasswordReset(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: getRedirectUrl('/reset-password'),
  });
  // Do NOT throw on "email not found" — anti-enumeration (UI-SPEC error copy)
  // Supabase Auth already anonymizes this; if error is present it's a real infrastructure error
  if (error && error.status !== 400) throw error;
}
```

### Reset Password (AUTH-03 completion)

```typescript
// In /reset-password screen — Supabase Auth auto-consumes the URL code and creates a session
export async function updatePassword(newPassword: string) {
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw error;
  // User is now signed in via the session that was created from the reset link — redirect to Groups list per D-06
}
```

### Create Group + Owner Membership (GRP-01)

```typescript
// lib/mutations/useCreateGroup.ts
export async function createGroup(
  name: string,
  settlementCurrency: string,
): Promise<{ id: string }> {
  const { data: user } = await supabase.auth.getUser();
  if (!user.user) throw new Error('Not signed in');

  // Use an RPC (or a transaction via Supabase function) to guarantee atomicity
  const { data, error } = await supabase.rpc('create_group_with_creator', {
    p_name: name,
    p_settlement_currency: settlementCurrency,
  });
  if (error) throw error;
  return { id: data };
}
```

```sql
-- Postgres function used by createGroup for atomicity
CREATE OR REPLACE FUNCTION public.create_group_with_creator(
  p_name TEXT,
  p_settlement_currency CHAR(3)
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_group_id UUID;
  v_creator_display_name TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not signed in';
  END IF;

  SELECT display_name INTO v_creator_display_name FROM public.users WHERE id = auth.uid();

  INSERT INTO public.groups (name, settlement_currency, created_by)
  VALUES (p_name, p_settlement_currency, auth.uid())
  RETURNING id INTO v_group_id;

  INSERT INTO public.group_members (group_id, user_id, display_name, status, claimed_at)
  VALUES (v_group_id, auth.uid(), v_creator_display_name, 'claimed', now());

  RETURN v_group_id;
END;
$$;
```

### Add Placeholder Member (GRP-03)

```typescript
export async function addPlaceholder(groupId: string, displayName: string) {
  const { data, error } = await supabase
    .from('group_members')
    .insert({
      group_id: groupId,
      display_name: displayName,
      status: 'placeholder',
      user_id: null,
    })
    .select('id')
    .single();
  if (error) throw error;
  // The claim link was auto-generated by the trigger — fetch it:
  const { data: link } = await supabase
    .from('member_claim_links')
    .select('token')
    .eq('group_member_id', data.id)
    .is('revoked_at', null)
    .is('claimed_at', null)
    .single();
  return { memberId: data.id, claimUrl: `${appOrigin()}/claim/${link!.token}` };
}
```

### Claim Placeholder (GRP-04, D-13)

```typescript
export async function claimPlaceholder(token: string) {
  // RPC ensures the entire claim (validate token, update member, mark link claimed) is one transaction
  const { data, error } = await supabase.rpc('claim_placeholder', { p_token: token });
  if (error) throw error;
  if (!data) throw new Error('Link is invalid or already claimed');
  return data; // returns group_id for redirect
}
```

```sql
CREATE OR REPLACE FUNCTION public.claim_placeholder(p_token TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_member_id UUID;
  v_group_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;

  -- Find the active, unclaimed link
  SELECT group_member_id INTO v_member_id
  FROM public.member_claim_links
  WHERE token = p_token
    AND revoked_at IS NULL
    AND claimed_at IS NULL;
  IF v_member_id IS NULL THEN RETURN NULL; END IF;

  -- Ensure the placeholder is still unclaimed
  UPDATE public.group_members
  SET user_id = auth.uid(), status = 'claimed', claimed_at = now()
  WHERE id = v_member_id AND status = 'placeholder' AND user_id IS NULL
  RETURNING group_id INTO v_group_id;

  IF v_group_id IS NULL THEN RETURN NULL; END IF;

  -- Mark link as consumed
  UPDATE public.member_claim_links SET claimed_at = now() WHERE group_member_id = v_member_id AND claimed_at IS NULL;

  RETURN v_group_id;
END;
$$;
```

### RLS Policies Sketch

```sql
-- public.users: user can read their own row and rows of anyone they share a group with
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own profile"
  ON public.users FOR SELECT
  USING (id = (SELECT auth.uid()));

CREATE POLICY "Users can view profiles of group co-members"
  ON public.users FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.group_members gm1
      JOIN public.group_members gm2 ON gm1.group_id = gm2.group_id
      WHERE gm1.user_id = (SELECT auth.uid())
        AND gm2.user_id = public.users.id
    )
  );

CREATE POLICY "Users can update own profile"
  ON public.users FOR UPDATE
  USING (id = (SELECT auth.uid()));

-- public.groups
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can view their groups"
  ON public.groups FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.group_members
      WHERE group_members.group_id = groups.id
        AND group_members.user_id = (SELECT auth.uid())
    )
  );
CREATE POLICY "Authenticated users can create groups"
  ON public.groups FOR INSERT
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL);
-- No UPDATE/DELETE policies on groups in Phase 1 (deferred to v2 leave-group / delete-group)

-- public.group_members
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can view roster of their groups"
  ON public.group_members FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.group_members gm
      WHERE gm.group_id = group_members.group_id
        AND gm.user_id = (SELECT auth.uid())
    )
  );
CREATE POLICY "Members can add placeholders to their groups"
  ON public.group_members FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.group_members gm
      WHERE gm.group_id = group_members.group_id
        AND gm.user_id = (SELECT auth.uid())
    )
    AND status = 'placeholder' -- prevent client from directly inserting a 'claimed' member
    AND user_id IS NULL
  );
CREATE POLICY "Members can rename/delete unclaimed placeholders"
  ON public.group_members FOR UPDATE
  USING (
    status = 'placeholder'
    AND EXISTS (
      SELECT 1 FROM public.group_members gm
      WHERE gm.group_id = group_members.group_id
        AND gm.user_id = (SELECT auth.uid())
    )
  );
CREATE POLICY "Members can delete unclaimed placeholders"
  ON public.group_members FOR DELETE
  USING (
    status = 'placeholder'
    AND EXISTS (
      SELECT 1 FROM public.group_members gm
      WHERE gm.group_id = group_members.group_id
        AND gm.user_id = (SELECT auth.uid())
    )
  );
-- Note: claiming a placeholder is done via SECURITY DEFINER function, not raw UPDATE, so no policy needed.
```

Grant Data API access (2026-05-30 default requires explicit grant):
```sql
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO anon; -- if any public reads exist
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Expo webpack bundler for web target | Metro bundles both web and native | SDK 54 (2024-2025) | One bundler, one router config — the concrete reason "web now, native later" is realistic in 2026. |
| React Native legacy bridge (opt-in New Architecture) | New Architecture mandatory (Fabric + TurboModules + JSI) | SDK 55 | Every native module must be New Architecture-compatible; verify before adopting any new one. |
| Supabase auto-exposes new tables to the Data API | New tables NOT auto-exposed; must explicitly grant | 2026-05-30 | Every table migration in Phase 1 must include `GRANT ... TO authenticated;` explicitly. |
| `zod-to-json-schema` package | Zod v4 native `z.toJSONSchema()` | Zod v4 (2025) | Do not install the third-party package — unmaintained, no v4 support. |
| Supabase Postgres 14 default | Supabase Postgres 17 default | 2026-07-01 (PG14 deprecated) | Phase 1 gets PG17 features out of the box (better JSON, better observability). |
| NativeWind v3 (Babel-plugin-heavy) | NativeWind 4.2.6 (simpler config, better perf) | 2024 | Use 4.2.6 stable; do NOT use v5 (still `preview` on npm as of 2026-07-14 [VERIFIED]). |
| FlashList v1 with mandatory `estimatedItemSize` | FlashList v2 auto-sizes | 2025 | Simpler adoption; no reason not to use it from day one. |
| Supabase Auth password reset via hosted UI | Custom in-app `/reset-password` route via `updateUser` | Standard pattern | D-06 mandates in-app; do not fall back to hosted UI. |

**Deprecated/outdated:**
- **Expo classic build service** — deprecated years ago; use EAS.
- **`react-native-cli`** — replaced by `create-expo-app` for RN 0.72+.
- **`expo publish`** — replaced by `eas update` for OTA.
- **Storing Supabase session in AsyncStorage on native** — should be `expo-secure-store` for the credential specifically (per D-05 for verified users).
- **Supabase Realtime "presence" via Postgres change subscriptions** — use Presence/Broadcast channels (deferred to Phase 7 anyway).

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Supabase Auth's password reset link expiry is 24h by default | Pitfall 7 | Users could hit expired-link error earlier or later than expected. Plan should verify current default and adjust UI expectation. |
| A2 | Rate limits for Supabase Auth endpoints (signup, sign-in, password reset) are covered by Supabase's per-project defaults and sufficient for Phase 1 | User Constraint (Claude's Discretion) | If defaults are too permissive → abuse potential; if too strict → real users get rate-limited. Verify current defaults during planning and document in Wave 0. |
| A3 | Google OAuth PKCE flow works identically on web (Expo Router) and future native builds | Pattern 6 | PKCE is standard, but any native-specific redirect config (`makeRedirectUri` on native) may need adjustment. Web-first plan is not blocked. |
| A4 | Postgres treats multiple NULLs in unique columns as distinct (multiple placeholders per group OK) | Pitfall 4 | This is standard Postgres behavior [ASSUMED but well-known]. If wrong, add explicit `WHERE user_id IS NOT NULL` clause to the unique constraint. |
| A5 | 24-byte token via `gen_random_bytes(24)` base64-encoded → ~32-char URL-safe token is SMS-friendly length | Pattern 5 | If tokens should be shorter, consider a URL-shortener domain or truncation with collision handling. User said "no length preference" (Claude's Discretion). |
| A6 | Session persistence via conditional storage adapter (Pattern 2) works for the D-05 flow without needing to swap `createClient` instances mid-session | Pattern 2 | Untested combination. If flag-swap in adapter has edge cases (e.g., session refresh mid-verification), the fallback is two `createClient` instances swapped at verification-state-change. |
| A7 | Universal-link handling for `/reset-password`, `/join/:token`, `/claim/:token` on web works with no additional infrastructure beyond EAS Hosting's static routing | Pattern 6 | Verified conceptually via Expo Router docs, but not tested against ChatterBucks' specific deploy target. First deploy will confirm. |

**None of these assumptions block Phase 1.** They're documented so the planner can add explicit verification tasks in Wave 0 (config sanity checks) or Wave 1 (smoke tests).

## Open Questions

1. **What is the deployment target / production URL for Phase 1?**
   - What we know: Web-first, phone-dimension. Constraint says "phone-dimension web app."
   - What's unclear: EAS Hosting subdomain vs. custom domain (impacts `redirectTo` allow-list in Supabase Auth settings and universal-link setup).
   - Recommendation: Plan should include a Wave 0 task to spec the deployment URL and add it to Supabase Auth settings (Site URL + Additional Redirect URLs). Preview environments should have their own URLs added.

2. **Should Sentry be wired in Phase 1 or deferred to Phase 2?**
   - What we know: STACK.md recommends Sentry; UI-SPEC does not require it.
   - What's unclear: Value of crash reporting on a Phase 1 stub with no real user traffic yet.
   - Recommendation: Install the package (5 min), initialize with a project DSN, but don't invest in configuring source-map upload / release tracking until real users exist.

3. **Currency picker source — hard-coded ISO 4217 subset or a library?**
   - What we know: GRP-01 needs a settle-up currency picker. Currency chip (D-18) displays the 3-letter ISO code.
   - What's unclear: How many currencies to expose. Frankfurter (Phase 8 FX source) supports ~30 currencies. Exposing more currencies now creates rows we can't convert later.
   - Recommendation: Hard-code Frankfurter's supported ~30 currencies (USD, EUR, GBP, JPY, CHF, AUD, CAD, CNY, HKD, INR, KRW, MXN, NZD, RUB, SGD, ZAR, etc.). Add more later when needed.

4. **Deep-link URL shape** (Claude's Discretion per CONTEXT.md).
   - What we know: Two link types — reusable group (`/join/:token`) and per-placeholder claim (`/claim/:token`). Both should be SMS-friendly and non-guessable.
   - What's unclear: Whether to prefix with a shortener domain (e.g., `cbk.app/j/abc123`).
   - Recommendation: Phase 1 uses full path (`chatterbucks.app/join/…`); a shortener domain is a v1.x optimization only if SMS length becomes a real complaint.

5. **Where does the "revoke placeholder claim" flow live in the UI?**
   - UI-SPEC has the copy (`Revoke {Real name}'s claim on {Placeholder name}`) and lists Group settings as the entry point. But it doesn't detail the settings screen's IA.
   - Recommendation: Group settings screen (`/groups/[id]/settings`) has three sections: **Invite link** (view, copy, revoke/rotate) · **Members** (link to Members tab) · **Claim recovery** (list of claimed placeholders each with a "Revoke claim" action). Plan should confirm the IA.

## Environment Availability

Phase 1 is greenfield and requires external services/tools. Planner MUST verify these before executing Wave 0.

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js (≥ 20 LTS recommended for Expo 57) | All | ✓ (assumed developer machine) | ≥ 20 | If older, upgrade via `nvm` |
| npm (or pnpm/yarn) | All | ✓ | any | Any package manager works |
| Supabase account + project | All backend | ✗ (not yet created) | — | **Must create** — free tier sufficient for Phase 1 |
| Supabase CLI | Migrations, local dev DB, generated types | ✗ (not yet installed) | latest | `npm install -D supabase` or global install |
| Docker Desktop (for `supabase start` local dev DB) | Local dev without cloud round-trips | Unknown | 24+ | Optional if using cloud project directly |
| Google Cloud project + OAuth 2.0 client credentials | AUTH-04 (Google OAuth) | ✗ (not yet configured) | — | Required for AUTH-04 — plan must include a Wave 0 task to configure |
| EAS account | Web deploy (EAS Hosting) | Unknown | — | Alternative: Netlify, Vercel, Cloudflare Pages (also work with `expo export --platform web`) |
| SMTP provider (for password reset emails) | AUTH-03 in production | ✓ (Supabase provides default) | Supabase default | Supabase's default is fine for dev/testing; consider custom SMTP for production deliverability |
| Deployment target URL (staging + prod) | Universal-link setup, `redirectTo` allow-list | ✗ (not yet decided) | — | Must be specified before AUTH-03 works end-to-end |

**Missing dependencies with no fallback:**
- Supabase project (blocks all backend work)
- Google OAuth credentials (blocks AUTH-04 specifically — but other requirements can proceed in parallel)
- Production URL decision (blocks universal-link end-to-end test but not development)

**Missing dependencies with fallback:**
- EAS account (Vercel/Netlify/Cloudflare are drop-in alternatives)
- Docker (can use cloud Supabase project directly, slower iteration)

## Validation Architecture

`nyquist_validation` is enabled per `.planning/config.json` (`workflow.nyquist_validation: true`).

### Test Framework

| Property | Value |
|----------|-------|
| Framework | Jest + React Native Testing Library (client), Supabase local Postgres + `pgTAP` or plain SQL tests (RLS/trigger tests) |
| Config file | none yet — Wave 0 must create `jest.config.js` (via `jest-expo` preset) and `supabase/tests/*.sql` |
| Quick run command | `npm test -- --watch` (client) · `supabase test db` (SQL) |
| Full suite command | `npm test && supabase test db && npx expo-doctor` |
| E2E | Maestro flows (`.maestro/*.yaml`) — Wave 0 creates flows for sign-up, create-group, claim-link |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|--------------|
| AUTH-01 | Sign up with email/password writes `auth.users` + `public.users` rows with display_name | integration | `supabase test db -- signup_trigger.sql` (SQL) + `npm test -- auth.test.ts` (client) | ❌ Wave 0 |
| AUTH-01 | Sign-up with missing display_name falls back to email prefix | integration | `supabase test db -- signup_trigger.sql` | ❌ Wave 0 |
| AUTH-02 | Verified session persists across app close (mocked storage adapter) | unit | `npm test -- session-persistence.test.ts` | ❌ Wave 0 |
| AUTH-02 | Unverified session does NOT persist across app close | unit | `npm test -- session-persistence.test.ts` | ❌ Wave 0 |
| AUTH-03 | `resetPasswordForEmail` uses correct `redirectTo` per platform | unit | `npm test -- auth.test.ts` | ❌ Wave 0 |
| AUTH-03 | `/reset-password` route handles expired link gracefully | E2E | `maestro test .maestro/password-reset.yaml` | ❌ Wave 0 |
| AUTH-03 | Anti-enumeration: unknown email returns same success as known email | integration | `npm test -- auth.test.ts` | ❌ Wave 0 |
| AUTH-04 | Google OAuth `signInWithOAuth` called with `provider: 'google'` and PKCE flow | unit | `npm test -- oauth.test.ts` | ❌ Wave 0 |
| AUTH-04 | Google OAuth full flow completes and creates `public.users` row | E2E manual | Manual UAT (OAuth requires real Google) — document in checklist | manual-only |
| AUTH-05 | Profile screen renders current display_name and initials avatar | component | `npm test -- profile.test.tsx` | ❌ Wave 0 |
| AUTH-05 | Avatar upload writes to `avatars` bucket and updates `public.users.avatar_url` | integration | `npm test -- profile.test.tsx` | ❌ Wave 0 |
| GRP-01 | `create_group_with_creator` RPC creates group + inserts creator as claimed member | integration | `supabase test db -- create_group.sql` | ❌ Wave 0 |
| GRP-01 | Group name empty → validation error inline | component | `npm test -- create-group.test.tsx` | ❌ Wave 0 |
| GRP-02 | Reusable invite link is generated for every new group | integration | `supabase test db -- invite_link.sql` | ❌ Wave 0 |
| GRP-02 | Revoking a reusable link invalidates it and generates a new one | integration | `supabase test db -- invite_link.sql` | ❌ Wave 0 |
| GRP-02 | `/join/:token` for valid unrevoked link shows preview page | E2E | `maestro test .maestro/join-flow.yaml` | ❌ Wave 0 |
| GRP-02 | `/join/:token` for revoked link shows error copy | component | `npm test -- join.test.tsx` | ❌ Wave 0 |
| GRP-02 | Already-member clicks reusable link → deep-links into group (D-12) | E2E | `maestro test .maestro/join-flow.yaml` | ❌ Wave 0 |
| GRP-03 | Add placeholder → row in `group_members` (user_id NULL, status=placeholder) + row in `member_claim_links` | integration | `supabase test db -- add_placeholder.sql` | ❌ Wave 0 |
| GRP-03 | Two placeholders with same display_name in same group both succeed | integration | `supabase test db -- add_placeholder.sql` | ❌ Wave 0 |
| GRP-04 | Claim link (signed out) → sign-up + auto-claim in one flow, group_members.user_id updated | E2E | `maestro test .maestro/claim-signup.yaml` | ❌ Wave 0 |
| GRP-04 | Claim link (already signed in) → full-screen confirm, on confirm user_id updated | E2E | `maestro test .maestro/claim-signed-in.yaml` | ❌ Wave 0 |
| GRP-04 | Concurrent double-claim attempt: only one succeeds, other gets "already claimed" | integration | `supabase test db -- claim_race.sql` | ❌ Wave 0 |
| GRP-04 | Revoke claim resets user_id to NULL and generates a new claim link | integration | `supabase test db -- revoke_claim.sql` | ❌ Wave 0 |
| GRP-05 | Members list returns all rows for group and only for a member's groups (RLS test) | integration | `supabase test db -- rls_members.sql` | ❌ Wave 0 |
| GRP-05 | Members list sorted alphabetically | component | `npm test -- members.test.tsx` | ❌ Wave 0 |
| GRP-05 | Placeholder rows show `not signed up` pill | component | `npm test -- members.test.tsx` | ❌ Wave 0 |
| GRP-06 | Groups list returns only groups the current user is a member of (RLS test) | integration | `supabase test db -- rls_groups.sql` | ❌ Wave 0 |
| GRP-06 | Groups list sorted by `updated_at DESC` | component | `npm test -- groups-list.test.tsx` | ❌ Wave 0 |
| GRP-06 | Empty state renders when no groups | component | `npm test -- groups-list.test.tsx` | ❌ Wave 0 |
| — | RLS enabled on every public table (regression guard) | integration | `supabase test db -- rls_enabled.sql` | ❌ Wave 0 |
| — | Every public table granted to `authenticated` role (Data API access) | integration | `supabase test db -- data_api_grants.sql` | ❌ Wave 0 |
| — | NativeWind renders (smoke) | component | `npm test -- smoke.test.tsx` | ❌ Wave 0 |
| — | No `<div>`, `window.`, `document.` in non-`.web.tsx` files (lint) | lint | `npm run lint` | ❌ Wave 0 (custom lint rule) |

### Sampling Rate

- **Per task commit:** `npm test -- --changed` (fast unit + component subset) + `npm run lint`
- **Per wave merge:** `npm test && supabase test db` (full unit + SQL suite)
- **Phase gate:** Full suite + Maestro E2E + `npx expo-doctor` green before `/gsd-verify-work`

### Wave 0 Gaps

- [ ] `jest.config.js` — via `jest-expo` preset (`preset: 'jest-expo'`)
- [ ] `supabase/tests/*.sql` — SQL test harness (`supabase test db` command); create fixtures for two users, one group, one placeholder
- [ ] `.maestro/*.yaml` — E2E flows for sign-up (email + Google mocked), create-group, join-flow, claim-signup, claim-signed-in, password-reset
- [ ] Custom ESLint rule: `no-restricted-syntax` blocking `<div>`, `<span>`, `<p>`, `window.`, `document.` outside `*.web.tsx`
- [ ] `test-utils/mock-supabase.ts` — mock Supabase client for unit tests (session state, RLS-passthrough)
- [ ] `test-utils/render.tsx` — RTL render wrapper injecting QueryClient + Zustand + Router
- [ ] Framework install: `npm install -D jest jest-expo @testing-library/react-native @testing-library/jest-native supabase`
- [ ] E2E: install Maestro CLI (`curl -Ls "https://get.maestro.mobile.dev" | bash`)

## Security Domain

`security_enforcement` is not explicitly disabled in `.planning/config.json` — treat as enabled.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes | Supabase Auth (email/password with secure hashing, PKCE OAuth for Google, secure session refresh with rotation) |
| V3 Session Management | yes | Supabase Auth JWTs; storage adapter uses `expo-secure-store` for verified sessions (Keychain/EncryptedSharedPreferences), in-memory for unverified per D-05 |
| V4 Access Control | yes | Row-Level Security on every table; `SECURITY DEFINER` functions for atomic operations (`create_group_with_creator`, `claim_placeholder`); no dual-authorization layer |
| V5 Input Validation | yes | Zod v4 client-side (form validation); Postgres CHECK constraints server-side (currency = char(3), status enum); URL-encoded token params |
| V6 Cryptography | yes | `gen_random_bytes(24)` for invite/claim tokens (Postgres `pgcrypto`); no hand-rolled crypto anywhere; TLS for all Supabase traffic (managed) |
| V7 Error Handling | yes | Anti-enumeration on password reset (same success response for known/unknown email per UI-SPEC); generic error copy hides implementation |
| V8 Data Protection | yes | Session token in encrypted storage (not AsyncStorage); no PII logged; no financial data in Phase 1 |
| V9 Communications | yes | HTTPS-only (Supabase managed); universal links validated via token allow-list |
| V13 API and Web Services | yes | PostgREST auto-generated API is the API; RLS + Data API grants control exposure |

### Known Threat Patterns for Expo/RN Web + Supabase Postgres

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| SQL injection | Tampering | `supabase-js` parameterized queries; SECURITY DEFINER functions with typed params; never string-concatenate SQL |
| Cross-Site Scripting (XSS) on web | Tampering | React auto-escapes JSX interpolations; do NOT use `dangerouslySetInnerHTML`; sanitize any user-authored text rendered raw (Phase 1 has none, but pattern lock: never `dangerouslySetInnerHTML`) |
| Cross-Site Request Forgery (CSRF) on web | Tampering | Supabase Auth uses JWTs in `Authorization` header (not cookies) → CSRF-not-applicable for API calls; browser-generated redirects use PKCE OAuth (no session cookie to forge) |
| Session hijacking via token leak | Spoofing | Session token stored in Keychain/SecureStore (native) or localStorage-under-HTTPS (web); no session token in URL query strings or `console.log` |
| Placeholder-claim link brute-force | Spoofing | 24-byte tokens (192 bits entropy) — infeasible to brute-force; rate-limit `/claim/:token` at edge (Supabase default rate limits sufficient for Phase 1) |
| Non-user privacy (Pitfall #12 from PITFALLS.md) | Information Disclosure | Placeholder records are minimal (name only, no contact data); any group member can rename/delete unclaimed placeholders (D-17); documented correction path |
| Enumeration via password reset | Information Disclosure | Anti-enumeration copy in UI-SPEC error states — same success message for known and unknown emails |
| Privilege escalation via direct RLS bypass | Elevation of Privilege | RLS on every table; `SECURITY DEFINER` functions have explicit `search_path = ''` set to prevent search-path attacks |
| Insecure direct object reference on group data | Elevation of Privilege | RLS policies check `EXISTS (SELECT 1 FROM group_members WHERE group_id = X AND user_id = auth.uid())` on every table |
| Trigger failure blocks signup (availability) | DoS | Trigger MUST NOT `RAISE EXCEPTION` for handleable errors; log via `RAISE NOTICE` and use `COALESCE` fallbacks |
| Data API auto-exposure regression | Information Disclosure | Wave 0 test asserts `pg_class.relrowsecurity = true` for every public table AND all Data API grants are explicit |

**Additional Phase 1 security requirements from CONTEXT.md deferred ideas / Claude's Discretion:**
- Reasonable Supabase rate-limits on sign-up, sign-in, password reset, and claim endpoints — accept defaults, document them in the plan.
- Non-guessable, SMS-friendly tokens for both invite link and claim link — use `gen_random_bytes(24)` base64-encoded (~32 chars).

## Sources

### Primary (HIGH confidence)

- [Supabase Auth: Managing user data](https://supabase.com/docs/guides/auth/managing-user-data) — trigger pattern for `public.users` profile row creation, verified via WebFetch 2026-07-14
- [Supabase Auth: Native mobile deep linking](https://supabase.com/docs/guides/auth/native-mobile-deep-linking) — Expo Router deep-link configuration, `makeRedirectUri`, universal link caveats, verified via WebFetch 2026-07-14
- npm registry live `dist-tags` queries for all Phase 1 packages — `expo` 57.0.4, `@supabase/supabase-js` 2.110.3, `nativewind` 4.2.6, `zod` 4.4.3, `dinero.js` 2.0.2, `@tanstack/react-query` 5.101.2, `zustand` 5.0.14, `@shopify/flash-list` 2.3.2, `expo-router` 57.0.4, `expo-image-picker` 57.0.2, `expo-secure-store` 57.0.0, `react-native-url-polyfill` 3.0.0, `typescript` 7.0.2, `react-native` 0.86.0, `react` 19.2.7, `expo-image` 57.0.0, `expo-image-manipulator` 57.0.2, `date-fns` 4.4.0, `react-dom` 19.2.7, `eslint-config-expo` 57.0.0, `@sentry/react-native` 8.18.0, `tailwindcss` 4.3.2, `@react-native-async-storage/async-storage` 3.1.1 — queried live 2026-07-14, authoritative version ground-truth
- `.planning/CLAUDE.md` (project instructions) — locked stack pins, verified pattern locks (no zod-to-json-schema, no NativeWind v5, integer minor units everywhere)
- `.planning/research/STACK.md` — all stack picks, alternatives considered, installation commands
- `.planning/research/ARCHITECTURE.md` — the `group_members.id` indirection pattern (Pattern 6), one-shared-domain-layer pattern, audit-log-not-event-sourcing pattern
- `.planning/research/SUMMARY.md` — the four schema decisions to front-load into Phase 1
- `.planning/research/PITFALLS.md` — Pitfall #12 (non-user privacy) applied to placeholder members
- `.planning/phases/01-foundation-auth-groups-onboarding/01-CONTEXT.md` — all D-01 through D-21 locked decisions
- `.planning/phases/01-foundation-auth-groups-onboarding/01-UI-SPEC.md` — screen inventory, component primitives, copy contract, interaction contracts

### Secondary (MEDIUM confidence)

- [NativeWind 4 installation guide](https://www.nativewind.dev/docs/getting-started/installation) — Babel/Metro/Tailwind config sequence
- Supabase Realtime pricing/limits pages — connection ceiling awareness (informational for future phases)
- ISO 4217 currency code list (Wikipedia) — for currency picker constants

### Tertiary (LOW confidence, flagged for validation)

- None. All Phase 1 findings verified against primary or secondary sources.

## Metadata

**Confidence breakdown:**
- Standard stack: **HIGH** — every version verified live via `npm view` 2026-07-14; matches STACK.md exactly (no drift).
- Architecture: **HIGH** — all patterns inherited from `.planning/research/ARCHITECTURE.md` (HIGH-confidence upstream doc) and locked in CONTEXT.md.
- Pitfalls: **HIGH** — direct application of `.planning/research/PITFALLS.md` (HIGH-confidence upstream doc) to Phase 1's scope; new pitfalls (RLS-off, Data API grants, trigger failure, unique-constraint gotcha) verified via Supabase docs.
- Data model: **HIGH** — schema shapes derived from ARCHITECTURE.md's "Data Model Sketch" and CONTEXT.md's locked decisions; SQL syntax verified against Postgres 17 features.
- Auth flows: **HIGH** — verified against Supabase Auth docs 2026-07-14.
- Session persistence pattern (D-05 conditional storage adapter): **MEDIUM** — pattern is a synthesis of documented `createClient` options + Zustand state, not an official Supabase recipe. Flag A6 in Assumptions Log — recommend Wave 0 test validates the swap.

**Research date:** 2026-07-14
**Valid until:** 2026-08-14 (30 days for a stable stack; re-verify npm versions if plan execution starts later)
