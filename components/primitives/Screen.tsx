import React from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { HeaderBar } from './HeaderBar';

export interface ScreenProps {
  title?: string;
  showBack?: boolean;
  onBack?: () => void;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
  testID?: string;
  /**
   * When true, omits the horizontal px-md padding on the inner View so that
   * full-bleed list content (ListRows with their own px-md) doesn't double-pad.
   */
  noPadding?: boolean;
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
 *
 * BUG 6 fix: When showBack=true and no onBack is supplied, the default handler
 * calls router.back() if canGoBack() is true, or router.replace('/') as a
 * fallback (handles SSR/direct-URL navigation where history stack is empty).
 * Previously onBack was passed through as undefined, making the HeaderBar back
 * button a no-op press when navigated to directly.
 */
export function Screen({ title, showBack, onBack, rightSlot, children, testID, noPadding = false }: ScreenProps) {
  const hasHeader = title != null || showBack === true || rightSlot != null;

  // BUG 6: derive a safe default back handler so the back button is never a no-op.
  // Callers can still override via the onBack prop for non-standard navigation targets.
  const resolvedOnBack: (() => void) | undefined = showBack
    ? (onBack ?? (() => {
        if (router.canGoBack()) {
          router.back();
        } else {
          router.replace('/');
        }
      }))
    : onBack;

  return (
    <SafeAreaView className="flex-1 bg-dominant" edges={['top', 'left', 'right']}>
      <View className={`flex-1${noPadding ? '' : ' px-md'}`} testID={testID ?? 'screen-root'}>
        {hasHeader ? (
          <HeaderBar title={title} showBack={showBack} onBack={resolvedOnBack} rightSlot={rightSlot} />
        ) : null}
        <View className="flex-1">{children}</View>
      </View>
    </SafeAreaView>
  );
}
