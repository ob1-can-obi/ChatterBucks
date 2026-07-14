import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { Feather } from '@expo/vector-icons';

export type BannerTone = 'info' | 'success' | 'warning';

export interface BannerProps {
  tone?: BannerTone;
  dismissible?: boolean;
  onDismiss?: () => void;
  children: React.ReactNode;
  testID?: string;
}

/**
 * Banner — dismissible info/success/warning banner per UI-SPEC.md line 324.
 *
 * Direct consumer: D-04 verify-email banner (Plan 01-07 wires (authenticated)/_layout.tsx
 * to display this above the Groups list). Presentational only — this plan does NOT
 * touch uiStore or track dismissal state (that's a consumer concern).
 *
 * Tone → semantic color mapping (per UI-SPEC.md lines 81-87):
 *   info    — bg-secondary + text-primary body (default; verify-email)
 *   success — bg-success + text-dominant body (verified-state confirmation)
 *   warning — bg-secondary + text-destructive body (error/warning banner)
 */

const bgByTone: Record<BannerTone, string> = {
  info: 'bg-secondary',
  success: 'bg-success',
  warning: 'bg-secondary',
};

const textByTone: Record<BannerTone, string> = {
  info: 'text-text-primary',
  success: 'text-dominant',
  warning: 'text-destructive',
};

export function Banner({
  tone = 'info',
  dismissible = false,
  onDismiss,
  children,
  testID,
}: BannerProps) {
  return (
    <View
      className={`flex-row items-center justify-between p-md rounded-md ${bgByTone[tone]}`}
      testID={testID ?? 'banner-root'}
    >
      <Text className={`text-label flex-1 ${textByTone[tone]}`} testID="banner-body">
        {children}
      </Text>
      {dismissible ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss"
          onPress={onDismiss}
          className="min-h-touch min-w-touch items-center justify-center ml-sm"
          testID="banner-dismiss-button"
        >
          <Feather name="x" size={20} color="#000000" />
        </Pressable>
      ) : null}
    </View>
  );
}
