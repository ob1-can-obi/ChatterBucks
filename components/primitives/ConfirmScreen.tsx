import React from 'react';
import { View, Text, Pressable } from 'react-native';

export interface ConfirmScreenProps {
  heading: string;
  body: string;
  primaryLabel: string;
  secondaryLabel: string;
  onPrimary: () => void;
  onSecondary: () => void;
  testID?: string;
}

/**
 * ConfirmScreen — full-screen destructive confirmation per UI-SPEC.md Component
 * Inventory (line 327) and D-16 (CONTEXT.md line 43-44 + UI-SPEC.md lines 215-221).
 *
 * CRITICAL: This is a FULL-SCREEN component. It is NOT a modal, NOT wrapped in
 * an overlay, and has NO backdrop. The route `/claim/[token]/confirm` renders
 * this directly. The root View is `flex-1` filling the whole screen. This is
 * the T-01-05-02 threat mitigation: an accidental tap can NEVER dismiss to a
 * random screen — the only exits are the explicit primary and secondary CTAs.
 *
 * Destructive tone is ALWAYS used because the D-16 flow (already-signed-in
 * user tapping a claim link) inherits someone else's ledger — a destructive-
 * to-history operation. Primary button is bg-destructive; secondary is a plain
 * accent-text link ("No, cancel").
 *
 * Typography:
 *   heading — text-display (28px semibold per UI-SPEC.md line 63) so the
 *             destructive framing is unmissable
 *   body    — text-body + text-text-secondary for the muted explanatory voice
 *
 * accessibilityRole='alert' + accessibilityLabel=heading — screen readers
 * announce the destructive nature before the user can act (T-01-05-06).
 */

export function ConfirmScreen({
  heading,
  body,
  primaryLabel,
  secondaryLabel,
  onPrimary,
  onSecondary,
  testID,
}: ConfirmScreenProps) {
  return (
    <View
      testID={testID}
      className="flex-1 bg-dominant px-md pt-3xl pb-lg"
      accessibilityRole="alert"
      accessibilityLabel={heading}
    >
      <View className="flex-1 justify-center">
        <Text className="text-display text-text-primary mb-lg">{heading}</Text>
        <Text className="text-body text-text-secondary">{body}</Text>
      </View>
      <View>
        <Pressable
          onPress={onPrimary}
          testID={testID ? `${testID}-primary` : undefined}
          accessibilityRole="button"
          accessibilityLabel={primaryLabel}
          className="min-h-touch bg-destructive rounded-md px-lg justify-center items-center mb-sm"
        >
          <Text className="text-body text-dominant font-semibold">{primaryLabel}</Text>
        </Pressable>
        <Pressable
          onPress={onSecondary}
          testID={testID ? `${testID}-secondary` : undefined}
          accessibilityRole="button"
          accessibilityLabel={secondaryLabel}
          className="min-h-touch justify-center items-center"
        >
          <Text className="text-body text-accent">{secondaryLabel}</Text>
        </Pressable>
      </View>
    </View>
  );
}
