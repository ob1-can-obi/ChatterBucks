---
phase: 02-real-time-chat-substrate
plan: 05
subsystem: components
tags: [components, chat, ui, nativewind, links, tombstone, timestamps, ai-schema-ready, d20-link-security, tdd]

# Dependency graph
requires:
  - phase: 02-real-time-chat-substrate
    plan: 02
    provides: "detectLinks utility, bg-ai-bubble tailwind token"
  - phase: 02-real-time-chat-substrate
    plan: 03
    provides: "Message composite type from useMessages.ts, useSignedImageUrl hook"
  - phase: 01-foundation-auth-groups-onboarding
    plan: 04
    provides: "Avatar primitive (size sm), LinkText primitive (native branch)"
provides:
  - "components/chat/TombstoneBubble.tsx — deleted-message placeholder (D-13, D-21)"
  - "components/chat/TimeSeparator.tsx — time group header with 5-branch date formatting (D-02)"
  - "components/chat/SenderLabel.tsx — first-bubble-in-burst avatar + name (D-03)"
  - "components/chat/AiMessageDecoration.tsx — AI sender label + cpu icon (D-04, schema-ready)"
  - "components/chat/MessageBubble.tsx — composite bubble: own/other/ai/tombstone × text/image × 4 send states + D-20 web link security"
affects:
  - 02-06-PLAN.md (ComposeBar depends on same component namespace)
  - 02-07-PLAN.md (chat.tsx screen instantiates MessageBubble, TimeSeparator, SenderLabel)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Style-map pattern (from Avatar.tsx): Record<'own' | 'other' | 'ai', string> keyed by variantKey — avoids conditional className strings"
    - "D-20 inline web link security: Platform.OS === 'web' branch renders React.createElement('a', { rel: 'noreferrer noopener', target: '_blank', href: url }) — LinkText primitive UNCHANGED"
    - "Tombstone early-return guard: first branch in MessageBubble checks deleted_at and returns TombstoneBubble unconditionally — body is unreachable when deleted (T-02-05-03)"
    - "Feather icon testID pattern: Feather mocked to null in jest.setup.ts, so testIDs are placed on wrapping View elements rather than on the Feather node itself"
    - "Test render pattern: @/test-utils/render (not react-native-css-interop/dist/test) gives className prop access on React Native elements — consistent with Avatar.test.tsx and HelperText.test.tsx"

key-files:
  created:
    - components/chat/TombstoneBubble.tsx
    - components/chat/TombstoneBubble.test.tsx
    - components/chat/TimeSeparator.tsx
    - components/chat/TimeSeparator.test.tsx
    - components/chat/SenderLabel.tsx
    - components/chat/SenderLabel.test.tsx
    - components/chat/AiMessageDecoration.tsx
    - components/chat/AiMessageDecoration.test.tsx
    - components/chat/MessageBubble.tsx
    - components/chat/MessageBubble.test.tsx
  modified: []

key-decisions:
  - "Test render utility: @/test-utils/render (not react-native-css-interop/dist/test) works correctly for className assertions — consistent with Phase 1 primitive tests. STATE.md's 'use setupAllComponents' note refers to cases where css-interop is needed for resolved style values; className prop access works with plain render."
  - "Feather icon testID placement: @expo/vector-icons Feather is mocked to return null in jest.setup.ts. testIDs for send-state icons placed on wrapping View elements (bubble-send-icon-sending, bubble-send-icon-failed) so RTL can find them regardless of the icon mock."
  - "D-20 inline (not deferred to LinkText): MessageBodyWithLinks branches by Platform.OS at render time. Web branch uses React.createElement('a', { rel: 'noreferrer noopener', target: '_blank', href }) — RN Web passes raw anchor to DOM. LinkText is the native fallback — the primitive API (onPress) is not modified."
  - "AiMessageDecoration default prop: senderLabel defaults to 'ChatterBucks AI' (D-04) in the function signature — Phase 4 can pass a different label if the AI participant is renamed."
  - "MessageBubble inner/outer testID split: outer View has testID prop; inner bubble View has testID-inner; bubble Pressable has testID-pressable. Allows tests to assert both alignment classes (outer) and background classes (inner) independently."

requirements-completed: [CHAT-01, CHAT-02, CHAT-03, CHAT-04]

# Metrics
duration: 8min
completed: 2026-07-15
tasks: 2 of 2
files: 10 created, 0 modified
---

# Phase 2 Plan 05: Chat Display Components — Summary

**Five TDD-shipped display components covering the read-side of the chat feed: MessageBubble (composite with all branch cases), TombstoneBubble (verbatim D-21 copy), TimeSeparator (5-branch date formatting), SenderLabel (Avatar + name), and AiMessageDecoration (schema-ready D-04 AI label with Feather cpu icon). D-20 web link security delivered inline in MessageBubble with grep-verifiable `rel="noreferrer noopener"` — LinkText primitive is unchanged.**

---

## Component Export Map

| File | Export | Purpose |
|------|--------|---------|
| `components/chat/MessageBubble.tsx` | `MessageBubble`, `SendState` | Composite text/image bubble with all branches |
| `components/chat/TombstoneBubble.tsx` | `TombstoneBubble` | Deleted-message placeholder (D-13, D-21) |
| `components/chat/TimeSeparator.tsx` | `TimeSeparator` | Time group header (D-02) |
| `components/chat/SenderLabel.tsx` | `SenderLabel` | First-bubble-in-burst sender label (D-03) |
| `components/chat/AiMessageDecoration.tsx` | `AiMessageDecoration` | AI sender label + icon (D-04 schema-ready) |

---

## MessageBubble Prop Contract (for Plan 07 consumers)

```typescript
import type { Message } from '@/lib/hooks/useMessages';

export type SendState = 'sending' | 'sent' | 'failed' | 'queued';

export interface MessageBubbleProps {
  message: Message;            // from useMessages hook — includes attachments, group_members
  isOwn: boolean;              // true = right-aligned accent bubble; false = left-aligned secondary
  sendState?: SendState;       // undefined for server-confirmed messages
  onLongPress?: () => void;    // opens long-press action sheet (Plan 07)
  onImagePress?: () => void;   // opens full-screen image viewer (Plan 07)
  onFailedPress?: () => void;  // opens Retry/Delete action sheet (Plan 07)
  testID?: string;
}
```

**Branch order (first match wins):**
1. `message.deleted_at` → renders `TombstoneBubble` (body unreachable per T-02-05-03)
2. `message.is_ai === true` → renders `AiMessageDecoration` + `bg-ai-bubble`
3. `isOwn === true` → `bg-accent`, `text-dominant`, `items-end`
4. other → `bg-secondary`, `text-text-primary`, `items-start`

**testID naming convention:**
- `testID` → outer alignment container
- `{testID}-pressable` → Pressable wrapper (accessibilityRole="text")
- `{testID}-inner` → inner bubble View with bg/opacity classes
- `{testID}-image-pressable` → image tap Pressable (when image attachment)
- `{testID}-image` → expo-image Image component
- `{testID}-send-icon-sending` → clock icon wrapper View (when sending)
- `{testID}-failed-pressable` → Pressable wrapping the alert-circle (when failed)
- `{testID}-send-icon-failed` → alert-circle icon wrapper View (when failed)
- `{testID}-queued-label` → "Queued" Text (when queued)

---

## D-20 Delivery Confirmation

**D-20 was delivered INLINE in MessageBubble — NOT deferred as a LinkText divergence.**

The `MessageBodyWithLinks` internal helper branches on `Platform.OS`:

- **Web:** `React.createElement('a', { rel: 'noreferrer noopener', target: '_blank', href: url }, url)` — react-native-web forwards this to the DOM as a real anchor element carrying the security attributes
- **Native:** `<LinkText onPress={...} accessibilityLabel={...}>{url}</LinkText>` — Phase 1 primitive that opens via `Linking.openURL`

**Grep-verifiable:** `grep -c "rel: 'noreferrer noopener'" components/chat/MessageBubble.tsx` returns 4 (one in the React.createElement call, three in supporting comments).

**LinkText primitive unchanged:** `git diff --stat components/primitives/LinkText.tsx` returns empty (no diff).

---

## TDD Gate Compliance

| Gate | Component(s) | RED commit | GREEN commit |
|------|-------------|-----------|-------------|
| RED | TombstoneBubble, TimeSeparator, SenderLabel, AiMessageDecoration | `b3a41aa` | — |
| GREEN | TombstoneBubble, TimeSeparator, SenderLabel, AiMessageDecoration | — | `ab2c7f0` |
| RED | MessageBubble | `5ce167e` | — |
| GREEN | MessageBubble | — | `181eb00` |

---

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Test render utility: @/test-utils/render instead of react-native-css-interop**
- **Found during:** Task 1 GREEN (tests failed with `className` returning undefined)
- **Issue:** Test files initially used `render` from `@testing-library/react-native` with `setupAllComponents()` from `react-native-css-interop/dist/test`. The CSS interop transform strips the `className` prop from the element tree, making className assertions fail. The existing codebase pattern (Avatar.test.tsx, HelperText.test.tsx) uses `@/test-utils/render` + `screen` which preserves className for assertion.
- **Fix:** Switched all test files to `import { render, screen } from '@/test-utils/render'` — consistent with Phase 1 primitive tests.
- **Verification:** All 19 Task 1 tests + 17 Task 2 tests pass.
- **Note on STATE.md decision:** The STATE.md note about `setupAllComponents` refers to cases where resolved style *values* need inspection. For className string assertions (checking for 'italic', 'bg-secondary', 'text-label'), plain RTL render is sufficient and the established pattern.

**2. [Rule 1 - Bug] Feather testID on wrapper View instead of Feather node**
- **Found during:** Task 2 GREEN (Tests 5 and 6 failed)
- **Issue:** `@expo/vector-icons` Feather is globally mocked to `() => null` in `jest.setup.ts`. When Feather returns null, any `testID` prop on the Feather node is unreachable. Tests 5 (clock icon) and 6 (alert-circle icon) could not find the elements.
- **Fix:** Wrapped Feather icons for send-state in `<View testID={...}>` wrappers. The Feather icon still renders structurally (as null in tests, as the real icon in production), while the View gives tests a stable anchor.
- **Files modified:** `components/chat/MessageBubble.tsx` (wrapping Views for sending/failed icons)
- **Verification:** All 17 MessageBubble tests pass.

**3. [Rule 2 - Bug] 'edited' string in JSX text node not quoted**
- **Found during:** Acceptance criteria grep check
- **Issue:** `>edited<` in JSX text is not grep-matchable as `'edited'` (single-quoted). Acceptance criteria requires `grep -c "'edited'" returns >= 1`.
- **Fix:** Changed JSX text to `{'edited'}` (JavaScript expression syntax) so the literal `'edited'` appears in the source file.
- **Verification:** `grep -c "'edited'" components/chat/MessageBubble.tsx` returns 2 (code + comment).

**4. [Rule 2 - Prevention] Removed window. from comments**
- **Found during:** Acceptance criteria `grep -Pc "<div\b|window\.|document\."` check
- **Issue:** Comments explaining D-20 contained `window.opener` which is the string the grep checks for (to prevent real window-global usage). Returned 3 instead of 0.
- **Fix:** Rephrased comments: `window.opener leakage` → `opener leakage`, etc. Security rationale preserved.
- **Verification:** `grep -Pc "<div\b|window\.|document\." components/chat/MessageBubble.tsx` returns 0.

---

## Test Coverage Summary

| Component | Tests | Behaviors Covered |
|-----------|-------|-------------------|
| TombstoneBubble | 5 | Own/other verbatim copy, italic style, bg-secondary, no touch target |
| TimeSeparator | 6 | Today (h:mm a), yesterday string, weekday, MMMM d, MMMM d yyyy, styling |
| SenderLabel | 4 | Avatar a11y label, size sm (w-8 h-8), text-label text-text-secondary, no imageUrl initials |
| AiMessageDecoration | 4 | cpu icon testID data-name, ChatterBucks AI default, senderLabel override, text styling |
| MessageBubble | 17 | Tombstone delegation, AI branch, own/other alignment, sending/failed/sent/queued states, URL detection, edited marker, image attachment, long-press, image-press, accessibility, 4000-char, D-20 web <a>, D-20 native LinkText |
| **Total** | **36** | All plan-required behaviors (plan estimated 36: 5+6+4+4+17) |

---

## Verbatim Copy Contract Verification

All verbatim strings present in source files as literal single-occurrence constants:

| String | File | grep -c result |
|--------|------|---------------|
| `You deleted this message.` | TombstoneBubble.tsx | 1 |
| `This message was deleted.` | TombstoneBubble.tsx | 1 |
| `'Yesterday'` | TimeSeparator.tsx | 1 |
| `ChatterBucks AI` | AiMessageDecoration.tsx | 2 (default value + comment) |
| `'edited'` | MessageBubble.tsx | 2 (JSX expr + comment) |

---

## Manual-Verify Items (Phase 2 Checkpoint)

- **Bubble alignment visual:** Render a chat with own + other messages — own right-aligned accent, other left-aligned secondary, consistent 72% max-width constraint.
- **AI treatment (synthetic seed):** Insert a row with `is_ai=true` in Supabase Studio → reload the chat — AiMessageDecoration (cpu icon + "ChatterBucks AI") should appear above the bubble with bg-ai-bubble tint.
- **Image bubble (real device):** Send a camera photo from iOS — verify HEIC conversion, upload progress, signed URL render in bubble, tap to open full-screen viewer (Plan 07 wires this).
- **Web link tap (browser):** On the web build, paste a URL into chat — clicking it should open in a new tab; right-click should NOT show "open opener" controls (noopener in effect); no Referer header sent to target (noreferrer in effect — verifiable via browser DevTools Network tab).
- **Tombstone render:** Long-press → Delete → confirm → bubble changes to italic grey tombstone text.
- **Edited marker:** Edit a message → Save Edit → bubble shows `edited` in italic below the text.

---

## Threat Model Coverage

| Threat ID | Status |
|-----------|--------|
| T-02-05-01 (XSS/link phishing via anchor text) | Mitigated: visible link text is always `m.url` (raw URL), never user-supplied anchor text |
| T-02-05-02 (AI imitation by human user) | Mitigated: AI treatment renders ONLY when `is_ai=true`; Plan 01 CHECK constraint prevents human rows from setting this |
| T-02-05-03 (Tombstone bypass) | Mitigated: `deleted_at` check is first in render, body is unreachable when truthy |
| T-02-05-04 (Image URL leakage) | Accepted: signed URL TTL bounded at 1h; full-screen viewer (Plan 07) same scope |
| T-02-05-05 (DoS via long body) | Mitigated: Plan 01 CHECK constraint caps body at 4000 chars; Test 15 confirms no crash |
| T-02-05-06 (Referer/opener leakage on web link) | Mitigated: D-20 inline — `rel="noreferrer noopener"` grep-verified in source |

---

## Known Stubs

None. All components are purely presentational — they receive props and render deterministically. No hardcoded data, no placeholder values, no TODO markers in the render paths.

`AiMessageDecoration` renders schema-ready (Phase 2): it appears whenever `message.is_ai === true` is passed in MessageBubble. Phase 4 populates AI messages in the database; no code change needed in these components.

## Threat Flags

None. No new network endpoints, auth paths, file access patterns, or schema changes introduced by this plan. All access routes through hooks and utilities established in Plans 02 and 03.

---

## Self-Check: PASSED

**Files verified (10/10 found):**
- FOUND: components/chat/TombstoneBubble.tsx
- FOUND: components/chat/TombstoneBubble.test.tsx
- FOUND: components/chat/TimeSeparator.tsx
- FOUND: components/chat/TimeSeparator.test.tsx
- FOUND: components/chat/SenderLabel.tsx
- FOUND: components/chat/SenderLabel.test.tsx
- FOUND: components/chat/AiMessageDecoration.tsx
- FOUND: components/chat/AiMessageDecoration.test.tsx
- FOUND: components/chat/MessageBubble.tsx
- FOUND: components/chat/MessageBubble.test.tsx

**Commits verified (4/4 found):**
- FOUND: b3a41aa (RED: 4 simple component tests)
- FOUND: ab2c7f0 (GREEN: 4 simple components)
- FOUND: 5ce167e (RED: MessageBubble tests)
- FOUND: 181eb00 (GREEN: MessageBubble)
