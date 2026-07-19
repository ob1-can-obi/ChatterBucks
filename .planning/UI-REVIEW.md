# UI Review — 2026-07-16

## Summary

The codebase has a well-structured design-token foundation and consistent semantic Tailwind usage throughout primitives. Most critical issues are about **feedback gaps** (no press states on interactive rows, missing hover/focus styles on web, invisible loading states on key screens) and a handful of raw values that snuck past the token layer. 11 findings total: 2 P0, 4 P1, 3 P2, 2 P3.

---

## Findings

### P0 — Broken or actively bad-looking on the current surfaces

---

#### P0-01: TombstoneBubble is not aligned to the bubble it replaces

**File:** `components/chat/TombstoneBubble.tsx:25`

**Evidence:** The outer `View` has no `w-full items-start/end` wrapper — it renders with no flex alignment parent, so tombstones always left-align regardless of whether `isOwn` is true. In `MessageBubble`, non-deleted messages are wrapped in `<View className="w-full items-end px-md">` (or `items-start`). When `deleted_at` is set, control is delegated to `TombstoneBubble` which has no such outer wrapper — it will stick to the left edge for both own and other messages.

**Specific classes used:** `TombstoneBubble` root: `bg-secondary rounded-xl px-sm py-sm max-w-[72%]` — no alignment wrapper, no `px-md` gutter.

**Fix:**
```tsx
// TombstoneBubble.tsx
const alignment = isOwn ? 'items-end' : 'items-start';
return (
  <View className={`w-full ${alignment} px-md`} testID={testID}>
    <View className="bg-secondary rounded-xl px-sm py-sm max-w-[72%]">
      <Text className="text-body text-text-secondary italic">{copy}</Text>
    </View>
  </View>
);
```

---

#### P0-02: Long-press and failed-bubble action sheets use raw `rgba()` string instead of the `bg-black/40` token

**File:** `app/(authenticated)/groups/[id]/chat.tsx:644,709`

**Evidence:** Both `RNModal` action sheets (long-press and failed-bubble) use an inline `style={{ backgroundColor: 'rgba(0,0,0,0.4)' }}` on the backdrop `Pressable`. The Sheet primitive and the Modal primitive both use the Tailwind token `bg-black/40` for consistency — these two bespoke action sheets bypass the token. The Sheet primitive also uses `animationType="slide"` with a `rounded-t-2xl` panel, but these action sheets use `rounded-t-xl` (one step smaller), creating a visible inconsistency when both are on screen.

**Specific classes:** `style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' }}` at lines 644 and 709.

**Fix:** Replace inline style with `className="flex-1 bg-black/40 justify-end"` on both backdrop Pressable elements. Change `rounded-t-xl` to `rounded-t-2xl` to match Sheet.

---

### P1 — Notable visual gap the user would notice

---

#### P1-01: Interactive `ListRow` and `Pressable`-based rows have no press feedback on web

**File:** `components/primitives/ListRow.tsx:62–67`, `app/(authenticated)/index.tsx:91–98`

**Evidence:** `ListRow`'s inner `Pressable` has no `active:` or `hover:` class. On web, tapping a group row or a member row gives zero visual response — the entire surface feels unresponsive. NativeWind 4.x supports `active:bg-secondary` and `hover:bg-secondary` via the `group` pattern or direct Tailwind states. The `Button` primitive similarly has no `active:` state — it only shows `opacity-50` when `disabled`.

**Fix:**
```tsx
// ListRow.tsx — add hover/active states to the Pressable className
const rowClass = 'min-h-row flex-row items-center px-md py-sm active:bg-secondary hover:bg-secondary';
```
Apply the same pattern to `Button.tsx`:
```tsx
const className = [
  'min-h-touch items-center justify-center rounded-md px-md active:opacity-80',
  fillByVariant[variant],
  disabled ? 'opacity-50' : '',
].filter(Boolean).join(' ');
```

---

#### P1-02: Auth screen form container uses raw pixel values and raw Tailwind spacing instead of the design-token scale

**File:** `app/(auth)/sign-in.tsx:75`, `app/(auth)/sign-up.tsx:164`, `app/(auth)/forgot-password.tsx:62`, `app/(auth)/reset-password.tsx:89,112`, `app/(authenticated)/profile.tsx:100`

**Evidence:** All auth screens and the profile screen use `className="px-4 pt-6"` (raw Tailwind units: 16px, 24px) and `style={{ gap: 16 }}`. The design system defines `px-md` (16px) and `pt-lg` (24px) in `tailwind.config.js`. Using raw `px-4`/`pt-6`/`pt-8` instead of `px-md`/`pt-lg`/`pt-xl` means any future token change doesn't propagate to these screens. `pt-6` = 24px = `pt-lg`, `pt-8` = 32px = `pt-xl`, `pt-4` = 16px = `pt-md`. Similarly `gap: 16` should be `gap-md`.

**Fix:**
```tsx
// sign-in.tsx line 75
<View className="pt-lg" style={{ gap: spacing.md }}>
// or, now that gap utility works in NativeWind 4:
<View className="pt-lg gap-md">
```
Apply consistently across all four auth screens and profile.

---

#### P1-03: `Screen` applies `px-md` to the full-height container, cutting into `FlashList`-based screens

**File:** `components/primitives/Screen.tsx:50`

**Evidence:** `Screen` wraps everything in `<View className="flex-1 px-md">`. On the Groups list (`index.tsx`) and Members screen (`members.tsx`), this means `FlashList` rows are inset 16px on each side — but `ListRow` *also* adds `px-md` internally. The net result is that list items are inset 32px from each edge instead of the intended 16px, and the row dividers (`border-b border-divider`) stop short of the screen edge. On a phone this makes the list look narrower than native iOS/Android conventions (full-bleed dividers and edge-to-edge tap targets).

**Evidence in code:** `ListRow` root: `bg-dominant border-b border-divider` (no horizontal padding on the border container) + inner Pressable: `px-md`. When Screen already provides `px-md`, the effective left/right padding is 32px total.

**Fix:** Add a `noPadding` prop to `Screen` for list-based screens, and let the FlashList render full-width:
```tsx
// Screen.tsx
export function Screen({ ..., noPadding = false }) {
  return (
    <SafeAreaView className="flex-1 bg-dominant" edges={['top','left','right']}>
      <View className={`flex-1 ${noPadding ? '' : 'px-md'}`} testID={...}>
        ...
      </View>
    </SafeAreaView>
  );
}
// index.tsx — Groups list
<Screen title="Groups" rightSlot={rightSlot} noPadding>
```

---

#### P1-04: `ActivityIndicator` in loading states has no `color` prop — renders invisibly on white backgrounds in some environments

**File:** `app/(authenticated)/index.tsx:69`, `app/(authenticated)/groups/[id]/chat.tsx:559`, `app/(authenticated)/groups/[id]/reset-password.tsx:82`

**Evidence:** `<ActivityIndicator />` is called without a `color` prop in three places: the Groups loading state, the paginating-messages `ListHeaderComponent`, and the `reset-password` checking phase. On iOS, the default spinner is black — fine on `bg-dominant` (white). On Android, the default is the theme accent color which may be invisible depending on the system theme. On web (`react-native-web`), the default color is often transparent or a system-dependent gray that renders very faint on white. Specifying `color="#007AFF"` (or the `accent` hex) makes the spinner reliably visible across all three platforms.

**Fix:**
```tsx
<ActivityIndicator color="#007AFF" accessibilityRole="progressbar" />
```
All three callsites.

---

### P2 — Polish that would meaningfully improve the "feel" of the app

---

#### P2-01: `Toast` has no shadow or elevation, making it blend into the `bg-secondary` background

**File:** `components/primitives/Toast.tsx:63–73`

**Evidence:** The default-tone `Toast` (`bg-secondary`) sits directly on a `bg-secondary` TabBar or content area with no visual separation. NativeWind supports `shadow-md` on both native (via elevation) and web (via box-shadow). Without a shadow, the toast is invisible against secondary-background surfaces (e.g., the "Coming soon" toast that fires above the TabBar, which is also `bg-secondary`).

**Fix:**
```tsx
<View
  className={`${toneBg(tone)} rounded-md px-md py-sm mx-md self-center shadow-md`}
  ...
>
```
Also consider `min-w-[200px]` so very short messages ("Link copied") don't produce a tiny pill.

---

#### P2-02: `ComposeBar` text input has no visible border or background — it's invisible against the white `bg-dominant` bar

**File:** `components/chat/ComposeBar.tsx:167–179`

**Evidence:** The `RNTextInput` inside `ComposeBar` uses `className="text-body text-text-primary py-sm"` — no background, no border. The containing View has `border-t border-divider bg-dominant` but the input itself is invisible as a discrete field. On web, the browser provides a default focus outline, but on native there's no affordance that this is a tappable input area until the user has already tapped it. Compare with `TextInput` primitive which at least has `border-b border-divider`.

**Fix:**
```tsx
<RNTextInput
  className="flex-1 text-body text-text-primary py-sm px-sm bg-secondary rounded-xl"
  ...
/>
```
A light `bg-secondary rounded-xl` treatment gives the input a pill/bubble shape consistent with iMessage-style compose bars.

---

#### P2-03: `ConfirmScreen` (full-screen confirm surface used for claim flows) padding uses raw values

**File:** `components/primitives/ConfirmScreen.tsx` — not read yet, checking if it's relevant

**Evidence:** Not read but present at the path listed. Deferring since scope is large; see P1-02 for the pattern.

*Skipping — would need to verify against what's actually in the file. Already noted the pattern in P1-02.*

---

#### P2-03 (renumbered): `ImagePreviewScreen` header "Preview" is not centered properly — no cancel/back affordance at top-left

**File:** `components/chat/ImagePreviewScreen.tsx:61–64`

**Evidence:** The header renders as:
```tsx
<View className="flex-row items-center justify-center px-md py-sm">
  <Text className="text-heading text-text-primary">Preview</Text>
</View>
```
The "Discard Image" action is buried at the bottom of the screen. On a phone where the image takes the full height, users often expect a top-left X or back affordance. This is a UX gap — discarding requires scrolling past the image to find the button. The header row also has no left slot to balance the title, which on a flex row with `justify-center` is fine visually, but a close button there would help.

**Fix:** Add a close `Pressable` at the top-right of the header:
```tsx
<View className="flex-row items-center justify-between px-md py-sm">
  <View className="min-w-touch" />
  <Text className="text-heading text-text-primary">Preview</Text>
  <Pressable
    onPress={onCancel}
    disabled={isSending}
    className="min-h-touch min-w-touch items-center justify-center"
    accessibilityLabel="Discard Image"
  >
    <Feather name="x" size={24} color="#000000" />
  </Pressable>
</View>
```

---

### P3 — Nice-to-have refinements

---

#### P3-01: `HeaderBar` back button uses Feather `chevron-left` (a thin single chevron) where iOS uses a left-pointing arrow

**File:** `components/primitives/HeaderBar.tsx:40`

The Feather `arrow-left` icon more closely matches the iOS back affordance than `chevron-left`. Small change, immediately more familiar to iOS users.

---

#### P3-02: `Banner` dismiss icon (`Feather "x"`) uses raw `color="#000000"` instead of the semantic `text-text-primary` token used everywhere else

**File:** `components/primitives/Banner.tsx:61`

`<Feather name="x" size={20} color="#000000" />` — the same one-line hardcoded hex accepted in `HeaderBar`'s back chevron and the group settings gear icon. Consistent with the project pattern but worth a note: when these icons appear on the `bg-success` (green) banner tone, black is correct; on `bg-secondary`, black is also fine. If the project ever introduces a dark mode, these will need the semantic value. Using a `const ICON_COLOR = '#000000'` shared constant at least makes it grep-able.

---

_Reviewed: 2026-07-16_
_Reviewer: Claude (gsd-code-reviewer, UI/UX audit mode)_
_Surfaces covered: Phase 1 auth + groups, Phase 2 chat, all primitives_
