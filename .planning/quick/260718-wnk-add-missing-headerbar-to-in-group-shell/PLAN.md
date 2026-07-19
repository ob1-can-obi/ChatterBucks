---
phase: quick
plan: 260718-wnk
type: execute
wave: 1
depends_on: []
files_modified:
  - app/(authenticated)/groups/[id]/_layout.tsx
  - app/(authenticated)/groups/[id]/__tests__/_layout.test.tsx
autonomous: true
requirements:
  - QUICK-260718-wnk
user_setup: []

must_haves:
  truths:
    - "In-group shell (any /groups/[id]/* route) renders a HeaderBar row above the Slot."
    - "HeaderBar shows the current group's name (from useGroup) as the title."
    - "Left slot renders a back chevron that navigates back (router.back if canGoBack, else router.replace('/'))."
    - "Right slot renders a settings gear that navigates to /groups/[id]/settings."
    - "Existing D-08 default-tab redirect and D-19 TabBar (with grayed Expenses/Ledger tabs) still work unchanged."
    - "Toast for grayed-tab taps still surfaces above the TabBar."
  artifacts:
    - path: "app/(authenticated)/groups/[id]/_layout.tsx"
      provides: "In-group shell with HeaderBar + Slot + Toast + TabBar in one flex column"
      contains: "HeaderBar"
    - path: "app/(authenticated)/groups/[id]/__tests__/_layout.test.tsx"
      provides: "New tests for HeaderBar behavior appended to existing L1–L* suite"
      contains: "header-title"
  key_links:
    - from: "app/(authenticated)/groups/[id]/_layout.tsx"
      to: "components/primitives/HeaderBar"
      via: "import { HeaderBar } from '@/components/primitives/HeaderBar'"
      pattern: "HeaderBar"
    - from: "app/(authenticated)/groups/[id]/_layout.tsx"
      to: "lib/hooks/useGroup"
      via: "useGroup(id) — shares the queryKeys.group(id) cache with settings.tsx/members.tsx"
      pattern: "useGroup\\("
    - from: "HeaderBar rightSlot Pressable"
      to: "router.push({ pathname: '/groups/[id]/settings', params: { id } })"
      via: "onPress handler"
      pattern: "/groups/\\[id\\]/settings"
---

<objective>
Restore the missing top-of-shell HeaderBar to every `/groups/[id]/*` route.

Purpose: Phase 2 UI-SPEC line 123 requires a HeaderBar showing the group name at the top of every in-group route. The shipped `_layout.tsx` only renders `<Slot />` and `<TabBar />`, so from the chat screen the user has no title, no back-to-/groups affordance, and no route to settings/invite/members. This blocks Phase 2 UAT Test 3 (two-client realtime test needs the invite link from settings). This quick fix wires the existing HeaderBar primitive into the shared layout and back-fills tests, without touching any other Phase 2 chat surface.

Output: Two file edits (layout + its test), one commit.
</objective>

<execution_context>
@$HOME/.claude/get-shit-done/workflows/execute-plan.md
</execution_context>

<context>
@CLAUDE.md
@app/(authenticated)/groups/[id]/_layout.tsx
@app/(authenticated)/groups/[id]/__tests__/_layout.test.tsx
@components/primitives/HeaderBar.tsx
@lib/hooks/useGroup.ts

<interfaces>
<!-- Existing primitives and hooks the executor will consume. Do NOT re-derive. -->

From components/primitives/HeaderBar.tsx:
```typescript
export interface HeaderBarProps {
  title?: string;
  showBack?: boolean;
  onBack?: () => void;
  rightSlot?: React.ReactNode;
}
export function HeaderBar(props: HeaderBarProps): JSX.Element;
// Renders: 56px min-height flex-row with left back-button slot (44px touch),
// centered numberOfLines={1} title, right slot with min-width 44px.
// testIDs: 'header-bar', 'header-back-button', 'header-title', 'header-right-slot'.
// Uses @expo/vector-icons Feather 'chevron-left' internally for the back button.
```

From lib/hooks/useGroup.ts:
```typescript
export function useGroup(groupId: string): UseQueryResult<{
  id: string;
  name: string;
  settlement_currency: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}>;
// enabled: Boolean(groupId). Uses queryKeys.group(groupId). RLS-scoped.
```

From expo-router (already imported in _layout.tsx):
```typescript
router.back(): void;
router.canGoBack(): boolean;
router.replace(href): void;
router.push({ pathname, params }): void;
```
</interfaces>

<constraints>
Hard constraints from the task_description (locked, non-negotiable):
- DO NOT touch supabase/migrations.
- DO NOT touch other Phase 2 chat components (MessageBubble, ComposeBar, chat.tsx feed logic, TombstoneBubble, etc.).
- DO NOT touch settings.tsx / members.tsx / expenses.tsx / ledger.tsx — they inherit the header from the shared layout.
  NOTE for executor: settings.tsx and members.tsx currently wrap their content in
  `<Screen title="..." showBack>` which itself renders a HeaderBar. A second (layout-level)
  header will therefore stack above their existing per-screen header. This is the user's
  explicit choice for this quick — do NOT edit those files to remove their inner Screen
  headers. If double-header is aesthetically wrong, that is a follow-up task.
- DO NOT touch lib/hooks/useSendMessage.ts or lib/hooks/useMessages.ts.
- DO NOT restart the dev server (already running on 8081 and 8082).
- DO NOT touch .planning/phases/02-real-time-chat-substrate/02-UAT.md.
- One atomic commit: `feat(groups): add HeaderBar to in-group shell with back + settings navigation`.
- Use the existing HeaderBar PRIMITIVE — do not create a new component and do not inline a custom header.
- Use the existing useGroup HOOK — do not add a new inline query.
</constraints>
</context>

<tasks>

<task type="auto" tdd="true">
  <name>Task 1: Wire HeaderBar + useGroup into the in-group _layout</name>
  <files>app/(authenticated)/groups/[id]/_layout.tsx</files>
  <behavior>
    After this task, the layout must:
    - Render HeaderBar above `<Slot />` (but not above the Redirect early-return).
    - HeaderBar title = group name from `useGroup(id).data?.name`, falling back to empty string while loading (do NOT show a placeholder like "Group" — empty is fine; the primitive handles the empty case by rendering the title node with no text).
    - HeaderBar showBack = true.
    - onBack handler: `if (router.canGoBack()) router.back(); else router.replace('/');`
    - rightSlot: a Pressable wrapping a Feather 'settings' icon (size 22, color '#000000' to match the back chevron in HeaderBar). Pressable must be min-h-touch min-w-touch items-center justify-center, accessibilityRole='button', accessibilityLabel='Group settings', testID='header-settings-button'. onPress → `router.push({ pathname: '/groups/[id]/settings', params: { id } })`.
    - Preserve the D-08 default-tab redirect at the top of the component (return early BEFORE calling useGroup? — see implementation notes). Preserve Toast + TabBar exactly as they are.
  </behavior>
  <action>
    Edit `app/(authenticated)/groups/[id]/_layout.tsx`:

    1. Add imports at the top of the file:
       - `import { Pressable } from 'react-native';` (extend the existing `react-native` import)
       - `import { Feather } from '@expo/vector-icons';`
       - `import { HeaderBar } from '@/components/primitives/HeaderBar';`
       - `import { useGroup } from '@/lib/hooks/useGroup';`

    2. **Ordering of hooks vs. Redirect**: React requires hooks to run in the same order every render. The existing code has an early `<Redirect />` return BEFORE any hook other than `useLocalSearchParams` / `usePathname` / `useState`. To keep the rules of hooks clean:
       - Move the `useGroup(id ?? '')` call to run BEFORE the redirect early-return, alongside the other hooks. Its `enabled: Boolean(groupId)` guard already handles the empty-string case.
       - Order: `useLocalSearchParams` → `usePathname` → `useState(toastMessage)` → `useGroup(id ?? '')` → Redirect early return → TabBar computation → JSX.

    3. Insert the HeaderBar as the FIRST child inside the outer `<View style={{ flex: 1 }}>`, above the inner `<View style={{ flex: 1 }}><Slot /></View>`:
       ```tsx
       <HeaderBar
         title={groupQuery.data?.name ?? ''}
         showBack
         onBack={() => {
           if (router.canGoBack()) router.back();
           else router.replace('/');
         }}
         rightSlot={
           <Pressable
             accessibilityRole="button"
             accessibilityLabel="Group settings"
             onPress={() => router.push({ pathname: '/groups/[id]/settings', params: { id } })}
             className="min-h-touch min-w-touch items-center justify-center"
             testID="header-settings-button"
           >
             <Feather name="settings" size={22} color="#000000" />
           </Pressable>
         }
       />
       ```

    4. Leave Toast and TabBar unchanged (still at the bottom of the outer View, in that order).

    5. Update the top-of-file JSDoc to mention the added HeaderBar responsibility (single-line addition — do not rewrite the existing D-08/D-19 explanation).

    Do NOT:
    - Wrap the outer View in SafeAreaView (the child routes already use Screen which owns the safe-area).
    - Change the outer View's `style={{ flex: 1 }}` structure.
    - Modify any switch case in `onSelect` or `onDisabledPress`.
  </action>
  <verify>
    <automated>npx tsc --noEmit 2>&amp;1 | grep -v '^$' | grep -c 'error TS' | grep -q '^0$'</automated>
  </verify>
  <done>
    - Layout file imports HeaderBar, useGroup, Pressable, Feather.
    - HeaderBar renders above Slot in the returned JSX.
    - `router.push` call uses the typed object form with `pathname: '/groups/[id]/settings'`.
    - `npx tsc --noEmit` returns 0 errors.
  </done>
</task>

<task type="auto" tdd="true">
  <name>Task 2: Extend _layout.test.tsx with HeaderBar behavior tests</name>
  <files>app/(authenticated)/groups/[id]/__tests__/_layout.test.tsx</files>
  <behavior>
    Append 4 new tests to the existing suite. Do NOT remove or edit existing L1–L* tests.
    - Test H1: HeaderBar renders and shows the group name from useGroup as the title.
    - Test H2: Tapping the back button when router.canGoBack() returns true calls router.back().
    - Test H3: Tapping the back button when router.canGoBack() returns false calls router.replace('/').
    - Test H4: Tapping the settings gear calls router.push with pathname '/groups/[id]/settings' and params { id: 'abc' }.
  </behavior>
  <action>
    Edit `app/(authenticated)/groups/[id]/__tests__/_layout.test.tsx`:

    1. Extend the existing `jest.mock('expo-router', ...)` block to include a mockable `canGoBack`:
       ```ts
       router: {
         replace: jest.fn(),
         push: jest.fn(),
         back: jest.fn(),
         canGoBack: jest.fn(() => true),
       },
       ```
       If `canGoBack` is already present via a real-import spread, leave it; otherwise add the line.

    2. Add a top-level mock for the useGroup hook so tests do not hit Supabase:
       ```ts
       jest.mock('@/lib/hooks/useGroup', () => ({
         useGroup: jest.fn(() => ({
           data: { id: 'abc', name: 'Prague Weekend', settlement_currency: 'EUR' },
           isLoading: false,
           error: null,
         })),
       }));
       ```
       Place this mock alongside the existing `jest.mock('expo-router', ...)` block (both must run before the `import GroupLayout` line — the existing file already uses `// eslint-disable-next-line import/first` for that pattern; follow the same pattern).

    3. In `beforeEach`, also reset:
       ```ts
       (router.back as jest.Mock).mockReset();
       (router.canGoBack as jest.Mock).mockReset();
       (router.canGoBack as jest.Mock).mockReturnValue(true);
       ```

    4. Append the four new `it(...)` tests after the last existing test but INSIDE the same `describe(...)` block (or add a nested `describe('HeaderBar', ...)` — either is acceptable; nested is cleaner). Use `render(<GroupLayout />)` and `getByTestId('header-title')`, `getByTestId('header-back-button')`, `getByTestId('header-settings-button')` to locate elements. Fire events with `fireEvent.press(...)`.

       Test H1 assertion:
       ```ts
       expect(getByTestId('header-title')).toHaveTextContent('Prague Weekend');
       ```

       Test H2:
       ```ts
       (router.canGoBack as jest.Mock).mockReturnValue(true);
       const { getByTestId } = render(<GroupLayout />);
       fireEvent.press(getByTestId('header-back-button'));
       expect(router.back).toHaveBeenCalledTimes(1);
       expect(router.replace).not.toHaveBeenCalled();
       ```

       Test H3:
       ```ts
       (router.canGoBack as jest.Mock).mockReturnValue(false);
       const { getByTestId } = render(<GroupLayout />);
       fireEvent.press(getByTestId('header-back-button'));
       expect(router.replace).toHaveBeenCalledWith('/');
       expect(router.back).not.toHaveBeenCalled();
       ```

       Test H4:
       ```ts
       const { getByTestId } = render(<GroupLayout />);
       fireEvent.press(getByTestId('header-settings-button'));
       expect(router.push).toHaveBeenCalledWith({
         pathname: '/groups/[id]/settings',
         params: { id: 'abc' },
       });
       ```

    Do NOT delete or reorder the existing L1–L* tests; they must continue to pass.
  </action>
  <verify>
    <automated>npx jest app/\(authenticated\)/groups/\[id\]/__tests__/_layout.test.tsx --silent 2>&amp;1 | tail -20</automated>
  </verify>
  <done>
    - 4 new tests added (H1–H4), all passing.
    - All pre-existing L* tests still pass (no regressions in this file).
    - useGroup is mocked; no real Supabase call.
  </done>
</task>

</tasks>

<verification>
Run all three gates from repo root:

1. TypeScript:
   ```bash
   npx tsc --noEmit
   ```
   Expected: 0 errors.

2. Lint (only the two touched files, to avoid noise from unrelated warnings):
   ```bash
   npx eslint 'app/(authenticated)/groups/[id]/_layout.tsx' 'app/(authenticated)/groups/[id]/__tests__/_layout.test.tsx'
   ```
   Expected: 0 errors, 0 new warnings.

3. Full test suite:
   ```bash
   npx jest --silent
   ```
   Expected: baseline pass count + 4 new tests (H1–H4). No previously-passing test may fail.

Reachability check:
- HeaderBar consumed via existing primitive import: yes.
- useGroup consumed via existing hook import: yes.
- '/groups/[id]/settings' route target exists: yes (`app/(authenticated)/groups/[id]/settings.tsx`).
- No new external dependencies introduced.

Do NOT restart the dev server. The layout change will hot-reload on the running 8081/8082 instances.
</verification>

<success_criteria>
- `_layout.tsx` renders `<HeaderBar>` above `<Slot />` on every `/groups/[id]/*` route.
- Header title is the group name from useGroup (empty during initial load, populated on cache/network resolve).
- Back button navigates back if history exists, else to `/`.
- Settings gear navigates to `/groups/[id]/settings`.
- Toast + TabBar behavior (D-08 default-tab redirect, D-19 grayed tabs, "Coming soon" toasts) unchanged and still tested by L1–L*.
- `npx tsc --noEmit` = 0 errors.
- `npx eslint {touched files}` = 0 errors.
- `npx jest --silent` = baseline + 4 new tests, no regressions.
- Exactly ONE commit with message: `feat(groups): add HeaderBar to in-group shell with back + settings navigation`.
</success_criteria>

<output>
After both tasks pass verification, commit exactly the two modified files:

```bash
git add app/\(authenticated\)/groups/\[id\]/_layout.tsx \
        app/\(authenticated\)/groups/\[id\]/__tests__/_layout.test.tsx
git commit -m "feat(groups): add HeaderBar to in-group shell with back + settings navigation"
```

Then write a short SUMMARY at:
`.planning/quick/260718-wnk-add-missing-headerbar-to-in-group-shell/SUMMARY.md`

Summary must include: files touched, gates status (tsc/eslint/jest counts), any deviations from the plan, and a one-line note on the known "double header" side-effect on settings.tsx / members.tsx (per the locked constraint that those files must not be touched).
</output>
