import React from 'react';
import { View, Text } from 'react-native';
import { Avatar } from '@/components/primitives/Avatar';

export interface SenderLabelProps {
  member: { display_name: string; imageUrl?: string | null };
  testID?: string;
}

/**
 * SenderLabel — first-bubble-in-burst avatar + name for other-member messages (D-03).
 *
 * Renders Avatar (size sm, 32px) + display_name at text-label + text-text-secondary.
 * Shown only above the first bubble in each other-member burst.
 * Own messages never show SenderLabel (right-aligned, iMessage convention).
 *
 * Spacing: gap-xs (4px icon-to-text) + mb-xs (4px sender-name-to-bubble) per UI-SPEC.
 */
export function SenderLabel({ member, testID }: SenderLabelProps) {
  return (
    <View testID={testID} className="flex-row items-center gap-xs mb-xs">
      <Avatar
        name={member.display_name}
        imageUrl={member.imageUrl ?? undefined}
        size="sm"
      />
      <Text className="text-label text-text-secondary">{member.display_name}</Text>
    </View>
  );
}
