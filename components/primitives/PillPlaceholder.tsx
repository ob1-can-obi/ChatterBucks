import React from 'react';
import { View, Text } from 'react-native';

export interface PillPlaceholderProps {
  testID?: string;
}

/**
 * PillPlaceholder — the D-20 exact-copy "○ not signed up" pill for placeholder
 * members in the Members view.
 *
 * Source of truth: CONTEXT.md line 179 (D-20) mandates the exact plain-text
 * equivalent to "○ not signed up" in muted color, sitting inline next to the
 * name alongside the initials avatar. This is a fixed-copy primitive — no
 * label prop, no tone prop. Any variation belongs to the generic Pill primitive.
 *
 * Copy: unicode U+25CB (WHITE CIRCLE) + ASCII space + "not signed up".
 * Tone: bg-secondary + text-text-secondary (muted per UI-SPEC.md line 100).
 *
 * accessibilityLabel is descriptive ("Placeholder member, not yet signed up")
 * so screen readers announce the semantics rather than the U+25CB glyph name.
 */

// D-20 exact copy — U+25CB WHITE CIRCLE + space + "not signed up".
// Grep-verified in acceptance criteria; do NOT edit without CONTEXT.md update.
const PLACEHOLDER_COPY = '○ not signed up';

export function PillPlaceholder({ testID }: PillPlaceholderProps) {
  return (
    <View
      testID={testID}
      className="bg-secondary rounded-full px-sm py-xs self-start"
      accessibilityRole="text"
      accessibilityLabel="Placeholder member, not yet signed up"
    >
      <Text className="text-label text-text-secondary">{PLACEHOLDER_COPY}</Text>
    </View>
  );
}
