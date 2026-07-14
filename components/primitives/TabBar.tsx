import React from 'react';
import { View, Text, Pressable } from 'react-native';

export type TabState = 'active' | 'inactive' | 'disabled';

export type Tab = {
  key: string;
  label: string;
  icon?: React.ReactNode;
  state: TabState;
};

export interface TabBarProps {
  tabs: Tab[];
  onSelect: (key: string) => void;
  onDisabledPress?: (key: string) => void;
  testID?: string;
}

/**
 * TabBar — bottom tab bar per UI-SPEC.md Component Inventory (line 321) with
 * active/inactive/disabled states per D-19 (CONTEXT.md line 156-161).
 *
 * D-19 behavior (Phase 1):
 *   In-group tab bar is Chat (active landing) + Expenses (disabled/gray) +
 *   Ledger (disabled/gray) + Members (functional). Disabled tabs appear in the
 *   bar with grayed labels but MUST NOT navigate on tap — they route to
 *   `onDisabledPress` so consumers (Plan 01-08) can show a "Coming soon" toast.
 *
 * State → label style mapping (semantic Tailwind tokens only):
 *   active   — text-accent + font-semibold (selected tab, 10% accent color)
 *   inactive — text-text-secondary (unselected but tappable)
 *   disabled — text-text-secondary + opacity-50 (grayed / coming-soon)
 *
 * Every tab Pressable meets min-h-touch (44px) regardless of state — the
 * disabled tab is still a real tap target so onDisabledPress fires reliably.
 *
 * accessibilityRole='tab' with accessibilityState.selected/disabled per tab
 * gives screen readers the correct semantics.
 */

function labelClass(state: TabState): string {
  switch (state) {
    case 'active':
      return 'text-label text-accent font-semibold';
    case 'inactive':
      return 'text-label text-text-secondary';
    case 'disabled':
      return 'text-label text-text-secondary opacity-50';
  }
}

export function TabBar({ tabs, onSelect, onDisabledPress, testID }: TabBarProps) {
  return (
    <View
      testID={testID}
      className="flex-row bg-secondary border-t border-divider"
      accessibilityRole="tablist"
    >
      {tabs.map((t) => {
        const isDisabled = t.state === 'disabled';
        const isActive = t.state === 'active';
        const handlePress = () => {
          if (isDisabled) {
            onDisabledPress?.(t.key);
          } else {
            onSelect(t.key);
          }
        };
        return (
          <Pressable
            key={t.key}
            testID={testID ? `${testID}-${t.key}` : undefined}
            onPress={handlePress}
            accessibilityRole="tab"
            accessibilityLabel={t.label}
            accessibilityState={{ selected: isActive, disabled: isDisabled }}
            className="flex-1 min-h-touch items-center justify-center py-sm"
          >
            {t.icon ? <View className="mb-xs">{t.icon}</View> : null}
            <Text className={labelClass(t.state)}>{t.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
