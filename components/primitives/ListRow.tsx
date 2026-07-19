import React, { useState } from 'react';
import { View, Text, Pressable } from 'react-native';

export interface ListRowProps {
  primary: string;
  secondary?: string;
  leadingSlot?: React.ReactNode;
  trailingSlot?: React.ReactNode;
  onPress?: () => void;
  expandable?: boolean;
  expandedContent?: React.ReactNode;
  testID?: string;
}

/**
 * ListRow — 56px-min-height list row per UI-SPEC.md Component Inventory (line 318)
 * with primary/secondary text + leading/trailing slots, plus a D-20 tap-to-reveal
 * accordion for the Members view.
 *
 * D-20 behavior (CONTEXT.md line 179 + UI-SPEC.md lines 173-180):
 *   Tapping a placeholder member row expands contextual actions inline
 *   (Copy claim link, Rename, Delete). Tapping again collapses. This is a
 *   single-flat-list convention — NOT a two-section list, NOT a modal.
 *
 * Behavior selection:
 *   - expandable=true  → tap toggles internal expanded state; onPress (if given)
 *                        also fires. `accessibilityState.expanded` reflects state.
 *   - expandable=false → tap only fires onPress; expandedContent is never rendered.
 *   - onPress omitted + expandable=false → renders as a static View (no Pressable).
 *
 * Row height: min-h-row (56px per UI-SPEC.md line 50). Content row uses
 * flex-row items-center for standard leading/text/trailing layout.
 *
 * Divider: bg-dominant surface with a bottom border-b border-divider so
 * stacked rows in a list get the iOS-style hairline separator for free.
 */

export function ListRow({
  primary,
  secondary,
  leadingSlot,
  trailingSlot,
  onPress,
  expandable = false,
  expandedContent,
  testID,
}: ListRowProps) {
  const [expanded, setExpanded] = useState(false);

  const isInteractive = expandable || onPress != null;

  const handlePress = () => {
    if (expandable) {
      setExpanded((prev) => !prev);
    }
    onPress?.();
  };

  const rowClass = 'min-h-row flex-row items-center px-md py-sm active:bg-secondary';

  const contentRow = isInteractive ? (
    <Pressable
      testID={testID}
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={primary}
      accessibilityState={expandable ? { expanded } : undefined}
      className={rowClass}
    >
      {leadingSlot ? <View className="mr-md">{leadingSlot}</View> : null}
      <View className="flex-1">
        <Text className="text-body text-text-primary">{primary}</Text>
        {secondary ? (
          <Text className="text-label text-text-secondary mt-xs">{secondary}</Text>
        ) : null}
      </View>
      {trailingSlot ? <View className="ml-md">{trailingSlot}</View> : null}
    </Pressable>
  ) : (
    <View testID={testID} className={rowClass} accessibilityRole="text">
      {leadingSlot ? <View className="mr-md">{leadingSlot}</View> : null}
      <View className="flex-1">
        <Text className="text-body text-text-primary">{primary}</Text>
        {secondary ? (
          <Text className="text-label text-text-secondary mt-xs">{secondary}</Text>
        ) : null}
      </View>
      {trailingSlot ? <View className="ml-md">{trailingSlot}</View> : null}
    </View>
  );

  return (
    <View className="bg-dominant border-b border-divider">
      {contentRow}
      {expandable && expanded && expandedContent ? (
        <View className="px-md pb-md">{expandedContent}</View>
      ) : null}
    </View>
  );
}
