import React from 'react';
import { Pressable, ActivityIndicator, View } from 'react-native';

export type ButtonVariant = 'primary' | 'secondary' | 'destructive' | 'text';

export interface ButtonProps {
  variant?: ButtonVariant;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  children: React.ReactNode;
  testID?: string;
  accessibilityLabel?: string;
}

/**
 * Button — primary/secondary/destructive/text variants per UI-SPEC.md line 316.
 *
 * Threat mitigations closed at the primitive layer (see 01-04-PLAN.md threat_model):
 *   T-01-04-01 (auth-form double-submit): the `blocked` guard prevents onPress
 *     from firing when disabled OR loading. Consumer screens (Plan 01-07 sign-up,
 *     sign-in, reset-password) do NOT need per-form debouncing — that logic lives
 *     here, verified by test.
 *
 * Variant color mapping (from UI-SPEC.md Color section lines 89-95):
 *   primary     — bg-accent (#007AFF)     — sign-up, sign-in, create-group, invite CTAs
 *   secondary   — bg-secondary (#F2F2F7)  — Cancel buttons with fill
 *   destructive — bg-destructive (#FF3B30) — claim-confirm, revoke, delete
 *   text        — no fill                 — plain-text Cancel per UI-SPEC line 152
 *
 * Accent styling for hyperlink text (Forgot password?, Sign in) belongs to
 * LinkText, not to Button variant='text'.
 */

const fillByVariant: Record<ButtonVariant, string> = {
  primary: 'bg-accent',
  secondary: 'bg-secondary',
  destructive: 'bg-destructive',
  text: '',
};

const spinnerColorByVariant: Record<ButtonVariant, string> = {
  primary: '#FFFFFF',
  secondary: '#000000',
  destructive: '#FFFFFF',
  text: '#007AFF',
};

export function Button({
  variant = 'primary',
  onPress,
  loading = false,
  disabled = false,
  children,
  testID,
  accessibilityLabel,
}: ButtonProps) {
  const blocked = disabled || loading;
  const handlePress = () => {
    if (blocked) return;
    onPress();
  };
  const className = [
    'min-h-touch items-center justify-center rounded-md px-md',
    fillByVariant[variant],
    disabled ? 'opacity-50' : 'active:opacity-80',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: blocked, busy: loading }}
      onPress={handlePress}
      className={className}
      testID={testID}
    >
      {loading ? (
        <ActivityIndicator
          color={spinnerColorByVariant[variant]}
          testID="button-loading-indicator"
        />
      ) : (
        <View className="flex-row items-center justify-center">{children}</View>
      )}
    </Pressable>
  );
}
