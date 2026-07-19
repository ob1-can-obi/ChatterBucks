import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { Feather } from '@expo/vector-icons';

export interface HeaderBarProps {
  title?: string;
  showBack?: boolean;
  onBack?: () => void;
  rightSlot?: React.ReactNode;
}

/**
 * HeaderBar — top-of-screen header per UI-SPEC.md line 316 + Component Inventory.
 *
 * Layout: horizontal row, 56px min height, three regions:
 *   - Left: optional back button (44px touch target per UI-SPEC line 48)
 *   - Center: optional title (text-heading = 20px semibold per UI-SPEC line 62)
 *   - Right: optional rightSlot (used for D-21 profile icon on Groups screen)
 *
 * All labels use semantic color/typography tokens from tailwind.config.js — never
 * raw hex (Pitfall 10 + PATTERNS.md Shared Pattern 9). The single #000000 literal
 * on the Feather icon is the accepted exception per UI-SPEC.md text-primary token.
 */
export function HeaderBar({ title, showBack, onBack, rightSlot }: HeaderBarProps) {
  return (
    <View
      className="flex-row items-center justify-between px-md py-sm"
      style={{ minHeight: 56 }}
      testID="header-bar"
    >
      <View className="flex-row items-center" style={{ minWidth: 44 }}>
        {showBack ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={onBack}
            className="min-h-touch min-w-touch items-center justify-center"
            testID="header-back-button"
          >
            <Feather name="chevron-left" size={24} color="#000000" />
          </Pressable>
        ) : null}
      </View>

      {title != null ? (
        <Text
          className="text-heading text-text-primary flex-1 text-center"
          numberOfLines={1}
          testID="header-title"
        >
          {title}
        </Text>
      ) : (
        <View className="flex-1" />
      )}

      <View
        className="flex-row items-center justify-end"
        style={{ minWidth: 44 }}
        testID="header-right-slot"
      >
        {rightSlot ?? null}
      </View>
    </View>
  );
}
