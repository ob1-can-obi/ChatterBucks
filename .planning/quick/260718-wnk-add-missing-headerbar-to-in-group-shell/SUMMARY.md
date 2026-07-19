---
status: complete
quick_id: 260718-wnk
slug: add-missing-headerbar-to-in-group-shell
completed_at: 2026-07-16
commit: d98e1bd
files_changed:
  - app/(authenticated)/groups/[id]/_layout.tsx
  - app/(authenticated)/groups/[id]/__tests__/_layout.test.tsx
tests_added: 4
---

# Quick 260718-wnk: Add Missing HeaderBar to In-Group Shell

## One-liner

Wired the existing HeaderBar primitive into the in-group _layout.tsx shell, showing the group name from useGroup, a back chevron (history-aware), and a settings gear navigating to /groups/[id]/settings.

## Files Changed

| File | Change |
|------|--------|
| app/(authenticated)/groups/[id]/_layout.tsx | Added imports (Pressable, Feather, HeaderBar, useGroup). Hoisted useGroup(id ?? '') call above D-08 Redirect early-return (rules-of-hooks). Inserted HeaderBar as first child of the outer flex View, above Slot. |
| app/(authenticated)/groups/[id]/__tests__/_layout.test.tsx | Added canGoBack: jest.fn() to expo-router mock. Added top-level jest.mock('@/lib/hooks/useGroup', ...). Reset back/canGoBack in beforeEach. Appended 4 new tests in a nested describe('HeaderBar') block. |

## Verification Gate Results

| Gate | Command | Result |
|------|---------|--------|
| TypeScript | npx tsc --noEmit | 0 errors |
| ESLint | npx eslint on both touched files | 0 errors, 0 warnings |
| Jest | npx jest --silent | 461 passed (baseline 457 + 4 new), 72 suites, 0 failures |

## New Tests (H-series)

- H1: HeaderBar renders and shows group name ("Prague Weekend") from mocked useGroup
- H2: Back button when canGoBack()=true calls router.back(), not router.replace
- H3: Back button when canGoBack()=false calls router.replace('/'), not router.back
- H4: Settings gear calls router.push({ pathname: '/groups/[id]/settings', params: { id: 'abc' } })

## Deviations from Plan

None. Plan executed exactly as written.

## Known Follow-up: Double Header on Settings / Members

settings.tsx and members.tsx each wrap their content in Screen title="..." showBack, which internally renders its own HeaderBar. With this layout change, those routes will display two stacked headers. This is intentional per the user's explicit constraint (do NOT touch those files). A follow-up task should either remove the inner Screen showBack wrappers from those files, or conditionally suppress the layout HeaderBar on those routes using usePathname().

## Follow-up 1: Header Settings Icon Alignment Tweak

**Commit:** 3e801ab

**Change:** `app/(authenticated)/groups/[id]/_layout.tsx` line 83 — `size={22}` changed to `size={24}` on the Feather `settings` icon inside the header `rightSlot` Pressable.

**Root cause:** Icon size mismatch between the back chevron (`size={24}`, rendered by `HeaderBar` primitive) and the settings gear (`size={22}`, rendered inline in `_layout.tsx`). Different sizes produce different visual centers, causing the gear to sit ~2-4px higher than the chevron.

**Fix:** Normalizing both icons to `size={24}` aligns their visual centers and eliminates the vertical offset.

**Verification gates:**
| Gate | Result |
|------|--------|
| `npx tsc --noEmit` | 0 errors |
| `npx eslint app/(authenticated)/groups/[id]/_layout.tsx` | 0 errors, 0 warnings |
| `npx jest --silent` | 461/461 passed (unchanged) |
