import React from 'react';
import { Text } from 'react-native';

export interface HelperTextProps {
  children: React.ReactNode;
  testID?: string;
}

/**
 * HelperText — muted 14px text per UI-SPEC.md Component Inventory.
 *
 * Direct consumers (word-for-word from UI-SPEC.md):
 *   - Form field helper strings (e.g., UI-SPEC line 150: "The currency your
 *     group will settle up in. You can log expenses in other currencies later.")
 *   - D-14 explanatory copy near Copy-claim-link button (UI-SPEC line 193:
 *     "This link lets {Name} sign up and instantly become '{Name}' in this
 *     group. Any expenses added for them will already be theirs.")
 *
 * Uses text-label (14px, per UI-SPEC line 60) and text-text-secondary
 * (60% opacity muted per UI-SPEC line 84) — both semantic Tailwind tokens.
 */
export function HelperText({ children, testID }: HelperTextProps) {
  return (
    <Text className="text-label text-text-secondary" testID={testID}>
      {children}
    </Text>
  );
}
