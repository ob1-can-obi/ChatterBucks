# Phase 1: Foundation — Auth, Groups & Onboarding - Context

**Gathered:** 2026-07-14
**Status:** Ready for planning

<domain>
## Phase Boundary

New users can sign up, sign in, create a group with a settle-up currency, invite others (including people without accounts yet as first-class placeholder members), claim placeholder identities, and see their groups and members — on a database schema built for money-safe, retrofit-free growth (integer-cents amounts, `group_members.id` indirection with nullable `user_id`, reserved-but-unused FX columns, and an append-only audit-log pattern established in the migration even though the tables it protects don't ship until Phase 3).

Requirements covered: AUTH-01, AUTH-02, AUTH-03, AUTH-04, AUTH-05, GRP-01, GRP-02, GRP-03, GRP-04, GRP-05, GRP-06.

Explicit non-scope for this phase: chat, expense CRUD, ledger math, FX conversion, presence/typing, AI participant. The schema anticipates them; the code does not implement them.

</domain>

<decisions>
## Implementation Decisions

### Onboarding Flow

- **D-01 — Post-signup landing (no invite):** Sign-up → Groups list. No forced create-group step, no tour. The empty state on Groups is a big "Create a group" CTA. First aha moment is the user's own decision to create.
- **D-02 — Profile fields at sign-up:** Display name is required inline on the sign-up form (single form: email + password + display name). Avatar is optional, uploadable later from the profile screen. Initials-based avatar shown until an image is uploaded.
- **D-03 — Auth method visual priority:** Email/password form is primary; "Or continue with Google" appears as a secondary option below it.
- **D-04 — Email verification:** Not required to create/join a group. A dismissible verify banner is shown across the app until confirmation.
- **D-05 — Session persistence tied to verification state:** Verified accounts stay signed in effectively forever (rolling refresh — Supabase default: ~1h access token auto-refreshed by a long-lived refresh token, rotated on use). Unverified accounts must re-sign-in every time the app is reopened (session does not persist across app close). This gives verification a real user benefit and caps typo-email account persistence.
- **D-06 — Password reset flow:** Emailed reset link opens an in-app `/reset-password` route with a new-password form; user is auto-signed-in on submit. No Supabase-hosted reset UI. Reset link is a universal link so it works identically web-first now and native later.
- **D-07 — Invited-user first-run (via invite link, not signed up yet):** Public preview page shows group name + inviter identity ("Sarah invited you to Trip to Japan"). CTA → sign-up form (display name pre-filled from placeholder if the link is a per-placeholder claim link) → auto-lands inside the group.
- **D-08 — Empty group first-view (group creator):** Group opens on the Chat view (Chat is the group's home view). Empty state shows prominent "Invite people" CTA and a smaller "Add someone by name" secondary link. Chat is the primary surface of the entire product, so establishing it as day-one home is deliberate.

### Invite Link Mechanics

- **D-09 — Two link types:** (1) One **reusable group link** per group, Discord-style, for general onboarding; (2) **per-placeholder claim links** generated when someone is added by name — accepting a claim link auto-claims that specific placeholder's identity + expense history. These are distinct URLs with distinct behavior.
- **D-10 — Reusable link lifetime:** Valid until manually revoked. No expiration, no use cap. Any member can revoke/rotate the link from group settings; the old URL becomes invalid immediately.
- **D-11 — Invite/add/revoke permissions:** Peer model — any group member can copy the reusable link, add placeholder members, generate per-placeholder claim links, and revoke/rotate the reusable link. No admin/owner role split in Phase 1.
- **D-12 — Already-a-member clicks the reusable link:** Deep-link directly into the group. No join action, no confirmation modal, no toast — treat as pure navigation.

### Placeholder → Real Account Claim

- **D-13 — Primary claim path (per-placeholder claim link):** When a member adds "Bob" by name, ChatterBucks generates a unique per-placeholder claim link tied to that specific `group_members.id`. The adder shares it directly (WhatsApp/SMS/etc.). When the recipient signs up via the claim link, the placeholder is auto-claimed via `UPDATE group_members SET user_id = ? WHERE id = ?` — every historical `expense_shares`/`expense_payments` row (once Phase 3 lands) is instantly the real user's, with zero migration. This is the concrete implementation of the research's `group_members.id` indirection pattern.
- **D-14 — Explanatory copy on the claim link UI:** Near the "Copy claim link" button, a short helper string explains what the link does — something equivalent to: *"This link lets Bob sign up and instantly become 'Bob' in this group — his expenses will already be here."* Prevents the adder from misusing the link (e.g., sharing publicly) and reduces confusion on the recipient side.
- **D-15 — Wrong-hands claim handling:** First-come-first-claim, revocable. Whoever accepts the link first claims the placeholder. Any group member can revoke a mistaken claim from group settings — this unlinks the account, resets the placeholder to unclaimed status, invalidates the used link, and generates a new claim link. Trust model: "you gave the link to Bob, so it should reach Bob," with a manual undo when it doesn't.
- **D-16 — Already-signed-in user clicks a claim link:** Full-screen explicit confirmation — "Claim Bob's identity in [Group]? His existing expenses will become yours." — with clear yes/no. Prevents accidental claim from a stray tap while allowing the legitimate case where a user was using a placeholder as their own alias.
- **D-17 — Editing unclaimed placeholders:** Any group member can rename or delete an unclaimed placeholder. Once a placeholder is claimed, only the claimant can edit their own display name. Rename/delete actions are recorded in the audit trail (who did it, when).

### Member/Group List Surface

- **D-18 — Groups list (top-level home):** Vertical list, WhatsApp/iMessage-native shape. Each row shows: group name (primary), member count or recent-activity preview (secondary line), settle-up currency chip (e.g., "USD", "EUR"). Sorted by most-recent-activity by default. No card grid, no cover colors — keeps the surface light and scales to 20+ groups without visual clutter.
- **D-19 — In-group navigation shell:** Bottom tab bar inside group scope with four tabs: **Chat** (home, active in Phase 1 as a stub/empty state), **Expenses**, **Ledger**, **Members**. Expenses and Ledger tabs appear in the bar but are grayed/"coming soon" in Phase 1 (they ship in Phase 3). Members tab is fully functional in Phase 1.
- **D-20 — Members view (in-group):** Single flat member list sorted alphabetically. Unclaimed placeholder members are marked with a subtle inline pill next to the name — plain-text equivalent to "○ not signed up" in muted color — alongside their initials avatar. Tapping a placeholder row surfaces contextual actions: **Copy claim link**, **Rename**, **Delete** (if no financial references — Phase 3 concern, harmless in Phase 1). Not a two-section list, no dashed-border-only convention — the pill is the clear affordance.
- **D-21 — Top-level app shell (outside any group):** Minimal — Groups list is the primary screen; a Profile/Settings icon in the top-right of the Groups screen opens the profile screen. No top-level bottom tab bar (nothing to switch between yet; adding tabs later is trivial if a second destination emerges).

### Claude's Discretion

- Rate-limits and abuse controls on link creation, signup, and claim endpoints. Choose reasonable Supabase defaults; document in plan.
- Exact URL shape for reusable group links and per-placeholder claim links (subdomain vs path segment, opaque token vs signed JWT). Optimize for shortness (SMS-friendly) and non-guessability. No length preference from user.
- Placeholder-member `status` enum values beyond claimed/unclaimed (e.g., soft-deleted, revoked). Introduce only what Phase 1 flows require.
- Exact form/UI polish for password strength requirements, error messaging, keyboard-avoiding view behavior.
- Whether display-name uniqueness is enforced per group (unique display names inside one group). No user opinion captured; recommend "no uniqueness enforcement — two Bobs is a real trip scenario" and let the plan flag if this creates a specific problem.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project-level (locked scope + rationale)
- `.planning/PROJECT.md` — Core value proposition; Key Decisions (Expo/RNW, Supabase, Claude, citations correction, web-first); Constraints (trust model, scope discipline).
- `.planning/REQUIREMENTS.md` — AUTH-01..05, GRP-01..06 (Phase 1 scope); traceability table.
- `.planning/ROADMAP.md` — Phase 1 goal, requirements list, success criteria, schema bedrock notes, phase ordering rationale.

### Research (deep prior context — all HIGH confidence)
- `.planning/research/SUMMARY.md` — Executive synthesis, PROJECT.md citations correction, phase-by-phase implications; specifically the "Implications for Roadmap" section which locks the four foundational schema decisions (integer minor units, `group_members.id` indirection, reserved FX columns, append-only `expense_history`) as Phase 1 responsibilities.
- `.planning/research/STACK.md` — Verified stack picks (Expo SDK 57, Expo Router, React Native Web, Supabase, Postgres 17, Dinero.js, Zod v4, NativeWind 4.2.6, TS 5.9 with TS 7 spike option, Zustand, TanStack Query). Supabase Auth quickstart maturity noted; Apple Sign-In requirement flagged (Phase 1 is web-first, so Apple Sign-In is a deferred v2 concern per REQUIREMENTS.md NAT-03 — not a Phase 1 blocker).
- `.planning/research/ARCHITECTURE.md` — Group/Membership component design, `group_members` schema shape with nullable `user_id` + `display_name` + lifecycle `status`, the `group_members.id` indirection pattern (financial rows never reference `users.id`).
- `.planning/research/FEATURES.md` — Table-stakes competitor benchmark (accounts, groups, placeholder members with designed-in claim/merge path — explicitly avoiding Splitwise's un-mergeable ghost accounts).
- `.planning/research/PITFALLS.md` — Pitfall #12 (non-user privacy — model placeholder members as first-class identity records with audit trail and documented removal/correction path from day one, since the named person can't log in to request it themselves).

### External docs (referenced during discussion — verify current at plan time)
- Supabase Auth docs (`supabase.com/docs/guides/auth`) — email/password, Google OAuth, password recovery flow, session refresh token behavior. Verify current on plan-phase.
- Expo Router deep-linking docs — for the universal-link password reset (`/reset-password`) and per-placeholder claim link routes.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets

None — Phase 1 is greenfield. The repository contains only `README.md`, `CLAUDE.md`, and `.planning/`. No source tree, no `package.json`, no migrations. Phase 1 will bootstrap the Expo app, install the verified STACK.md dependencies, and land the initial Supabase schema.

### Established Patterns

None locally, but the following are locked by upstream context and MUST be honored:

- **Money as integer minor units** — even though no money is stored in Phase 1, any schema column that will ever hold money (reserved FX columns on the future `expenses` table, etc.) is `bigint` / `numeric(12,0)`, never `float`/`double`. Dinero.js is installed but unused in Phase 1.
- **`group_members.id` indirection** — every future financial row (`expense_shares`, `expense_payments`, etc.) will reference `group_members(id)`, never `users(id)`. Phase 1's job is establishing this indirection in the `group_members` table itself: `user_id` is nullable (placeholder members exist without a `users` row), `display_name` and `status` live on `group_members`.
- **Reserved FX columns on `expenses`** — Phase 1 creates the `expenses` table migration with `amount_original`, `currency_original`, `amount_group_currency`, `fx_rate_used`, `fx_rate_date` columns even though no expense CRUD ships until Phase 3 and FX doesn't ship until Phase 8. This is deliberate front-loading per SUMMARY.md.
- **Append-only `expense_history` audit table** — created in Phase 1's migration; the pattern (write history row in the same transaction as any expense mutation) is documented as a Phase 3 obligation, not something Phase 1 uses.
- **Stable, permanent `message_id` on `messages`** — Phase 1 creates the `messages` table skeleton with a stable UUID (or ULID) primary key convention so Phase 2 can start using it without a migration.
- **Row-Level Security** — every Supabase table Phase 1 creates has RLS enabled from day one. Group membership determines visibility. No table ships without a policy.

### Integration Points

- **Supabase Auth ↔ `users` / `group_members`:** Auth-created auth.users row triggers a public.users profile row on signup (via a Supabase auth webhook or `on_auth_user_created` trigger). Display name captured at signup is written to `public.users.display_name`.
- **Deep links:** Expo Router routes needed in Phase 1 — `/reset-password?token=...`, `/join/:groupToken` (reusable group link), `/claim/:placeholderToken` (per-placeholder claim link).

</code_context>

<specifics>
## Specific Ideas

- **Explanatory copy on the claim link UI** (D-14): the visionary user specifically asked that the app include a short inline explanation of what a claim link does, near the copy button. Phrasing example: *"This link lets Bob sign up and instantly become 'Bob' in this group — his expenses will already be here."* Downstream design work (potentially Phase 1 UI-spec) should honor this — the link is not a "generic invite," and users should not need to guess.
- **Full-screen confirm for already-signed-in claim** (D-16): the already-signed-in claim path deliberately uses an explicit, unmissable confirmation ("Claim Bob's identity in [Group]? His existing expenses will become yours.") because the operation is destructive-to-history (inheriting someone else's ledger) and cannot be triggered by an accidental tap.
- **Chat as day-one home** (D-08, D-19): even though there is no chat functionality in Phase 1, the Chat tab is the default landing tab inside a group, with an empty state. Phase 1 must ship the tab bar shell + empty-Chat placeholder screen — Phase 2 fills it in.

</specifics>

<deferred>
## Deferred Ideas

- **Admin/owner role split** (D-11 explicitly chose peer model): if future needs surface a real "protect the group from a rogue member" scenario, revisit as a v2 permissions feature. Not now.
- **Cross-group placeholder self-claim** ("You might be one of these placeholders" list on signup): considered as an alternative claim path; explicitly rejected in favor of per-link claim. Could return as a v2 enhancement once fuzzy-match ambiguity has been thought through.
- **Adder-approves-each-claim workflow**: rejected in favor of first-come-first-claim + revoke. Note in case abuse patterns emerge post-launch.
- **Group covers / colors / emoji** (D-18 chose text-only list): a possible v1.x visual polish once real users are in real groups. Not a Phase 1 concern.
- **Notification badges on Groups list / in-group tabs**: deferred to when there's something to notify about (Phase 2 chat, Phase 6 AI clarification pings).
- **Leave-group action UX placement**: not asked, not specified. Assume placement inside the group's Members-tab overflow menu; refine when it becomes relevant.
- **Password strength meter, wrong-password lockout, brute-force protection specifics**: standard Supabase Auth defaults acceptable for Phase 1; revisit if a specific attack surface is identified in security-review.

</deferred>

---

*Phase: 1-Foundation — Auth, Groups & Onboarding*
*Context gathered: 2026-07-14*
