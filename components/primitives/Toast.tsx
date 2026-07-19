import React, { useEffect } from 'react';
import { View, Text } from 'react-native';

export type ToastTone = 'default' | 'success' | 'destructive';

export interface ToastProps {
  message: string;
  tone?: ToastTone;
  duration?: number;
  onDismiss: () => void;
  testID?: string;
}

/**
 * Toast — ephemeral confirmation with auto-dismiss per UI-SPEC.md Component
 * Inventory (line 325) and interaction contract (line 333: default 2000ms).
 *
 * Direct consumers (Phase 1):
 *   - "Link copied" after Copy claim link / invite link
 *   - "Coming soon" when a disabled TabBar tab is tapped (D-19 wire-up)
 *   - "Placeholder deleted" after Members-view row delete
 *
 * Auto-dismiss via setTimeout(onDismiss, duration). useEffect cleanup clears
 * the timer on unmount to prevent the T-01-05-03 memory leak / never-dismiss
 * denial of service. Test verifies at exactly `duration` ms the callback fires
 * (jest fake timers).
 *
 * Tone → semantic Tailwind mapping:
 *   default     — bg-secondary + text-text-primary (muted; most confirmations)
 *   success     — bg-success + text-dominant (verified action complete)
 *   destructive — bg-destructive + text-dominant (revert/error confirmation)
 */

function toneBg(tone: ToastTone): string {
  switch (tone) {
    case 'success':
      return 'bg-success';
    case 'destructive':
      return 'bg-destructive';
    default:
      // Use bg-white + border so the default toast is visible above bg-secondary TabBar.
      // Shadow is applied via inline style (see below) for reliable cross-platform rendering.
      return 'bg-white border border-divider shadow-lg';
  }
}

function toneText(tone: ToastTone): string {
  // 'success' and 'destructive' use dominant (white) text for contrast on
  // saturated backgrounds. 'default' uses primary on the muted secondary bg.
  return tone === 'default' ? 'text-text-primary' : 'text-dominant';
}

export function Toast({
  message,
  tone = 'default',
  duration = 2000,
  onDismiss,
  testID,
}: ToastProps) {
  useEffect(() => {
    const id = setTimeout(onDismiss, duration);
    return () => clearTimeout(id);
  }, [duration, onDismiss]);

  return (
    <View
      testID={testID}
      className={`${toneBg(tone)} rounded-md px-md py-sm mx-md self-center`}
      style={
        tone === 'default'
          ? {
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: 0.15,
              shadowRadius: 8,
              elevation: 4,
            }
          : undefined
      }
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
    >
      <Text className={`text-body ${toneText(tone)}`}>{message}</Text>
    </View>
  );
}
