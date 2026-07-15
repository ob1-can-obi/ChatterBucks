import React from 'react';
import { View, Text } from 'react-native';
import { Button } from '@/components/primitives/Button';

export interface NewMessageButtonProps {
  /** When false, renders null. When true, renders the floating jump-to-newest button. */
  visible: boolean;
  onPress: () => void;
  testID?: string;
}

/**
 * NewMessageButton — floating "jump to newest" button (D-05 scroll behavior).
 *
 * Appears when the user is scrolled up and new messages arrive. Tapping jumps
 * the FlashList to the newest message and hides this button.
 *
 * Position: `absolute bottom-lg self-center` — floats above the FlashList.
 * This component must be rendered in a position:relative container (the chat screen's
 * outer View) so the absolute positioning works correctly.
 *
 * Copy (verbatim UI-SPEC):
 *   "New message ↓" — the ↓ is U+2193 DOWNWARDS ARROW (do NOT substitute with 'v' or another
 *    character).
 *
 * accessibilityLabel: "Jump to newest messages" — screen-reader friendly alternative to the
 * ambiguous U+2193 symbol in "New message ↓".
 */
export function NewMessageButton({ visible, onPress, testID }: NewMessageButtonProps) {
  if (!visible) return null;
  return (
    <View className="absolute bottom-lg self-center" testID={testID}>
      <Button
        variant="primary"
        onPress={onPress}
        accessibilityLabel="Jump to newest messages"
        testID={`${testID}-button`}
      >
        <Text className="text-body text-dominant font-semibold">{'New message ↓'}</Text>
      </Button>
    </View>
  );
}
