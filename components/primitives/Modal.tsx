import React from 'react';
import { View, Text, Pressable, Modal as RNModal } from 'react-native';

export type ModalTone = 'default' | 'destructive';

export interface ModalProps {
  visible: boolean;
  title: string;
  body: string;
  primaryLabel: string;
  primaryTone?: ModalTone;
  onConfirm: () => void;
  onCancel: () => void;
  destructive?: boolean;
  testID?: string;
}

/**
 * Modal — inline confirmation modal per UI-SPEC.md Component Inventory (line 322)
 * with destructive-safety backdrop handling per this plan's threat model
 * (T-01-05-01).
 *
 * Backdrop-tap behavior:
 *   - destructive=false (default): tapping the backdrop fires onCancel (standard
 *     iOS-style dismissible modal for non-destructive prompts).
 *   - destructive=true: tapping the backdrop is a no-op. Only explicit primary
 *     or secondary CTA taps close the modal. Consumer plans (01-08 revoke-invite,
 *     01-09 unlink-claim / delete-placeholder) MUST pass destructive to prevent
 *     an accidental backdrop-tap from ambiguously "cancelling" a dangerous op.
 *
 * primaryTone controls only the visual color of the primary CTA:
 *   - default → bg-accent (blue) — used for confirm-safe-action modals
 *   - destructive → bg-destructive (red) — used for revoke/delete confirmations
 *
 * Inner card is a Pressable with a no-op onPress solely to swallow bubble taps
 * so a stray press on the modal body doesn't reach the backdrop and dismiss.
 */

export function Modal({
  visible,
  title,
  body,
  primaryLabel,
  primaryTone = 'default',
  onConfirm,
  onCancel,
  destructive = false,
  testID,
}: ModalProps) {
  if (!visible) return null;

  const handleBackdropPress = () => {
    // Destructive modals require explicit yes/no (T-01-05-01). Backdrop is inert.
    if (destructive) return;
    onCancel();
  };

  const primaryBg = primaryTone === 'destructive' ? 'bg-destructive' : 'bg-accent';

  return (
    <RNModal transparent animationType="fade" visible={visible} onRequestClose={onCancel}>
      <Pressable
        testID={testID ? `${testID}-backdrop` : undefined}
        onPress={handleBackdropPress}
        className="flex-1 bg-black/40 items-center justify-center px-md"
        accessibilityRole="none"
      >
        <Pressable
          // Swallow taps on the card so pressing the body doesn't reach the backdrop.
          onPress={() => {}}
          testID={testID ? `${testID}-card` : undefined}
          className="bg-dominant rounded-xl w-full max-w-md p-lg"
          accessibilityRole="alert"
          accessibilityLabel={title}
        >
          <Text className="text-heading text-text-primary mb-sm">{title}</Text>
          <Text className="text-body text-text-secondary mb-lg">{body}</Text>
          <View className="flex-row justify-end">
            <Pressable
              onPress={onCancel}
              testID={testID ? `${testID}-cancel` : undefined}
              accessibilityRole="button"
              accessibilityLabel="Cancel"
              className="min-h-touch px-md justify-center items-center mr-sm"
            >
              <Text className="text-body text-accent">Cancel</Text>
            </Pressable>
            <Pressable
              onPress={onConfirm}
              testID={testID ? `${testID}-primary` : undefined}
              accessibilityRole="button"
              accessibilityLabel={primaryLabel}
              className={`min-h-touch ${primaryBg} rounded-md px-lg justify-center items-center`}
            >
              <Text className="text-body text-dominant font-semibold">{primaryLabel}</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </RNModal>
  );
}
