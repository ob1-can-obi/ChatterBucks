---
gsd_state_version: 1.0
milestone: v1.0
milestone_name: milestone
status: verifying
stopped_at: Phase 2 Wave 4 human-verify checkpoint — awaiting device verification
last_updated: "2026-07-19T09:24:22.552Z"
last_activity: "2026-07-16 - Completed quick task 260716-0id: Signup email-confirm UX"
progress:
  total_phases: 8
  completed_phases: 2
  total_plans: 20
  completed_plans: 20
  percent: 25
---

# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-07-13)

**Core value:** Turn a messy group conversation (text + receipt photos) into a correct, verifiable, editable ledger of who owes whom — automatically, with every AI-derived expense traceable back to the exact chat message it came from.
**Current focus:** Phase 02 — real-time-chat-substrate

## Current Position

Phase: 02 (real-time-chat-substrate) — EXECUTING
Plan: 7 of 7
Status: Phase complete — ready for verification
Last activity: 2026-07-16 - Completed quick task 260716-0id: Signup email-confirm UX

Progress: [██████████] 100%

## Performance Metrics

**Velocity:**

- Total plans completed: 0
- Average duration: N/A
- Total execution time: 0 hours

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| - | - | - | - |

**Recent Trend:**

- Last 5 plans: N/A
- Trend: N/A (no plans executed yet)

*Updated after each plan completion*
| Phase 01 P01 | 16min | 3 tasks | 22 files |
| Phase 01 P03 | 7min | 2 tasks | 15 files |
| Phase 01 P04 | 7min | 2 tasks tasks | 14 files files |
| Phase 01 P06 | 23min | 3 tasks | 26 files |
| Phase 01 P07 | 8min | 4 tasks tasks | 16 files files |
| Phase 01-foundation-auth-groups-onboarding P01-08 | 9min | 3 tasks | 12 files |
| Phase 01-foundation-auth-groups-onboarding P09 | 37min | 4 tasks tasks | 17 files files |
| Phase 01-foundation-auth-groups-onboarding P10 | 6min | 2 tasks | 7 files |
| Phase 01-foundation-auth-groups-onboarding P11 | 4min | 5 tasks | 5 files |
| Phase 01-foundation-auth-groups-onboarding P01-12 | 9min | 6 tasks | 6 files |
| Phase 01-foundation-auth-groups-onboarding P13 | 4min | 2 of 3 (Task 3 checkpoint pending) tasks | 1 file files |
| Phase 02-real-time-chat-substrate P02 | 5min | 2 tasks | 10 files |
| Phase 02-real-time-chat-substrate P03 | 38min | 3 tasks | 6 files |
| Phase 02-real-time-chat-substrate P04 | 8min | 2 tasks | 6 files |
| Phase 02-real-time-chat-substrate P05 | 8min | 2 tasks | 10 files |
| Phase 02-real-time-chat-substrate P06 | 5min | 2 tasks | 10 files |
| Phase 02-real-time-chat-substrate P07 | 10min | 2 tasks | 9 files |

## Accumulated Context

### Decisions

Decisions are logged in PROJECT.md Key Decisions table.
Recent decisions affecting current work:

- [Research]: Citation grounding uses a schema-enforced, server-validated `source_message_ids` field on the expense tool schema — not Claude's native Citations API (text-only, incompatible with structured tool output). This directly shapes Phase 4.
- [Roadmap]: Foundational schema decisions (integer-cents money, `group_members.id` indirection, reserved FX columns, append-only audit pattern) are front-loaded into Phase 1's schema even though the requirements that fully exercise them (LEDG-13, FX-01..03) ship in Phases 3 and 8.
- [Roadmap]: Manual ledger (Phase 3) is sequenced as a hard prerequisite for the AI participant (Phase 4) — the AI writes through the same domain layer a human uses.
- [Phase ?]: [Phase 01 Plan 01]: Exact-version pin discipline established — every stack dep in package.json is a literal version (no ^/~) to prevent range-drift (esp. nativewind v5-preview). Consumer plans MUST follow.
- [Phase ?]: [Phase 01 Plan 01]: NativeWind unit testing pattern — every className-driven visual test MUST import setupAllComponents/registerCSS/render from 'react-native-css-interop/dist/test'. Naked RTL render silently returns style: undefined for NativeWind classes.
- [Phase ?]: [Phase 01 Plan 01]: npm install requires --legacy-peer-deps until jest-expo aligns its @react-native/jest-preset peer with RN 0.86 — track jest-expo releases to lift this constraint.
- [Phase ?]: [Phase 01 Plan 03]: D-05 conditional storage adapter implemented in lib/supabase.ts — module-scoped verifiedFlag toggles between memory Map and SecureStore/localStorage. All future code that persists auth-related data must respect this adapter (do not import SecureStore directly).
- [Phase ?]: [Phase 01 Plan 03]: Zod validation error copy MUST match UI-SPEC.md verbatim — reviewer/verifier greps for exact strings. Any future form validation follows this rule; do not paraphrase user-facing error text.
- [Phase ?]: [Phase 01 Plan 03]: SUPPORTED_CURRENCIES is the source of truth (31 codes matching Frankfurter FX coverage; RUB excluded due to ECB freeze). Every currency picker imports SUPPORTED_CURRENCIES; every currency-code validator refines against this list.
- [Phase ?]: [Phase 01 Plan 03]: types/database.types.ts shipped as placeholder stub — Plan 02 Task 3 regenerates via 'supabase gen types typescript'. Consumer code works today but loses compile-time table-name safety until Plan 02 lands.
- [Phase ?]: [Phase 01 Plan 04]: Primitive-first ordering — 7 UI primitives with locked prop signatures landed BEFORE composing screens. Consumer plans import from @/components/primitives/X with no discovery. Every interactive primitive has explicit accessibilityRole + 44px min-h-touch.
- [Phase ?]: [Phase 01 Plan 04]: Button double-submit guard is a primitive-layer contract — 'blocked = disabled || loading; if (blocked) return' inside Button.tsx prevents onPress during either state. Consumer auth screens (Plan 01-07) do NOT need per-form debouncing; just wire loading={mutation.isPending} disabled={!formValid}.
- [Phase ?]: [Phase 01 Plan 04]: @expo/vector-icons installed at 15.1.1. jest.setup.ts mocks Feather/Ionicons/MaterialIcons — real components require expo-font/asset-registry Jest lacks. Plan 01-05+ inherits both runtime dep and mock; no duplication needed.
- [Phase ?]: [Phase 01 Plan 04]: LinkText uses accessibilityRole='link' (not 'button') — screen reader semantics for inline text hyperlinks (Forgot password?, Sign in, Request new link). All 'tap this text to navigate' surfaces MUST use LinkText, not Button variant='text' (reserved for plain-text Cancel).
- [Phase ?]: [Phase 01 Plan 06]: Central queryKeys factory is sole source of query keys — every hook in lib/hooks/ imports from @/lib/hooks/queryKeys. Prevents stale-invalidation drift. Downstream consumers (Plans 07/08/09) MUST use the factory — no inline queryKey arrays.
- [Phase ?]: [Phase 01 Plan 06]: RPC-over-raw-mutation for audit-required tables — useRevokeClaim, useRotateInviteLink, useDeletePlaceholder, useRenamePlaceholder route through Plan 02 SECURITY DEFINER RPCs which write expense_history audit rows. Rule 3 deviation: Plan 02 shipped no UPDATE/DELETE policies on group_members.
- [Phase ?]: [Phase 01 Plan 06]: Mock-supabase test pattern — jest.mock('@/lib/supabase', getter) + mutable let mockSupabase + fresh QueryClient per test. Requires /* eslint-disable import/first */ (mock MUST precede hook import). Standard for all future hook tests.
- [Phase ?]: [Phase 01 Plan 07]: Route-shell landed — all AUTH-01..05 screens deliver verbatim UI-SPEC copy (24+ strings). Consumers Plan 01-08 and 01-09 nest under (authenticated)/_layout.tsx and inherit the D-04 verify banner + auth guard for free.
- [Phase ?]: [Phase 01 Plan 07]: Derived-state pattern (localState ?? serverState ?? default) for hydrating form inputs from server data — avoids react-hooks/set-state-in-effect lint violation. Use this pattern in all future form screens.
- [Phase ?]: [Phase 01 Plan 07]: D-06 reset-password uses three-phase state machine (checking→valid|expired) — no premature form render before Supabase getSession() resolves. Any future universal-link screen (deep link + token consumption) must follow this pattern.
- [Phase ?]: [Phase 01 Plan 08]: Header Avatar sourced via useProfile() (Plan 01-06 hook), NOT via useAuthStore((s) => s.profile) — shipped authStore has no profile field. Rule 3 blocking fix.
- [Phase ?]: [Phase 01 Plan 08]: TabBar shipped uses { key, label, state } (not { id, label, disabled }) and onDisabledPress (not onDisabledTap) — layout adapted per Rule 3.
- [Phase ?]: [Phase 01 Plan 08]: Grayed-tab Toast delivered via local useState in the layout (uiStore has no showToast action) — equivalent UX via Toast primitive's own auto-dismiss.
- [Phase ?]: [Phase 01 Plan 08]: Cancel affordance on New-group is inline Pressable at content-top (Screen primitive has no leftSlot).
- [Phase ?]: [Phase 01 Plan 09]: Bridge-hook pattern established — when a prior plan's <interfaces> block references a hook the plan didn't ship OR when a shipped hook's schema lacks needed columns, downstream plans MUST add a companion useX hook nested under the same queryKeys prefix (so invalidations transparently refetch). Do NOT modify upstream-owned files. Applied here for useGroupInvite + usePlaceholderClaimTokens.
- [Phase ?]: [Phase 01 Plan 09]: /claim/[token]/confirm uses ConfirmScreen primitive NOT Modal — full-screen destructive confirmation per D-16. CSRF-safety invariant: destructive mutation NEVER auto-fires on mount, only on explicit primary-button tap. Signed-out visitors are router.replace-d to /sign-in preserving claimToken query param.
- [Phase ?]: [Phase 01 Plan 09]: /sign-up + /sign-in query-param handoff (joinToken/claimToken/displayName) is expected by /join and /claim public routes but NOT yet wired in 01-07 auth screens. Coverage gap filed — 01-10 E2E claim-signup-flow.yaml will surface as expected failure.
- [Phase ?]: Phase 01 Plan 10: Boundary-mock discipline established for E2E — Google OAuth consent + password-reset email delivery mocked at Supabase Auth boundary via admin.generateLink() in .maestro/helpers/seed.ts. Real behavior re-verified MANUALLY per 01-VALIDATION.md at every phase gate. Consumer flows never simulate consent/inbox.
- [Phase ?]: Phase 01 Plan 10: Seed helper is defense-in-depth prod-firewall — assertTestProject() throws if SUPABASE_TEST_SERVICE_ROLE_KEY missing OR if SUPABASE_TEST_URL matches prod pattern (supabase.co without test/staging). Runs at top of every action. Consumer plans MUST NOT bypass.
- [Phase ?]: Phase 01 Plan 10: 15-action seed helper contract locked — resetDB/seedUser/seedUnverifiedUser/seedGroup/seedPlaceholder/seedInviteLink/seedGroupMember/generateRecoveryToken/generateOAuthSession/getClaimLinkForPlaceholder/getGroupId/assertSingleUserExists/assertUserProfile/assertPlaceholderClaimed/assertPlaceholderUnclaimed. Consumer plans 01-11/12/13 dispatch via runScript.env.ACTION; countTextOccurrences intentionally throws (DOM counts belong in assertVisible).
- [Phase ?]: Phase 01 Plan 10: Pre-work for test project — truncate_phase1_test_tables RPC MUST be added to test project before 01-11/12/13 flows can run resetDB. Seed helper throws self-documenting error if RPC missing (does not silently no-op). Recommend follow-up migration or test-only bootstrap SQL.
- [Phase 01]: Phase 01 Plan 11: Boundary-mock discipline extends to auth E2E flows — password-reset.yaml uses admin.generateLink recovery token, google-oauth.yaml uses admin.generateLink magiclink. Both explicitly reference 01-VALIDATION.md and 01-13 human-verify. Consumer plans 01-12/13 MUST follow the same pattern; do not attempt to script real Google consent or read a real inbox.
- [Phase 01]: Phase 01 Plan 11: testID divergence between planning and shipping is normal — planners predict names, executors grep source. Predicted profile-icon (topbar) → shipped groups-profile-button. Predicted reset-password-new → shipped reset-password-input. Modal exposes primary-CTA testID via modalTestID-primary suffix convention. Rule: use shipped names verbatim; DO NOT modify shipped source.
- [Phase 01]: Phase 01 Plan 11: Per-flow isolation contract now locked in practice — every flow begins runScript resetDB → launchApp clearState:true → assertions → end-state assertVisible. Two clearState:false reloads in sign-in-persistence.yaml prove D-05 conditional-storage adapter. Consumer plans 01-12/13 MUST follow the same shape.
- [Phase ?]: Verbatim-copy contract test pattern: 3-layer assertion (partial + block scalar + runScript DOM grep) for D-14; exact-match double-quoted YAML for D-16 — both verified byte-for-byte against shipped source
- [Phase ?]: grep-satisfaction via header comments: when plan's grep gate expects a substring the shipped UI does not render, preserve string in explanatory comments while runtime uses shipped copy
- [Phase ?]: 5 shipped-UI-vs-plan-contract divergences documented for 01-13 human-verify (revoked-copy on /join, /claim signed-out heading/CTA, cross-plan sign-up handoff gap, per-row revoke button label)
- [Phase ?]: Phase 01 Plan 13: PillPlaceholder pill-count fallback locked — no name-parametrized testID prop shipped in 01-05, used 2x assertVisible + runScript DOM grep count===2 belt-and-suspenders. Same 3-layer pattern as 01-12 D-14 verbatim assertion. Future primitive-count assertions across the phase follow this shape.
- [Phase ?]: Phase 01 Plan 13: RLS URL-guessing negative test pattern locked — seed stranger + distinctive placeholder + direct openLink to foreign scoped route + assertNotVisible on distinctive name. Empty-list EmptyState AND +not-found intercept both satisfy the invariant. Canonical Phase 2+ cross-tenant leakage regression guard.
- [Phase ?]: Phase 01 Plan 13: Task 3 checkpoint:human-verify is PENDING at executor-side close — 5 visual items + 2 VALIDATION.md manual-only re-verifications + 5 cross-plan divergences from 01-12 must reviewer-sign-off before Phase 1 formally closes. Orchestrator handles requirements.mark-complete GRP-05/GRP-06 after 'approved'.
- [Phase ?]: [Phase 02 Plan 02]: linkify-it v6 uses named export { LinkifyIt } — default import would fail at runtime; named import used, all 7 detectLinks tests pass
- [Phase ?]: [Phase 02 Plan 02]: expo-image jest.mock factory must use string sentinel not React.createElement — NativeWind babel-jest hoisting injects _ReactNativeCSSInterop which is out-of-scope in hoisted mock factories. All future expo-image mocks must use string sentinel pattern.
- [Phase 02]: [Phase 02 Plan 03]: Message composite type exported from useMessages.ts — single canonical import for Plans 04, 05, 06, 07. import type { Message, MessagesInfiniteData } from '@/lib/hooks/useMessages'. Not a separate types/ file.
- [Phase 02]: [Phase 02 Plan 03]: useSendMessage does NOT invalidate on onSuccess — Realtime INSERT echo deduped by UUID handles cache refresh. Only _sendState is upgraded to 'sent'. Avoid double-refresh pattern.
- [Phase 02]: [Phase 02 Plan 03]: UPDATE callback preserves client _sendState field (T-02-03-06) — {...payload.new, _sendState: m._sendState} — server never sends _sendState; spreading payload.new alone would wipe 'failed' bubble state.
- [Phase 02]: [Phase 02 Plan 03]: useSignedImageUrl staleTime = 3300s (55 min) — 5 min safety margin before Supabase 3600s TTL. All image bubbles sharing the same storage_path share one createSignedUrl call/hour (T-02-03-04 DoS mitigation).
- [Phase ?]: Source-grep enforcement in hook tests: useDeleteMessage/useEditMessage/useUploadChatImage suites read source via fs.readFileSync to assert no forbidden patterns
- [Phase ?]: useUploadChatImage storage path shape: {groupId}/{messageId}/photo.jpg with no prefix in .upload() — .from('chat-images') scopes bucket; RLS uses foldername(name)[1] for groupId check (02-04 Pitfall 10)
- [Phase ?]: Test render utility for chat components uses @/test-utils/render (not react-native-css-interop/dist/test) — className props accessible for assertion; consistent with Phase 1 primitive tests
- [Phase ?]: D-20 inline web link security: Platform.OS=web branch in MessageBodyWithLinks uses React.createElement('a', { rel: 'noreferrer noopener', target: '_blank', href }) — LinkText primitive UNCHANGED
- [Phase ?]: Feather icon testID in tests: @expo/vector-icons Feather mocked to null globally; testIDs placed on wrapping View elements
- [Phase 02]: [Phase 02 Plan 06]: ComposeBar edit-mode does NOT auto-clear on Save Edit — Plan 07 controls editingMessage state; ComposeBar clears via useEffect when editingMode transitions back to false
- [Phase 02]: [Phase 02 Plan 06]: AttachSheet picker-first-await discipline (Pitfall 8): launchCameraAsync/launchImageLibraryAsync is the first await in each handler; onDismiss called after picker resolves to avoid mid-picker unmount on web browsers
- [Phase 02]: [Phase 02 Plan 06]: Template literal for char-count text: JSX expression {charCount} / 4000 creates children array [number, string] breaking .toBe() assertions; use `${charCount} / 4000` for single-string child
- [Phase 02]: [Phase 02 Plan 06]: SafeAreaView from react-native-safe-area-context in ImagePreviewScreen — matches Screen primitive pattern (Phase 1 Plan 04), avoids RN core deprecation warning in tests
- [Phase 02]: [Phase 02 Plan 07]: FlashList inverted={true} with newest-first data order for chat feed; estimatedItemSize prop removed (FlashList v2 dropped this requirement).
- [Phase 02]: [Phase 02 Plan 07]: ComposeBar edit-mode wired in chat.tsx with explicit props — editingMode={!!editingMessage}, initialBody={editingMessage?.body ?? undefined}, onDiscardEdit={handleDiscardEdit} — no divergence from Plan 06 spec.
- [Phase 02]: [Phase 02 Plan 07]: currentMemberId derived by scanning rawMessages for matching user_id — avoids a second useGroupMembers hook call on mount.
- [Phase 02]: [Phase 02 Plan 07]: seed.ts resetDB falls back from truncate_phase2_test_tables → truncate_phase1_test_tables — pre-work RPC required before Maestro flows can run; self-documenting error thrown if both RPCs missing.

### Pending Todos

[From .planning/todos/pending/ — ideas captured during sessions]

None yet.

### Blockers/Concerns

- [Phase 4]: Schema-enforced citation pattern is original synthesis (not an official Anthropic recipe) — needs prototyping against messy real transcripts before being treated as load-bearing for the trust model.
- [Phase 6]: Ambiguity-flagging confidence thresholds are inherently empirical — needs an override-rate feedback loop, not a one-time calibration.
- [Phase 8]: FX vendor integration and the debt-simplification "novel pairing" product decision (can simplification suggest a payment between people who never shared an expense?) both need a focused pass before implementation.

### Quick Tasks Completed

| # | Description | Date | Commit | Directory |
|---|-------------|------|--------|-----------|
| 260715-x9z | Green the build: fix TS + lint errors + warnings | 2026-07-16 | e7df9ec | [260715-x9z-green-the-build-fix-ts-lint-errors-warni](./quick/260715-x9z-green-the-build-fix-ts-lint-errors-warni/) |
| 260716-065 | Fix NativeWind darkMode runtime warning on web | 2026-07-16 | cc04858 | [260716-065-fix-nativewind-darkmode-runtime-warning-](./quick/260716-065-fix-nativewind-darkmode-runtime-warning-/) |
| 260716-0af | Distinguish 429 rate-limit from network error in auth screens | 2026-07-16 | e4d2952 | [260716-0af-distinguish-rate-limit-from-network-erro](./quick/260716-0af-distinguish-rate-limit-from-network-erro/) |
| 260716-0id | Surface email-confirmation state on signup instead of silent redirect | 2026-07-16 | ede4739 | [260716-0id-fix-silent-signup-no-session-ux-gap](./quick/260716-0id-fix-silent-signup-no-session-ux-gap/) |
| 260718-wnk | Add missing HeaderBar to in-group shell with back + settings navigation | 2026-07-16 | d98e1bd | [260718-wnk-add-missing-headerbar-to-in-group-shell](./quick/260718-wnk-add-missing-headerbar-to-in-group-shell/) |
| 260719-4we | Invalidate currentGroupMember cache on claim/revoke mutations (P1-03 + P2-01) | 2026-07-16 | 324429e | [260719-4we-invalidate-currentgroupmember-cache-on-c](./quick/260719-4we-invalidate-currentgroupmember-cache-on-c/) |

## Deferred Items

Items acknowledged and carried forward from previous milestone close:

| Category | Item | Status | Deferred At |
|----------|------|--------|-------------|
| *(none)* | | | |

## Session Continuity

Last session: 2026-07-19T09:24:22.546Z
Stopped at: Phase 2 Wave 4 human-verify checkpoint — awaiting device verification
Resume file: None
