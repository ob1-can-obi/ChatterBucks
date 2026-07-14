import React from 'react';
import { View, Text, TextInput as RNTextInput, type KeyboardTypeOptions } from 'react-native';

export interface TextInputProps {
  label?: string;
  error?: string;
  secureTextEntry?: boolean;
  keyboardType?: KeyboardTypeOptions;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  autoComplete?: React.ComponentProps<typeof RNTextInput>['autoComplete'];
  textContentType?: React.ComponentProps<typeof RNTextInput>['textContentType'];
  testID?: string;
}

/**
 * TextInput — form field per UI-SPEC.md line 317.
 *
 * Threat mitigations closed at the primitive layer:
 *   T-01-04-02 (password plaintext leak): secureTextEntry is passed directly
 *     through to the underlying react-native TextInput, which masks the value
 *     on both native and react-native-web. Consumer screens do NOT implement
 *     per-screen masking — verified by test.
 *   T-01-04-03 (XSS): rendered strings pass through <Text> which is escape-by-
 *     default under react-native-web. NO raw HTML injection primitives anywhere.
 *
 * Visual contract (from UI-SPEC.md):
 *   - Label (text-label 14px) above input if provided (line 60)
 *   - Bottom-border-only style (border-b border-divider); on error border becomes
 *     border-destructive with the error text (text-label text-destructive) below
 *   - text-body (16px) for input text (line 59)
 *
 * Focus ring (UI-SPEC line 95, 2px accent outline, 2px offset) is a browser-focus
 * concern that the consumer applies via `:focus` / focus-visible in a real Metro
 * build; keeping the primitive style-passthrough avoids web/native forking.
 * Auto-focus behavior is a consumer concern (UI-SPEC line 335).
 */
export function TextInput({
  label,
  error,
  secureTextEntry,
  keyboardType,
  value,
  onChangeText,
  placeholder,
  autoCapitalize = 'none',
  autoComplete,
  textContentType,
  testID,
}: TextInputProps) {
  const borderClass = error ? 'border-destructive' : 'border-divider';
  return (
    <View className="mb-md" testID={testID}>
      {label != null ? (
        <Text className="text-label text-text-secondary mb-xs">{label}</Text>
      ) : null}
      <RNTextInput
        testID="text-input-field"
        value={value}
        onChangeText={onChangeText}
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType}
        placeholder={placeholder}
        autoCapitalize={autoCapitalize}
        autoComplete={autoComplete}
        textContentType={textContentType}
        className={`text-body text-text-primary border-b py-sm ${borderClass}`}
      />
      {error != null ? (
        <Text className="text-label text-destructive mt-xs">{error}</Text>
      ) : null}
    </View>
  );
}
