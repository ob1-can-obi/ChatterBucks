# Phase 1 — UI-Spec Divergence Log

**Date:** 2026-07-14
**Status:** Resolved

During Phase 1 execution, 5 divergences between shipped code and the original UI-SPEC.md were surfaced by Plan 01-12's verbatim-copy assertions. This log records the resolution for each.

## Resolved by code fix

### IV — Sign-up query-param handoff (BUG — fixed)

**Shipped (before fix):** `app/(auth)/sign-up.tsx` ignored the `?claimToken=&displayName=` query params that `/claim/[token]` route redirects with after a signed-out user taps "Sign up as {Name}". Result: after successful sign-up, the auto-claim never fired — placeholder remained unclaimed, user stranded on empty Groups list.

**Fix (commit `21dc697`):**
- Read `claimToken` + `displayName` from `useLocalSearchParams`
- Pre-fill display name TextInput (satisfies D-07 requirement: "display name pre-filled from placeholder if the link is a per-placeholder claim link")
- Post-sign-up `useEffect` fires `useClaimPlaceholder.mutate({ token })` with `claimedRef` double-fire guard
- Success → route to `/groups/{group_id}/chat`
- Failure (e.g., D-15 wrong-hands: someone else claimed first) → destructive Toast + fall through to `/`

Test coverage: 5 new cases in `app/(auth)/sign-up.test.tsx`.

### V — Settings per-row revoke button label (SAFETY — fixed)

**Shipped (before fix):** Generic `"Revoke claim"` button label on every row in Group Settings.

**Fix (commit `06c3f58`):** Now renders UI-SPEC line 227 template `"Revoke {display_name}'s claim on {display_name}"`. For destructive actions on financial data, explicit is safer than generic — user sees exactly whose claim they're revoking before tapping.

Note: Phase 1's `group_members` table doesn't preserve the original placeholder name post-claim. Both template slots use the current `display_name`. Extracting the historical placeholder name from `expense_history` audit trail is a Phase 3+ concern (audit table exists but no read path in Phase 1).

## Accepted as spec drift (shipped copy is retained)

### I — `/join/{token}` revoked-link copy

- **UI-SPEC expected:** unified `"no longer valid"` message
- **Shipped:** `"Link unavailable"` (title) + `"has been revoked"` (body)
- **Resolution:** Accept shipped. Rationale: two-line specific messaging is more helpful than a single generic phrase; matches the pattern used elsewhere in the app for EmptyState (title + body).
- **Follow-up:** Update UI-SPEC in Phase 2's design contract to codify the title+body pattern for revoked-token screens.

### II — `/claim/{token}` signed-out heading

- **UI-SPEC expected:** substring `"invited you to Trip to Japan"`
- **Shipped:** `"{Name}'s spot in {Group} is waiting."`
- **Resolution:** Accept shipped. Rationale: a claim link isn't strictly an "invitation" — the placeholder was already added by an existing member. "Spot is waiting" more accurately conveys the semantic (someone made room for you, you're being invited to step into an existing identity, not create a new one). This distinction matters for the trust model.
- **Follow-up:** Update UI-SPEC to distinguish invite-link copy from claim-link copy explicitly.

### III — `/claim/{token}` signed-out CTA

- **UI-SPEC expected:** `"Sign up to join"`
- **Shipped:** `"Sign up as {Name}"`
- **Resolution:** Accept shipped. Rationale: paired with divergence II, this makes the identity-inheritance nature of the action explicit at the CTA level (not hidden until D-16 full-screen confirm). Sets user expectation before they commit.
- **Follow-up:** Update UI-SPEC alongside divergence II.

## Summary

| Divergence | Category | Resolution |
|-----------|----------|-----------|
| IV | Functional bug | Fixed in `21dc697` |
| V | Safety copy | Fixed in `06c3f58` |
| I | Spec drift | Accept shipped, update UI-SPEC in future |
| II | Spec drift | Accept shipped, update UI-SPEC in future |
| III | Spec drift | Accept shipped, update UI-SPEC in future |

Phase 1 code now matches its own internal consistency; the accepted-drift entries are follow-ups for spec documentation, not code work.
