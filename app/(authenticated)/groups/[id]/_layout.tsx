import { useState } from 'react';
import { View, Pressable } from 'react-native';
import { Slot, Redirect, router, useLocalSearchParams, usePathname } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { TabBar, type Tab, type TabState } from '@/components/primitives/TabBar';
import { Toast } from '@/components/primitives/Toast';
import { HeaderBar } from '@/components/primitives/HeaderBar';
import { useGroup } from '@/lib/hooks/useGroup';

/**
 * In-group shell — D-08 (Chat default landing) + D-19 (bottom tab bar with
 * 4 tabs: Chat, Expenses (grayed), Ledger (grayed), Members).
 *
 * Also renders a HeaderBar (UI-SPEC line 123) above the Slot showing the group
 * name, a back chevron, and a settings gear navigating to /groups/[id]/settings.
 *
 * This layout wraps every /groups/[id]/* leaf route via Expo Router's `<Slot />`.
 *
 * D-19 grayed-tab behavior (UI-SPEC line 334): tapping Expenses / Ledger MUST
 * NOT navigate. Instead we show a Toast with the verbatim UI-SPEC copy:
 *   "Coming soon — expenses ship in the next update."
 *   "Coming soon — ledger ships in the next update."
 *
 * TabBar primitive contract (from Plan 01-05): tabs carry `state:
 * 'active'|'inactive'|'disabled'` and the handler for disabled taps is
 * `onDisabledPress` (NOT the plan's assumed `onDisabledTap`). The plan's
 * <interfaces> block described a `{ id, label, disabled }` shape — the shipped
 * primitive uses `{ key, label, state }`. Adapted here per Rule 3.
 *
 * Toast is instance-based (visible + onDismiss) — the uiStore does NOT expose
 * a `showToast` action, so we manage a local `toastMessage` state and render
 * `<Toast>` conditionally. Adapted from the plan's `useUiStore((s) =>
 * s.showToast)` pattern; equivalent UX.
 *
 * BUG 1 fix: The layout HeaderBar is suppressed on /settings and /members routes
 * because those screens render their own <Screen title="…" showBack> which includes
 * its own HeaderBar. Rendering both produces a double-stacked header. usePathname()
 * was already imported; we simply skip the layout HeaderBar on those suffixes.
 *
 * BUG 2 fix: Added `outline-none` to the gear Pressable className so the browser
 * default blue focus ring does not persist after navigation on web.
 */
export default function GroupLayout() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const pathname = usePathname();
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  // Hoist useGroup above the D-08 Redirect early-return to satisfy rules-of-hooks.
  // enabled: Boolean(groupId) inside the hook prevents a fetch when id is empty.
  const groupQuery = useGroup(id ?? '');

  // D-08 default-tab redirect: if user lands on /groups/[id] with no sub-route,
  // deep-link them to /chat immediately.
  if (id != null && (pathname === `/groups/${id}` || pathname === `/groups/${id}/`)) {
    return <Redirect href={`/groups/${id}/chat`} />;
  }

  // BUG 1: /settings and /members manage their own HeaderBar via <Screen showBack>.
  // Suppress the layout-level HeaderBar on those routes to avoid double-stacking.
  const suppressLayoutHeader =
    pathname.endsWith('/settings') || pathname.endsWith('/members');

  // Compute active tab from URL suffix. Even the disabled tabs' URLs are
  // honored so `accessibilityState.selected` truthfully reflects the route.
  function stateFor(tabKey: 'chat' | 'expenses' | 'ledger' | 'members'): TabState {
    if (tabKey === 'expenses' || tabKey === 'ledger') return 'disabled';
    if (pathname.endsWith(`/${tabKey}`)) return 'active';
    // Fallback: treat /groups/[id]/chat as active when no other suffix matched.
    if (tabKey === 'chat' && !pathname.endsWith('/members')) return 'active';
    return 'inactive';
  }

  const tabs: Tab[] = [
    { key: 'chat', label: 'Chat', state: stateFor('chat') },
    { key: 'expenses', label: 'Expenses', state: 'disabled' },
    { key: 'ledger', label: 'Ledger', state: 'disabled' },
    { key: 'members', label: 'Members', state: stateFor('members') },
  ];

  return (
    <View style={{ flex: 1 }}>
      {!suppressLayoutHeader && (
        <HeaderBar
          title={groupQuery.data?.name ?? ''}
          showBack
          onBack={() => {
            if (router.canGoBack()) router.back();
            else router.replace('/');
          }}
          rightSlot={
            // BUG 2: outline-none removes the browser default blue focus ring that
            // persists on web after the Pressable is tapped and navigation occurs.
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Group settings"
              onPress={() => router.push({ pathname: '/groups/[id]/settings', params: { id } })}
              className="min-h-touch min-w-touch items-center justify-center outline-none"
              testID="header-settings-button"
            >
              <Feather name="settings" size={24} color="#000000" />
            </Pressable>
          }
        />
      )}
      <View style={{ flex: 1 }}>
        <Slot />
      </View>
      {toastMessage ? (
        <Toast
          message={toastMessage}
          tone="default"
          duration={2000}
          onDismiss={() => setToastMessage(null)}
          testID="grayed-tab-toast"
        />
      ) : null}
      <TabBar
        tabs={tabs}
        onSelect={(tabKey) => {
          switch (tabKey) {
            case 'chat':
              router.push({ pathname: '/groups/[id]/chat', params: { id } });
              break;
            case 'expenses':
              router.push({ pathname: '/groups/[id]/expenses', params: { id } });
              break;
            case 'ledger':
              router.push({ pathname: '/groups/[id]/ledger', params: { id } });
              break;
            case 'members':
              router.push({ pathname: '/groups/[id]/members', params: { id } });
              break;
          }
        }}
        onDisabledPress={(tabKey) => {
          if (tabKey === 'expenses') {
            setToastMessage('Coming soon — expenses ship in the next update.');
          } else if (tabKey === 'ledger') {
            setToastMessage('Coming soon — ledger ships in the next update.');
          }
        }}
      />
    </View>
  );
}
