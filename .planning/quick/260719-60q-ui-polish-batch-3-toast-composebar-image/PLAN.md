# UI Polish Batch 3 — Toast, ComposeBar, ImagePreview

## Fixes

1. **Toast contrast** — default tone gets `bg-white border border-divider shadow-lg` + inline
   shadow style so it's visible above bg-secondary TabBar on web.

2. **ComposeBar pill** — wrap the bare `RNTextInput` in a `View` with
   `bg-secondary rounded-xl px-md py-sm flex-1` so the input has a visible pill background.

3. **ImagePreview close X** — add Feather 'x' Pressable in absolute top-right corner
   using `useSafeAreaInsets` for top offset; taps `onCancel`.

## Verification
- `npx tsc --noEmit` = 0 errors
- `npx eslint components/primitives/Toast.tsx components/chat/ComposeBar.tsx components/chat/ImagePreviewScreen.tsx` = 0
- `npx jest --silent` passes baseline
- One atomic commit
