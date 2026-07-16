import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View, Text } from 'react-native';
import { router } from 'expo-router';
import { Screen } from '@/components/primitives/Screen';
import { Button } from '@/components/primitives/Button';
import { TextInput } from '@/components/primitives/TextInput';
import { LinkText } from '@/components/primitives/LinkText';
import { Toast } from '@/components/primitives/Toast';
import { requestPasswordReset } from '@/lib/auth';
import { emailSchema } from '@/lib/validation/auth';

/**
 * Forgot-password screen — AUTH-03.
 *
 * Anti-enumeration (T-01-07-01): `requestPasswordReset` (from lib/auth.ts, Plan 01-03)
 * silently swallows Supabase 400 responses ("user not found"). This screen shows the
 * exact same success toast (UI-SPEC line 123, verbatim) regardless of whether the
 * email exists. Do NOT branch on the mutation result.
 */
export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | undefined>(undefined);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [toastVisible, setToastVisible] = useState(false);

  async function onSubmit() {
    setSubmitError(null);
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      setEmailError(parsed.error.issues[0]?.message ?? 'Enter a valid email address.');
      return;
    }
    setEmailError(undefined);
    setLoading(true);
    try {
      await requestPasswordReset(parsed.data);
      // UI-SPEC line 123 verbatim (anti-enumeration: same message always)
      setToastVisible(true);
    } catch (err: unknown) {
      // Anti-enumeration is preserved by lib/auth.ts line 69, which silently swallows
      // 400s ("user not found"). 429 IS re-thrown, so it reaches this catch — surface
      // it distinctly so users know to wait, not to check their connection.
      const e = err as { message?: string; status?: number };
      if (e?.status === 429) {
        setSubmitError('Too many attempts. Try again in a bit.');
      } else {
        // UI-SPEC line 258 fallback
        setSubmitError("Can't reach ChatterBucks right now. Check your connection and try again.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen title="Reset your password" showBack>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <View className="px-4 pt-6" style={{ gap: 16 }}>
          {/* UI-SPEC line 121 body copy — verbatim */}
          <Text className="text-body text-text-primary">
            We'll email you a link to set a new password.
          </Text>

          <TextInput
            label="Email"
            value={email}
            onChangeText={setEmail}
            error={emailError}
            keyboardType="email-address"
            autoCapitalize="none"
            testID="forgot-password-email"
          />

          {submitError ? (
            <Text
              className="text-body text-destructive"
              testID="forgot-password-submit-error"
            >
              {submitError}
            </Text>
          ) : null}

          {/* UI-SPEC line 122 CTA — verbatim */}
          <Button
            variant="primary"
            onPress={onSubmit}
            loading={loading}
            testID="forgot-password-submit"
          >
            <Text className="text-body text-dominant font-semibold">Send reset link</Text>
          </Button>

          <View className="items-center pt-4">
            <LinkText onPress={() => router.back()} testID="forgot-password-back">
              Back to sign in
            </LinkText>
          </View>
        </View>
      </KeyboardAvoidingView>

      {toastVisible ? (
        <Toast
          message="Check your email — we sent you a reset link."
          tone="success"
          onDismiss={() => setToastVisible(false)}
          testID="forgot-password-toast"
        />
      ) : null}
    </Screen>
  );
}
