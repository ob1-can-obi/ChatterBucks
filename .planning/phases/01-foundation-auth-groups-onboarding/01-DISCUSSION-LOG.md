# Phase 1: Foundation — Auth, Groups & Onboarding - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-07-14
**Phase:** 1-Foundation — Auth, Groups & Onboarding
**Areas discussed:** Onboarding flow shape, Invite link mechanics, Placeholder → real account claim, Member/group list surface

---

## Onboarding flow shape

### Q: After a brand-new user finishes sign-up (not via an invite link), where do they land?

| Option | Description | Selected |
|--------|-------------|----------|
| Forced create-group step | Sign-up → profile → required "Create your first group" screen → lands inside empty group | |
| Empty groups list with big CTA | Sign-up → profile → empty Groups screen with a single "Create a group" button | ✓ |
| Guided tour first | Sign-up → 3-4 tour cards → choice to create or wait | |

**User's choice:** Empty groups list with big CTA
**Notes:** User preferred never blocking the user; empty state is fine as a first surface.

### Q: When must display name and avatar be set?

| Option | Description | Selected |
|--------|-------------|----------|
| Display name required at sign-up, avatar deferred | Single form (email + password + display name); avatar optional later | ✓ |
| Both required at sign-up | Sign-up requires display name + avatar upload | |
| Both deferred to first group creation | Sign-up only takes email/password; name asked at group create | |

**User's choice:** Display name required at sign-up, avatar deferred
**Notes:** Initials avatar as fallback until image uploaded.

### Q: For a user who arrives via an invite link but is NOT signed up yet, what happens?

| Option | Description | Selected |
|--------|-------------|----------|
| Preview → sign-up → auto-join | Public preview (group name + inviter) → sign-up (name pre-filled if per-invitee) → auto-in-group | ✓ |
| Sign-up first, then join | Deep-link straight to sign-up with group ID stashed | |
| Show group in read-only mode first | Public read-only view with sign-up banner | |

**User's choice:** Preview → sign-up → auto-join

### Q: When a group creator lands in their brand-new empty group, what's the primary UI?

| Option | Description | Selected |
|--------|-------------|----------|
| Big 'Invite people' CTA on empty chat | Group opens on Chat (empty) with prominent Invite CTA + smaller "Add by name" | ✓ |
| Members-first empty state | Group opens on Members view with just the creator + CTAs | |
| Dedicated 'set up your group' checklist | 3-step checklist interstitial | |

**User's choice:** Big 'Invite people' CTA on empty chat

### Q: Auth method visual default on sign-in / sign-up screens?

| Option | Description | Selected |
|--------|-------------|----------|
| Google OAuth top, email below | "Continue with Google" primary; email/password secondary | |
| Email/password top, Google as secondary | Email/password form primary; "Or continue with Google" below | ✓ |
| Split 50/50 side-by-side | Both equally prominent | |

**User's choice:** Email/password top, Google as secondary

### Q: Is email verification required before the user can create/join a group?

| Option | Description | Selected |
|--------|-------------|----------|
| No — usable immediately, verify banner shown until confirmed | Fully usable; nag banner until verified | ✓ |
| Yes — must click verification link before proceeding | Blocks until email link is clicked | |
| Only required to invite others | Solo use allowed; must verify to send invites | |

**User's choice:** No — usable immediately, verify banner shown until confirmed

### Q: How long should sessions stay signed in on a device before requiring re-auth?

| Option | Description | Selected |
|--------|-------------|----------|
| Effectively forever (rolling refresh) | Supabase default: rotated refresh token, indefinite | ✓ (verified accounts only) |
| 30-day session, then re-auth | Refresh expires after 30 days inactivity | |
| Re-auth on every device switch | Session tightly bound to device | |

**User's choice:** Effectively forever (rolling refresh) — **but only for verified accounts.** Unverified accounts must re-sign-in every time they reopen the app.
**Notes:** User clarified this as a follow-up. Gives verification a real benefit; caps typo-email account persistence.

### Q: Password reset flow — where does the emailed reset link land the user?

| Option | Description | Selected |
|--------|-------------|----------|
| Web reset page inside the app | In-app /reset-password route with new-password form; auto-signed-in on submit | ✓ |
| Supabase-hosted reset page | Supabase's hosted UI | |
| Reset via one-time code (no link) | 6-digit code emailed instead of a link | |

**User's choice:** Web reset page inside the app

---

## Invite link mechanics

### Q: What kind of invite link does a group generate?

| Option | Description | Selected |
|--------|-------------|----------|
| Reusable group link + per-placeholder claim links | Two distinct link types — one general reusable, one identity-claim | ✓ |
| Reusable group link only | One link per group; placeholder claim is a separate flow | |
| Per-invitee only | Every invite typed to a specific person; no general link | |

**User's choice:** Reusable group link + per-placeholder claim links

### Q: Reusable group link — how long does it stay valid?

| Option | Description | Selected |
|--------|-------------|----------|
| Valid until manually revoked | No expiration; revocable | ✓ |
| Auto-expire after 7 days | Weekly rotation with regeneration | |
| Expire on N uses (e.g., 20 joins) | Use-count cap | |

**User's choice:** Valid until manually revoked

### Q: Who in a group can generate/share the reusable invite link and add placeholder members?

| Option | Description | Selected |
|--------|-------------|----------|
| Any member | Peer model, no admin hierarchy | ✓ |
| Creator only (owner role) | Only creator can invite/add/revoke | |
| Any member for invites, creator only for revoke | Compromise position | |

**User's choice:** Any member

### Q: Already-signed-in existing member clicks the reusable group link?

| Option | Description | Selected |
|--------|-------------|----------|
| Deep-link into the group (no join action) | Silent navigation to group | ✓ |
| Show 'you're already in this group' confirmation | Explicit modal | |
| Deep-link + toast confirmation | Navigate with passive toast | |

**User's choice:** Deep-link into the group (no join action)

---

## Placeholder → real account claim

### Q: What is the PRIMARY path for turning a placeholder 'Bob' into the real signed-up Bob (keeping all Bob's expense history)?

| Option | Description | Selected |
|--------|-------------|----------|
| Per-placeholder claim link — whoever accepts becomes Bob | Unique link tied to that placeholder; sign-up via link = auto-claim | ✓ (with inline explanatory UI copy) |
| Signed-up user browses & self-claims | New signup sees "You might be one of these placeholders" list | |
| Group member manually assigns | Existing member picks Bob's real account from a search | |

**User's choice:** Per-placeholder claim link, **plus** an inline UI note near the copy button explaining what the link does (so recipients understand it's an identity claim, not a generic invite).
**Notes:** User initially didn't understand the question. After a plain-language re-explanation of the Splitwise ghost-account problem and the three claim paths, they selected Option 1 and requested the explanatory UI copy.

### Q: What happens if the per-placeholder claim link ends up in the wrong hands?

| Option | Description | Selected |
|--------|-------------|----------|
| First-come-first-claim, revocable | Whoever accepts first wins; revocable from group settings | ✓ |
| Adder must approve each claim | Creator gets a "confirm: is this really Bob?" notification | |
| Claim link requires a matching email/phone at signup | Adder pre-registers Bob's email | |

**User's choice:** First-come-first-claim, revocable

### Q: What if an already-signed-in user clicks a claim link for placeholder 'Bob'?

| Option | Description | Selected |
|--------|-------------|----------|
| Show explicit confirm: 'Claim Bob's identity in [Group]?' | Full-screen explainer with yes/no | ✓ |
| Block — claim links only work at fresh signup | Refuse; require sign-out | |
| Silently attach placeholder to their account | Just do it | |

**User's choice:** Show explicit confirm

### Q: Can group members edit a placeholder BEFORE it's claimed?

| Option | Description | Selected |
|--------|-------------|----------|
| Any member can rename or delete unclaimed placeholders | Peer edits; audit trail records changes | ✓ |
| Only the adder can edit/delete | Ownership model | |
| No edits — delete and re-add | Immutable placeholders | |

**User's choice:** Any member can rename or delete unclaimed placeholders

---

## Member/group list surface

### Q: Landing on the Groups list — how are groups displayed?

| Option | Description | Selected |
|--------|-------------|----------|
| Vertical list, each row shows group name + members preview + settle-up currency chip | WhatsApp/iMessage-style row list sorted by activity | ✓ |
| Card grid — 2 columns of visual group cards | Cover color/emoji per card | |
| Compact list — just names, currency badge only on tap | Ultra-dense text-only | |

**User's choice:** Vertical list with settle-up currency chip

### Q: Inside a group's Members view, how are unclaimed placeholder members visually distinguished?

| Option | Description | Selected |
|--------|-------------|----------|
| Flat list with a small 'not signed up' pill | Single sorted list with pill affordance on placeholders | ✓ |
| Two sections — 'Members' and 'Added by name' | Explicit visual split | |
| Dashed avatar border, no explicit label | Visual convention only | |

**User's choice:** Flat list with a small 'not signed up' pill

### Q: Inside a group, how do users navigate between Chat / Expenses / Ledger / Members?

| Option | Description | Selected |
|--------|-------------|----------|
| Bottom tab bar inside group scope | Chat / Expenses / Ledger / Members (Expenses & Ledger stubbed in Phase 1) | ✓ |
| Top segmented control (iOS-native style) | Segmented control at top | |
| Hamburger side menu | Left-drawer menu | |

**User's choice:** Bottom tab bar inside group scope

### Q: At the top level (outside any group) — what shows in the app shell?

| Option | Description | Selected |
|--------|-------------|----------|
| Just Groups list + Profile | Groups list primary; profile icon top-right; no root tab bar | ✓ |
| Bottom tabs: Groups / Profile | Two-tab root | |
| Groups list only, profile inside settings modal | Even more minimal; profile behind gear | |

**User's choice:** Just Groups list + Profile

---

## Claude's Discretion

- Rate limits / abuse controls on signup / link create / claim endpoints (recommend Supabase defaults; plan should surface).
- Exact URL shape and token format for reusable group links and per-placeholder claim links.
- Whether display-name uniqueness is enforced inside a single group (recommendation: no enforcement — two Bobs is a real trip scenario).
- Placeholder `status` enum values beyond claimed/unclaimed — only introduce what Phase 1 flows require.
- Password strength UI, error message copy, keyboard-avoiding view behavior.

## Deferred Ideas

- Admin/owner role split (v2 permissions concern; peer model chosen for Phase 1).
- Cross-group placeholder self-claim ("You might be one of these placeholders" list).
- Adder-approves-each-claim workflow.
- Group covers / colors / emoji.
- Notification badges (deferred until Phase 2 chat exists).
- Leave-group action placement (assume Members-tab overflow menu; refine later).
- Password strength meter, wrong-password lockout tuning (Supabase defaults for Phase 1).
