import React from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HeaderBar } from './HeaderBar';

export interface ScreenProps {
  title?: string;
  showBack?: boolean;
  onBack?: () => void;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
  testID?: string;
}

/**
 * Screen — layout wrapper per UI-SPEC.md line 315 + Component Inventory.
 *
 * Provides SafeAreaView + 16px (p-md) horizontal padding per UI-SPEC.md line 43
 * (screen edge horizontal padding). When any of title/showBack/rightSlot is
 * present, integrates a HeaderBar above children; otherwise renders body only.
 *
 * Cross-platform: SafeAreaView from react-native-safe-area-context works on both
 * native and react-native-web (no .web.tsx split required per PATTERNS.md
 * Shared Pattern 8).
 */
export function Screen({ title, showBack, onBack, rightSlot, children, testID }: ScreenProps) {
  const hasHeader = title != null || showBack === true || rightSlot != null;
  return (
    <SafeAreaView className="flex-1 bg-dominant" edges={['top', 'left', 'right']}>
      <View className="flex-1 px-md" testID={testID ?? 'screen-root'}>
        {hasHeader ? (
          <HeaderBar title={title} showBack={showBack} onBack={onBack} rightSlot={rightSlot} />
        ) : null}
        <View className="flex-1">{children}</View>
      </View>
    </SafeAreaView>
  );
}
