---
phase: 02-real-time-chat-substrate
plan: 06
subsystem: components
tags: [components, chat, input, compose, attach, image-preview, offline, edit-mode, tdd, nativewind]

# Dependency graph
requires:
  - phase: 02-real-time-chat-substrate
    plan: 02
    provides: "jest.setup.ts mocks for expo-image-picker (deterministic test results)"
  - phase: 02-real-time-chat-substrate
    plan: 04
    provides: "useUploadChatImage (isUploading prop consumed by ComposeBar)"
  - phase: 01-foundation-auth-groups-onboarding
    plan: 04
    provides: "Sheet, Banner, Button primitives composed by all 5 components"
provides:
  - "components/chat/ComposeBar.tsx — compose + edit-mode (D-12) message input with 4000-char limit"
  - "components/chat/AttachSheet.tsx — bottom sheet wrapping expo-image-picker (Pitfall 8 discipline)"
  - "components/chat/ImagePreviewScreen.tsx — full-screen pre-send image preview with 2000-char caption (D-10)"
  - "components/chat/OfflineBanner.tsx — offline indicator wrapping Banner primitive (D-07)"
  - "components/chat/NewMessageButton.tsx — floating jump-to-newest button (D-05)"
affects:
  - 02-07-PLAN.md (chat.tsx screen instantiates all 5 of these components)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Picker-first-await discipline (Pitfall 8): launchCameraAsync/launchImageLibraryAsync must be the FIRST await in onPress — no intermediate async work before picker call. Commented in AttachSheet.tsx with 5 Pitfall 8 references for future maintainers."
    - "Edit-mode useEffect resync: useEffect([editingMode, initialBody]) syncs body state when transitioning compose → edit or swapping which message is being edited. eslint-disable-next-line react-hooks/exhaustive-deps intentional — the dep array is the source of truth for when to sync, not the full React-recommended set."
    - "Template literal for char-count: `${charCount} / 4000` instead of {charCount} / 4000 — the latter creates a children array [number, string] which fails .toBe() assertions; template literal produces a single string."
    - "SafeAreaView from react-native-safe-area-context (not react-native): matches Screen primitive pattern; avoids RN deprecation warning in tests."

key-files:
  created:
    - components/chat/ComposeBar.tsx
    - components/chat/ComposeBar.test.tsx
    - components/chat/AttachSheet.tsx
    - components/chat/AttachSheet.test.tsx
    - components/chat/ImagePreviewScreen.tsx
    - components/chat/ImagePreviewScreen.test.tsx
    - components/chat/OfflineBanner.tsx
    - components/chat/OfflineBanner.test.tsx
    - components/chat/NewMessageButton.tsx
    - components/chat/NewMessageButton.test.tsx
  modified: []

key-decisions:
  - "ComposeBar edit-mode does NOT auto-clear on Save Edit (Test 23): Plan 07 controls editing state; ComposeBar is not authoritative on when to clear. Clearing is handled by the useEffect when editingMode transitions back to false."
  - "AttachSheet calls onDismiss AFTER the picker resolves (not before): Calling onDismiss before awaiting the picker could cause a synchronous unmount of the sheet mid-picker-open on some browsers, while also being technically equivalent to the Pitfall 8 requirement (picker call is still the first await in the handler)."
  - "SafeAreaView from react-native-safe-area-context in ImagePreviewScreen: matches Screen primitive (Plan 01-04) pattern, avoids RN core SafeAreaView deprecation warning during tests."
  - "Template literal `${charCount} / 4000` for char-count text: JSX expression {charCount} / 4000 creates children array breaking .toBe() in tests. Template literal produces single string."

requirements-completed: [CHAT-01, CHAT-02]

# Metrics
duration: 5min
completed: 2026-07-15
tasks: 2 of 2
files: 10 created, 0 modified
---

# Phase 2 Plan 06: Input Components (ComposeBar + AttachSheet + ImagePreviewScreen + OfflineBanner + NewMessageButton) — Summary

**Five TDD-shipped write-side chat components: ComposeBar with full D-12 edit-mode variant (Editing label, Save Edit / Discard Edit, Edit message… placeholder, attach hidden), AttachSheet with Pitfall-8-documented picker-first-await discipline, ImagePreviewScreen with 2000-char caption limit, OfflineBanner wrapping the Banner primitive, and NewMessageButton with U+2193 downward arrow — all with verbatim UI-SPEC copy, 53 tests, suite green at 441 tests.**

---

## Component Prop Contracts

### ComposeBar

```typescript
export interface ComposeBarProps {
  onSend: (body: string) => void;         // Plan 07: useSendMessage.mutate (compose) or useEditMessage.mutate (edit)
  onAttach: () => void;                    // Plan 07: opens AttachSheet
  isUploading?: boolean;                   // True while useUploadChatImage is pending — disables send
  initialBody?: string;                    // Pre-fills input when editingMode=true
  editingMode?: boolean;                   // Switches to D-12 edit variant when true (default false)
  onDiscardEdit?: () => void;              // Plan 07: clears editingMessage state on tap
  testID?: string;
}
```

**Edit-mode contract for Plan 07 consumers:**

```tsx
// Compose mode (normal):
<ComposeBar
  onSend={handleSend}        // → useSendMessage.mutate({ id, body })
  onAttach={openAttachSheet}
  isUploading={uploadMutation.isPending}
/>

// Edit mode (D-12 UI surface):
<ComposeBar
  onSend={handleEditConfirm}          // → useEditMessage.mutate({ messageId, body })
  onAttach={() => {}}                  // hidden — D-14 (edit does not change attachments)
  editingMode={!!editingMessage}
  initialBody={editingMessage?.body}
  onDiscardEdit={() => setEditingMessage(null)}
  isUploading={false}
/>
```

No follow-up divergence needed. D-12 UI-SPEC lines 247-251 fully delivered.

### AttachSheet

```typescript
export interface AttachSheetProps {
  visible: boolean;
  onDismiss: () => void;
  onImagePicked: (uri: string) => void;   // → Plan 07 opens ImagePreviewScreen
  testID?: string;
}
```

**Pitfall 8 documentation for future maintainers:** The picker call (`launchCameraAsync` / `launchImageLibraryAsync`) is the first `await` in each handler. No intermediate `await` precedes the picker call. `onDismiss()` is called AFTER the picker resolves. This is documented with 5 `Pitfall 8` comments in `AttachSheet.tsx`.

### ImagePreviewScreen

```typescript
export interface ImagePreviewScreenProps {
  imageUri: string | null;        // null = hidden (Modal visible=false)
  onSend: (caption: string) => void;   // called with caption (may be empty string)
  onCancel: () => void;
  isSending?: boolean;
  testID?: string;
}
```

### OfflineBanner

```typescript
export interface OfflineBannerProps {
  isOffline: boolean;     // renders null when false; Banner when true
  testID?: string;
}
```

### NewMessageButton

```typescript
export interface NewMessageButtonProps {
  visible: boolean;       // renders null when false
  onPress: () => void;
  testID?: string;
}
```

---

## Verbatim UI-SPEC Strings Landed

| String | Component | UI-SPEC Reference |
|--------|-----------|-------------------|
| `Message` | ComposeBar (compose placeholder) | Copywriting Contract, line 123 |
| `Edit message…` (U+2026) | ComposeBar (edit placeholder) | Interaction Contracts, line 165 |
| `Send message` | ComposeBar send accessibilityLabel | Copywriting Contract, line 124 |
| `Attach image` | ComposeBar attach accessibilityLabel | Copywriting Contract, line 125 |
| `Editing` | ComposeBar edit label | Interaction Contracts, line 249 |
| `Save Edit` | ComposeBar save button | Interaction Contracts, line 249 |
| `Discard Edit` | ComposeBar discard button | Interaction Contracts, line 249 |
| `Message is too long (4000 characters max).` | ComposeBar body too-long | Error states |
| `Add photo` | AttachSheet Sheet title | Image attach flow, line 186 |
| `Take Photo` | AttachSheet option 1 | Image attach flow, line 187 |
| `Choose from Library` | AttachSheet option 2 | Image attach flow, line 188 |
| `Preview` | ImagePreviewScreen heading | Image attach flow, line 189 |
| `Add a caption (optional)` | ImagePreviewScreen caption placeholder | Image attach flow, line 190 |
| `Send` | ImagePreviewScreen send CTA | Image attach flow, line 191 |
| `Discard Image` | ImagePreviewScreen cancel | Image attach flow, line 192 |
| `Caption is too long (2000 characters max).` | ImagePreviewScreen caption too-long | Error states |
| `You're offline — messages will send when you reconnect.` | OfflineBanner | Offline / network states |
| `New message ↓` (U+2193) | NewMessageButton | Interaction Contracts, scroll behavior |

---

## TDD Gate Compliance

| Gate | Components | RED commit | GREEN commit |
|------|-----------|-----------|-------------|
| RED | ComposeBar + AttachSheet | `c42d404` | — |
| GREEN | ComposeBar + AttachSheet | — | `42adc2e` |
| RED | ImagePreviewScreen + OfflineBanner + NewMessageButton | `d579b53` | — |
| GREEN | ImagePreviewScreen + OfflineBanner + NewMessageButton | — | `2e8ed80` |

---

## Test Coverage Summary

| Component | Tests | Behaviors Covered |
|-----------|-------|-------------------|
| ComposeBar (compose mode) | 14 | Placeholder, send/attach a11y labels, empty disabled, non-empty send, isUploading disabled, 4000-char warning, char count format, char count color, no count below threshold, multiline maxHeight, returnKeyType send, attach → onAttach, auto-clear after send |
| ComposeBar (edit mode) | 10 | initialBody prefill, Edit message… placeholder (U+2026), Editing label (text-label text-accent), Save Edit button, Discard Edit button, attach hidden (D-14), Save Edit → onSend, Discard Edit → onDiscardEdit, no auto-clear, useEffect resync |
| AttachSheet | 8 | visible=false null, Add photo title, Take Photo label, Choose from Library label, Take Photo → launchCameraAsync + onImagePicked, Choose from Library → launchImageLibraryAsync + onImagePicked, canceled → onImagePicked not called, Pitfall 8 source grep |
| ImagePreviewScreen | 12 | null imageUri hides image, imageUri renders image, Preview heading, caption placeholder, Send label, Discard Image label, Send → onSend(caption), onSend with typed caption, onCancel, isSending disables, 2000-char warning, 2000-char exactly no warning |
| OfflineBanner | 4 | isOffline=false null, verbatim offline copy, tone=warning, testID propagation |
| NewMessageButton | 5 | visible=false null, New message ↓ with U+2193, onPress, absolute layout grep, accessibilityLabel |
| **Total** | **53** | All plan-required behaviors |

---

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Template literal for char-count text node**
- **Found during:** Task 1 GREEN (Test 8 failed)
- **Issue:** JSX expression `{charCount} / 4000` creates children array `[3801, " / 4000"]` rather than a single string. `.toBe("3801 / 4000")` failed with "Received: [3801, ' / 4000']".
- **Fix:** Changed to template literal `` `${charCount} / 4000` `` which produces a single string child.
- **Files modified:** `components/chat/ComposeBar.tsx`
- **Verification:** Test 8 passes.

**2. [Rule 1 - Bug] SafeAreaView from react-native-safe-area-context in ImagePreviewScreen**
- **Found during:** Task 2 GREEN (deprecation warning during tests)
- **Issue:** `SafeAreaView` from `react-native` is deprecated in favor of `react-native-safe-area-context`. PATTERNS.md analog used the deprecated import.
- **Fix:** Changed import to `import { SafeAreaView } from 'react-native-safe-area-context'` — matches the `Screen` primitive pattern (Phase 1 Plan 04).
- **Files modified:** `components/chat/ImagePreviewScreen.tsx`
- **Verification:** Warning gone, all 21 Task 2 tests pass.

---

**Total deviations:** 2 auto-fixed (both Rule 1 — correctness bugs in implementation)
**Impact on plan:** Both fixes necessary for correct test assertions and clean runtime. No scope creep.

---

## Known Stubs

None. All components are purely presentational — they receive callbacks and render deterministically. No hardcoded data, no placeholder values, no TODO markers in render paths.

---

## Threat Model Coverage

| Threat ID | Status |
|-----------|--------|
| T-02-06-01 (DoS via long text input) | Mitigated: 4000-char limit in ComposeBar (send disabled + warning); 2000-char in ImagePreviewScreen caption (same). Both match server-side CHECK constraints. |
| T-02-06-02 (expo-image-picker web blocked) | Mitigated: AttachSheet calls launchCameraAsync/launchImageLibraryAsync as first await. Documented in source (5x Pitfall 8 comments). |
| T-02-06-03 (orphan image on discard) | Mitigated: AttachSheet only calls onImagePicked when !result.canceled. ImagePreviewScreen's Discard Image fires onCancel, not onSend — no upload initiated. |
| T-02-06-04 (image URI in logs) | Accepted: local file:// URI is device-local. Downstream useUploadChatImage handles authorized upload. |
| T-02-06-05 (Save Edit blanks message) | Mitigated: canSend = trimmed.length > 0 && !isUploading && !overLimit — applies in edit mode too. Save Edit disabled when body empty. |

---

## Threat Flags

None. No new network endpoints, auth paths, file access patterns, or schema changes. All access routes through props and callbacks established in prior plans.

---

## Self-Check: PASSED

**Files verified (10/10 found):**
- FOUND: components/chat/ComposeBar.tsx
- FOUND: components/chat/ComposeBar.test.tsx
- FOUND: components/chat/AttachSheet.tsx
- FOUND: components/chat/AttachSheet.test.tsx
- FOUND: components/chat/ImagePreviewScreen.tsx
- FOUND: components/chat/ImagePreviewScreen.test.tsx
- FOUND: components/chat/OfflineBanner.tsx
- FOUND: components/chat/OfflineBanner.test.tsx
- FOUND: components/chat/NewMessageButton.tsx
- FOUND: components/chat/NewMessageButton.test.tsx

**Commits verified (4/4 found):**
- FOUND: c42d404 (RED: ComposeBar + AttachSheet tests)
- FOUND: 42adc2e (GREEN: ComposeBar + AttachSheet)
- FOUND: d579b53 (RED: ImagePreviewScreen + OfflineBanner + NewMessageButton tests)
- FOUND: 2e8ed80 (GREEN: ImagePreviewScreen + OfflineBanner + NewMessageButton)
