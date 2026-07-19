import React from 'react';
import { View, Text } from 'react-native';

export interface TombstoneBubbleProps {
  isOwn: boolean;
  testID?: string;
}

/**
 * TombstoneBubble — deleted-message placeholder (D-13, D-21).
 *
 * Renders verbatim UI-SPEC copy (D-21):
 *   isOwn=true  → own-deletion string
 *   isOwn=false → other-deletion string
 *
 * No touch target — tombstones are purely visual (D-21).
 * Italic text per UI-SPEC Phase 2 typography rules (sole exception to Phase 1 no-italics rule).
 */
export function TombstoneBubble({ isOwn, testID }: TombstoneBubbleProps) {
  const copy = isOwn ? 'You deleted this message.' : 'This message was deleted.';

  return (
    <View className={isOwn ? 'w-full items-end' : 'w-full items-start'}>
      <View
        testID={testID}
        className="bg-secondary rounded-xl px-sm py-sm max-w-[72%]"
      >
        <Text className="text-body text-text-secondary italic">{copy}</Text>
      </View>
    </View>
  );
}
