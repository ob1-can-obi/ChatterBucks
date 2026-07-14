import React from 'react';
import { View, Text } from 'react-native';

export type PillTone = 'default' | 'muted';

export interface PillProps {
  label: string;
  tone?: PillTone;
  testID?: string;
}

/**
 * Pill — small rounded label per UI-SPEC.md Component Inventory (line 320).
 *
 * Direct consumers:
 *   - Currency chip on Groups list rows (default tone: secondary bg + accent text)
 *   - Generic label / tag surfaces (muted tone: secondary bg + text-text-secondary)
 *
 * See PillPlaceholder for the fixed-copy "○ not signed up" D-20 variant.
 *
 * Tone → semantic Tailwind class mapping (per UI-SPEC.md lines 89-100):
 *   default — bg-secondary + text-accent  — currency chip; primary tag surfaces
 *   muted   — bg-secondary + text-text-secondary — inert / disabled / neutral tags
 */

const textColorByTone: Record<PillTone, string> = {
  default: 'text-accent',
  muted: 'text-text-secondary',
};

export function Pill({ label, tone = 'default', testID }: PillProps) {
  return (
    <View
      testID={testID}
      className="bg-secondary rounded-full px-sm py-xs self-start"
      accessibilityRole="text"
    >
      <Text className={`text-label ${textColorByTone[tone]} font-semibold`}>{label}</Text>
    </View>
  );
}
