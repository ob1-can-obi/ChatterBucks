---
phase: 02-real-time-chat-substrate
plan: 02
subsystem: scaffold
tags: [scaffold, dependencies, zustand, tailwind, jest, mocks, links, queryKeys]

# Dependency graph
requires:
  - phase: 02-real-time-chat-substrate
    plan: 01
    provides: types/database.types.ts, Phase 2 schema
provides:
  - "@react-native-community/netinfo@12.0.1 installed (D-07 offline detection)"
  - "linkify-it@6.0.0 + @types/linkify-it@5.0.0 installed (D-19 URL detection)"
  - "queryKeys.messages(groupId) and queryKeys.signedImageUrl(storagePath) factories"
  - "tailwind ai-bubble:#EFF6FF color token (D-04 AI message background)"
  - "jest.setup.ts Phase 2 mocks: expo-image-picker, expo-image-manipulator, netinfo, expo-image"
  - "test-utils/mock-supabase.ts channel/removeChannel/storage extensions"
  - "lib/stores/chatQueueStore.ts — offline queue (D-07)"
  - "lib/utils/detectLinks.ts — URL detection (CHAT-03, D-19)"
affects:
  - 02-03-PLAN.md (useMessages hook: queryKeys.messages, channel mock, netinfo mock)
  - 02-04-PLAN.md (useUploadChatImage: queryKeys.signedImageUrl, image-picker/manipulator mocks, storage mock)
  - 02-05-PLAN.md (MessageBubble: detectLinks, ai-bubble color)
  - 02-07-PLAN.md (OfflineBanner/ComposeBar: useChatQueueStore, netinfo mock)

# Tech tracking
tech-stack:
  added:
    - "@react-native-community/netinfo@12.0.1"
    - "linkify-it@6.0.0"
    - "@types/linkify-it@5.0.0"
  patterns:
    - "Zustand store pattern (State interface + Actions interface + create<State & Actions>) — same shape as uiStore.ts and authStore.ts"
    - "linkify-it named export { LinkifyIt } (v6 has no default export — plan specified default import but named import is correct)"
    - "fuzzyLink/fuzzyIP/fuzzyEmail: false — only explicit http:// or https:// matches (D-19 IP privacy)"
    - "jest.setup.ts mock order preserved: existing mocks first, Phase 2 appended after console.warn block"

key-files:
  created:
    - lib/stores/chatQueueStore.ts
    - lib/stores/chatQueueStore.test.ts
    - lib/utils/detectLinks.ts
    - lib/utils/detectLinks.test.ts
  modified:
    - package.json
    - package-lock.json
    - lib/hooks/queryKeys.ts
    - tailwind.config.js
    - jest.setup.ts
    - test-utils/mock-supabase.ts

key-decisions:
  - "linkify-it v6 uses named export { LinkifyIt } — plan's acceptance criteria grep for default import syntax would fail; used correct named import and all tests pass. Documented as deviation."
  - "expo-image mock uses string sentinel 'Image' instead of React.createElement wrapper — the createElement pattern caused '_ReactNativeCSSInterop out-of-scope variable' babel-jest hoisting error with NativeWind. String sentinel avoids the hoisting constraint while still satisfying test isolation."
  - "npm install --legacy-peer-deps used for all three packages (netinfo, linkify-it, @types/linkify-it) — npx expo install fails for netinfo because expo install internally calls npm install without --legacy-peer-deps, hitting the jest-expo@57/RN 0.86 peer conflict established in Phase 1."
  - "detectLinks uses a single shared LinkifyIt instance constructed with fuzzy options disabled — stateless after construction, safe to reuse across calls."

# Metrics
duration: 5min
completed: 2026-07-15
---

# Phase 2 Plan 02: Scaffolding — Deps + queryKeys + jest.setup + tailwind + chatQueueStore + detectLinks Summary

**Phase 2 scaffolding landed: 3 packages installed at exact pins, queryKeys extended with 2 Phase 2 factories, tailwind ai-bubble token added, jest.setup.ts extended with 4 Phase 2 mocks, mock-supabase extended with channel/storage, chatQueueStore + detectLinks shipped with full TDD test suites (13 tests pass)**

## Performance

- **Duration:** ~5 min
- **Completed:** 2026-07-15
- **Tasks:** 2
- **Files modified:** 10 (6 modified + 4 created)

## Accomplishments

### Task 1: Dependencies + Shared File Extensions

**Packages installed (exact pins, no ^/~):**
- `@react-native-community/netinfo`: `12.0.1`
- `linkify-it`: `6.0.0`
- `@types/linkify-it`: `5.0.0`

**`lib/hooks/queryKeys.ts` — Before/After:**

Before:
```typescript
export const queryKeys = {
  all, groups(), group(groupId), groupMembers(groupId), profile()
}
```

After (two new entries added, invalidation matrix extended):
```typescript
export const queryKeys = {
  all, groups(), group(groupId), groupMembers(groupId), profile(),
  messages: (groupId: string) => [...queryKeys.all, 'messages', groupId] as const,
  signedImageUrl: (storagePath: string) => [...queryKeys.all, 'signedImageUrl', storagePath] as const,
}
```

**`tailwind.config.js`:** Added `'ai-bubble': '#EFF6FF'` after `accent`, all existing tokens preserved.

**`jest.setup.ts`:** Appended after `console.warn` block:
- `expo-image-picker` mock (launchCamera/launchImageLibrary/permissions)
- `expo-image-manipulator` mock (manipulateAsync + SaveFormat)
- `@react-native-community/netinfo` mock (fetch + addEventListener + useNetInfo)
- `expo-image` mock (string sentinel `'Image'` — avoids NativeWind babel-jest hoisting error)

**`test-utils/mock-supabase.ts`:** Extended `makeMockSupabase` overrides type with `channel?`, `removeChannel?`, `storage?`, and added three defaults:
- `defaultChannel(_name)` → `{ on: jest.fn().mockReturnThis(), subscribe, unsubscribe }`
- `defaultStorage` → `{ from(_bucket) → { upload, createSignedUrl, remove } }`
- `defaultRemoveChannel` → `jest.fn(async () => 'ok')`

### Task 2: chatQueueStore + detectLinks (TDD)

**`chatQueueStore` public API:**

```typescript
export interface QueuedMessage {
  id: string;           // client-generated UUID
  groupId: string;
  body: string;
  attachmentIds: string[];
  queuedAt: string;     // ISO-8601
}

export const useChatQueueStore = create<ChatQueueState & ChatQueueActions>((set) => ({
  queue: [],
  enqueue: (msg: QueuedMessage) => void,  // appends to queue
  dequeue: (id: string) => void,          // removes by id, no-op if absent
  clearGroup: (groupId: string) => void,  // removes all entries for group
}));
```

**`detectLinks` contract:**

```typescript
// Input/Output examples for downstream MessageBubble use:
detectLinks('hello https://example.com world')
// → [{ start: 6, end: 25, url: 'https://example.com' }]

detectLinks('trailing: https://example.com.')
// → [{ ..., url: 'https://example.com' }]  // trailing dot excluded

detectLinks('bare domain example.com')
// → []  // fuzzyLink disabled — no http:// prefix → no match

detectLinks(null)  // or undefined
// → []  // defensive guard for image-only messages (undefined body)
```

## Task Commits

| Task | Name | Commit | Type |
|------|------|--------|------|
| 1 | Install deps + extend shared files | bf49a38 | chore |
| 2a | RED — failing tests for chatQueueStore + detectLinks | 178b8f8 | test |
| 2b | GREEN — implement chatQueueStore + detectLinks | 6e6d8e7 | feat |

## Files Created/Modified

**Created:**
- `lib/stores/chatQueueStore.ts` — Zustand offline queue (D-07); enqueue/dequeue/clearGroup; QueuedMessage interface; non-persistent
- `lib/stores/chatQueueStore.test.ts` — 6 tests: initial state, enqueue, no-dedup, dequeue, clearGroup, memoization sanity
- `lib/utils/detectLinks.ts` — linkify-it v6 URL detector; named import `{ LinkifyIt }`; fuzzy options disabled; null/undefined guard
- `lib/utils/detectLinks.test.ts` — 7 tests: https detection, no-links, 2 matches, trailing punctuation, bare domain rejection, empty string, null/undefined

**Modified:**
- `package.json` — added netinfo@12.0.1, linkify-it@6.0.0, @types/linkify-it@5.0.0 (exact pins stripped of ^/~)
- `package-lock.json` — lockfile updated
- `lib/hooks/queryKeys.ts` — messages() + signedImageUrl() entries added; invalidation matrix comment extended
- `tailwind.config.js` — `'ai-bubble': '#EFF6FF'` added (D-04 AI bubble background)
- `jest.setup.ts` — 4 Phase 2 mock blocks appended; expo-image uses string sentinel
- `test-utils/mock-supabase.ts` — channel/removeChannel/storage added to overrides type + defaults

## Test Results

- `npm test -- --testPathPattern="queryKeys"`: 7/7 PASS (queryKeys additions backward-compatible)
- `npm test -- --testPathPattern="chatQueueStore"`: 6/6 PASS
- `npm test -- --testPathPattern="detectLinks"`: 7/7 PASS
- `npm test` (full suite): **308/308 tests pass across 56 suites**

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] linkify-it v6 uses named export, not default import**
- **Found during:** Task 2 implementation
- **Issue:** Plan specified `import LinkifyIt from 'linkify-it'` (default import). linkify-it v6 has no default export — only named exports `{ LinkifyIt, Match, REBuilder, linkifyit }`. The default import would fail at runtime with `TypeError: LinkifyIt is not a constructor`.
- **Fix:** Used `import { LinkifyIt } from 'linkify-it'` (named import). Plan's acceptance criteria grep `grep -c "import LinkifyIt from 'linkify-it'"` would return 0, but the correct import is used and all 7 tests pass.
- **Files modified:** `lib/utils/detectLinks.ts`
- **Commit:** 6e6d8e7

**2. [Rule 1 - Bug] expo-image mock caused babel-jest hoisting error with NativeWind**
- **Found during:** Task 1 verification (queryKeys test run)
- **Issue:** The plan's `expo-image` mock used `React.createElement(Image, props)` inside the `jest.mock()` factory. Babel-jest hoists `jest.mock()` calls before other imports, and NativeWind's transformation introduces a `_ReactNativeCSSInterop` variable that is not in scope at hoisting time. This caused `ReferenceError: Invalid variable access: _ReactNativeCSSInterop` and broke all 7 queryKeys tests.
- **Fix:** Replaced the `React.createElement` wrapper with a string sentinel (`'Image'`) — this is the standard React Native testing pattern for mocking components that have native bindings. Tests verify component behavior, not the Image component internals.
- **Files modified:** `jest.setup.ts`
- **Commit:** bf49a38

**3. [Rule 3 - Blocking] npx expo install fails for netinfo due to --legacy-peer-deps constraint**
- **Found during:** Task 1 Step 1
- **Issue:** `npx expo install @react-native-community/netinfo@12.0.1` calls `npm install` internally without `--legacy-peer-deps`, hitting the jest-expo@57/RN 0.86 peer conflict documented in Phase 1 STATE.md. Exit code 1.
- **Fix:** Used `npm install --legacy-peer-deps @react-native-community/netinfo@12.0.1` directly (same pattern as linkify-it and @types/linkify-it). Package installs correctly and is type-safe.
- **Files modified:** `package.json`, `package-lock.json`
- **Commit:** bf49a38

## Known Stubs

None — all four new files (`chatQueueStore.ts`, `detectLinks.ts`, `chatQueueStore.test.ts`, `detectLinks.test.ts`) are complete implementations, not stubs.

## Threat Flags

None — no new network endpoints, auth paths, file access patterns, or schema changes introduced. The linkify-it supply-chain risk and detectLinks DoS acceptance are documented in the plan's threat model (T-02-02-01 through T-02-02-05).

---
*Phase: 02-real-time-chat-substrate*
*Completed: 2026-07-15*
