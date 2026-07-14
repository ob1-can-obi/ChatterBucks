import React from 'react';
import { View, Text, Pressable, Modal as RNModal } from 'react-native';

export interface SheetProps {
  visible: boolean;
  title: string;
  children: React.ReactNode;
  onDismiss: () => void;
  testID?: string;
}

/**
 * Sheet — bottom-anchored panel per UI-SPEC.md Component Inventory (line 323).
 *
 * Direct consumers:
 *   - Add-member sheet (Plan 01-09 Members view, "Add someone by name")
 *   - Invite sheet (Plan 01-09 Members / Group settings, "Invite to Trip…")
 *
 * Non-destructive by design: backdrop tap DOES dismiss (unlike Modal
 * destructive=true). Sheets in Phase 1 only host non-destructive input flows
 * — any destructive confirmation from within a Sheet should escalate to a
 * Modal (destructive) or route to the ConfirmScreen full-screen surface.
 *
 * Inner Pressable no-op onPress swallows taps on the panel so pressing the
 * content doesn't reach the backdrop.
 */

export function Sheet({ visible, title, children, onDismiss, testID }: SheetProps) {
  if (!visible) return null;
  return (
    <RNModal transparent animationType="slide" visible={visible} onRequestClose={onDismiss}>
      <Pressable
        testID={testID ? `${testID}-backdrop` : undefined}
        onPress={onDismiss}
        className="flex-1 bg-black/40 justify-end"
        accessibilityRole="none"
      >
        <Pressable
          onPress={() => {}}
          className="bg-dominant rounded-t-2xl px-md pt-md pb-2xl"
          accessibilityRole="none"
          accessibilityLabel={title}
        >
          <Text className="text-heading text-text-primary mb-md">{title}</Text>
          <View>{children}</View>
        </Pressable>
      </Pressable>
    </RNModal>
  );
}
