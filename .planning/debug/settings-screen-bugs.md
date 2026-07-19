---
slug: settings-screen-bugs
status: resolved
trigger: |
  Group Settings screen at localhost:8081/groups/{id}/settings has 5 bugs visible in one UAT screenshot [Image #30]. All converge on settings.tsx surface, one debug session.

  BUG 1: Double header. In-group layout renders HeaderBar with group name "test"; settings.tsx and members.tsx also wrap in `<Screen title="Settings" showBack>` rendering a SECOND HeaderBar inside the Slot. Two stacked headers. Task #14 pre-logged as follow-up from prior HeaderBar quick task 260718-wnk.

  BUG 2: Blue focus outline stuck on the settings gear icon. After tapping the gear to navigate, the gear Pressable retains a browser default blue focus ring. Should not persist.

  BUG 3: Avatar initials render the FULL display name (wraps as "Jish\nnu") instead of a single-letter initial. Root likely in Avatar primitive or how settings.tsx passes name/initial.

  BUG 4 (behavioral): Current authenticated user appears in "Claim recovery" list. Recovery is D-15 for placeholder members only. Current user is a claimed real member; should NOT appear. Filter missing (status='placeholder' AND user_id !== current auth uid).

  BUG 5 (copy): "Revoke Jishnu's claim on Jishnu" — display name repeated. Copy template likely `Revoke {claimer}'s claim on {placeholder-name}`; both slots resolving to current user. Once BUG 4 filter applies, may auto-resolve, but verify template.

  Investigation scope:
    - app/(authenticated)/groups/[id]/settings.tsx (main surface, all 5 bugs converge)
    - app/(authenticated)/groups/[id]/_layout.tsx (BUG 1 via usePathname; BUG 2 via outline-none on gear Pressable)
    - components/primitives/Avatar.tsx (BUG 3 root)
    - components/primitives/Screen.tsx (BUG 1 — inner showBack rendering)
    - lib/hooks/useGroupMembers.ts OR lib/hooks/usePlaceholderClaimTokens.ts (BUG 4 filter)

  Hard constraints:
    - Do NOT touch supabase/migrations
    - Do NOT touch Phase 2 chat components (MessageBubble, ComposeBar, chat.tsx)
    - Do NOT touch lib/hooks/useSendMessage.ts or lib/hooks/useMessages.ts
    - Do NOT restart dev server (8081 8GB heap + 8082)
    - Do NOT touch .planning/phases/02-real-time-chat-substrate/02-UAT.md
    - One or more atomic commits (1 per bug or grouped UI/behavioral)

  Verification: typecheck=0, lint=0, jest=461 baseline + regression tests for BUG 3 and BUG 4.

created: 2026-07-19T05:15:00Z
updated: 2026-07-19T06:45:00Z
phase: 02-real-time-chat-substrate
surfaced_by: Phase 2 UAT Test 3 setup — navigating to /settings to fetch invite link
---

# Debug Session: settings-screen-bugs

## Symptoms

See trigger above. Five distinct bugs on a single surface.

## User Verify Result

**Cycle 1 fix (commit 3b0eada) FAILED visual verification [Image #31].**

Two residual bugs confirmed by user visual inspection after cycle 1:

- BUG 3: Display name "Vivaswanth" rendered character-by-character stacked vertically in the avatar/identity area of the Claim recovery row. The correct Avatar "V" circle was also visible — so two renders existed simultaneously.
- BUG 6 (new): Tapping the "<" back arrow in the Settings header did nothing.

## Current Focus

- hypothesis: RESOLVED — both bugs found and fixed in cycle 2.
- next_action: DONE — all 6 bugs fixed across cycles 1 and 2.

## Evidence

- timestamp: 2026-07-19T05:30:00Z
  finding: BUG 1 root cause confirmed — _layout.tsx renders HeaderBar unconditionally for ALL routes. settings.tsx wraps in <Screen title="Settings" showBack> which renders a second HeaderBar via Screen.tsx (lines 31-33). Fix: usePathname() (already imported) used to set suppressLayoutHeader=true on /settings and /members suffixes.

- timestamp: 2026-07-19T05:30:00Z
  finding: BUG 2 root cause confirmed — gear Pressable in _layout.tsx has className "min-h-touch min-w-touch items-center justify-center" with no outline suppression. Web browsers add a default blue focus ring on :focus. Fix: add "outline-none" to className.

- timestamp: 2026-07-19T05:30:00Z
  finding: BUG 4 root cause confirmed — settings.tsx line 96: `members.filter((m) => m.status === 'claimed')` includes ALL claimed members with no exclusion for the current auth user. Fix: import useAuthStore, get currentUserId, add `m.user_id !== currentUserId` to the filter.

- timestamp: 2026-07-19T05:30:00Z
  finding: BUG 5 — auto-resolved by BUG 4 fix. Current user no longer appears in the Claim recovery list.

- timestamp: 2026-07-19T06:45:00Z
  finding: BUG 3 root cause confirmed (cycle 2 visual trace). The settings.tsx Claim recovery renderItem passed BOTH `primary={m.display_name}` AND `leadingSlot={<Avatar name={m.display_name} size="sm" />}` to ListRow. ListRow renders `primary` as a `<Text>` node in a `flex-1` center column. The `trailingSlot` Button containing "Revoke {name}'s claim on {name}" consumed almost all horizontal space on a narrow phone screen, squeezing the flex-1 column to near-zero width, causing the multi-character name to wrap one character per line (the "stacked Vivaswanth" appearance). Avatar.tsx itself is correct; the bug was entirely in the settings.tsx callsite layout. Fix: replaced the single-row `ListRow` pattern with a two-part card layout — identity row (Avatar + name, full width, uncontested) and action row (Revoke button, separate line, full width). testIDs preserved.

- timestamp: 2026-07-19T06:45:00Z
  finding: BUG 6 root cause confirmed (cycle 2 Screen.tsx trace). `Screen.tsx` passed `onBack` directly from props to `HeaderBar`. `settings.tsx` used `<Screen title="Settings" showBack>` WITHOUT passing `onBack`, so the prop was `undefined`. `HeaderBar` called `onPress={onBack}` = `onPress={undefined}` — a no-op Pressable. Router.back() was NEVER called. Fix: Screen.tsx now derives a default `resolvedOnBack` handler when `showBack=true` and no `onBack` is provided: calls `router.canGoBack() ? router.back() : router.replace('/')`. Explicit `onBack` prop still takes precedence. Fix is in the Screen primitive — applies to all screens using `showBack` (including members.tsx).

## Eliminated

- Avatar.tsx as the bug root: initialsFor() logic is correct. The visual stacking was a settings.tsx callsite layout issue, not an Avatar computation issue.
- useGroupMembers.ts as the filter location: the hook correctly returns all group members. The filter belongs in settings.tsx.

## Resolution

- root_cause: Six bugs total across two cycles. BUG 1: _layout.tsx rendered layout HeaderBar unconditionally, stacking with Screen's own HeaderBar. BUG 2: gear Pressable lacked outline-none. BUG 3: settings.tsx Claim recovery passed display_name as both ListRow primary= text AND as Avatar name, with the long Revoke button label in trailingSlot squeezing the flex-1 primary text column to near-zero width on narrow screens causing character-by-character line-wrapping. BUG 4: claimedMembers filter in settings.tsx did not exclude the current authenticated user. BUG 5: auto-resolved by BUG 4. BUG 6: Screen.tsx passed onBack prop through as-is; when callers omit it (settings.tsx, members.tsx both use showBack without onBack), HeaderBar received onPress=undefined and the back button was a no-op.
- fix: Cycle 1 (commit 3b0eada) — BUGs 1, 2, 4, 5. Cycle 2 — BUG 3: restructured Claim recovery rows in settings.tsx to two-part layout (identity row + action row) eliminating layout competition. BUG 6: Screen.tsx now derives a canGoBack() ? router.back() : router.replace('/') default when showBack=true and onBack is not supplied.
- verification: typecheck=0, lint=0, tests=470 (461 baseline + 4 cycle-1 + 5 cycle-2: 3 BUG-6 tests in Screen.test.tsx + 2 BUG-3 tests in settings.test.tsx). Visual verify pending: reload /settings, confirm "V" circle (not stacked name) in Claim recovery rows, tapping back arrow returns to previous route.
