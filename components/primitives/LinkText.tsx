import React from 'react';
import { Pressable, Text } from 'react-native';

export interface LinkTextProps {
  children: React.ReactNode;
  onPress: () => void;
  testID?: string;
  accessibilityLabel?: string;
}

/**
 * LinkText — accent-colored tap-target text per UI-SPEC.md line 316-327 +
 * copywriting rules (UI-SPEC line 93: accent color reserved for hyperlinks).
 *
 * Consumers (UI-SPEC copy):
 *   - `Forgot password?` on Sign-in screen (line 119)
 *   - `Sign in` in `Already have an account? Sign in` (line 117)
 *   - `Already have an account? Sign in` on invited-user preview (line 212)
 *   - `Request new link` on expired-reset-link error (line 251)
 *
 * accessibilityRole='link' (not 'button') — screen reader semantics for
 * inline text hyperlinks matter. min-h-touch (44px) hit area even for
 * inline links per UI-SPEC line 48 touch-target minimum.
 * text-body (16px) size — hyperlinks read at body size per UI-SPEC line 93.
 */
export function LinkText({ children, onPress, testID, accessibilityLabel }: LinkTextProps) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      testID={testID}
      className="min-h-touch justify-center"
    >
      <Text className="text-body text-accent">{children}</Text>
    </Pressable>
  );
}
