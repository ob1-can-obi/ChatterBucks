import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View, Text } from 'react-native';
import { router } from 'expo-router';
import { Screen } from '@/components/primitives/Screen';
import { Button } from '@/components/primitives/Button';
import { TextInput } from '@/components/primitives/TextInput';
import { LinkText } from '@/components/primitives/LinkText';
import { signUpWithEmail, signInWithGoogle } from '@/lib/auth';
import { signUpFormSchema, type SignUpFormValues } from '@/lib/validation/auth';

/**
 * Sign-up screen — AUTH-01 + AUTH-04.
 *
 * D-02: single inline form with three fields (Display name, Email, Password).
 * D-03: primary email/password CTA above secondary Google CTA (visual priority).
 *
 * Verbatim UI-SPEC copy strings live in the render tree — do not paraphrase.
 * On successful signup, router.replace('/') triggers app/index.tsx re-render
 * → (authenticated) group per D-01 (post-signup lands on Groups list).
 */
export default function SignUp() {
  const [values, setValues] = useState<SignUpFormValues>({
    display_name: '',
    email: '',
    password: '',
  });
  const [errors, setErrors] = useState<Partial<Record<keyof SignUpFormValues, string>>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit() {
    setSubmitError(null);
    const parsed = signUpFormSchema.safeParse(values);
    if (!parsed.success) {
      const fieldErrors: Partial<Record<keyof SignUpFormValues, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof SignUpFormValues;
        if (!fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      setErrors(fieldErrors);
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      await signUpWithEmail(parsed.data.email, parsed.data.password, parsed.data.display_name);
      // D-01: post-signup lands on Groups list.
      router.replace('/');
    } catch (err: unknown) {
      const e = err as { message?: string; status?: number };
      const msg = e?.message?.toLowerCase() ?? '';
      if (msg.includes('registered') || msg.includes('already') || e?.status === 422) {
        // UI-SPEC line 247
        setSubmitError('That email is already registered. Sign in instead?');
      } else {
        // UI-SPEC line 258
        setSubmitError("Can't reach ChatterBucks right now. Check your connection and try again.");
      }
    } finally {
      setLoading(false);
    }
  }

  async function onGoogle() {
    try {
      await signInWithGoogle();
      // Web: signInWithOAuth triggers a full-page redirect.
      // Native: Supabase opens the browser; the listener in _layout.tsx handles the callback.
    } catch {
      // UI-SPEC line 259
      setSubmitError("Google sign-in didn't complete. Try again, or use email and password.");
    }
  }

  return (
    <Screen title="Create your account">
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <View className="px-4 pt-6" style={{ gap: 16 }}>
          {/* D-02 field order: Display name, Email, Password */}
          <TextInput
            label="Display name"
            value={values.display_name}
            onChangeText={(v) => setValues({ ...values, display_name: v })}
            error={errors.display_name}
            autoCapitalize="sentences"
            testID="sign-up-display-name"
          />
          <TextInput
            label="Email"
            value={values.email}
            onChangeText={(v) => setValues({ ...values, email: v })}
            error={errors.email}
            keyboardType="email-address"
            autoCapitalize="none"
            testID="sign-up-email"
          />
          <TextInput
            label="Password"
            value={values.password}
            onChangeText={(v) => setValues({ ...values, password: v })}
            error={errors.password}
            secureTextEntry
            testID="sign-up-password"
          />

          {submitError ? (
            <Text className="text-body text-destructive" testID="sign-up-submit-error">
              {submitError}
            </Text>
          ) : null}

          {/* D-03: primary CTA first */}
          <Button variant="primary" onPress={onSubmit} loading={loading} testID="sign-up-submit">
            <Text className="text-body text-dominant font-semibold">Sign up</Text>
          </Button>

          {/* D-03: Google secondary below primary — verbatim copy from UI-SPEC line 116 */}
          <Button variant="secondary" onPress={onGoogle} testID="sign-up-google">
            <Text className="text-body text-text-primary">Or continue with Google</Text>
          </Button>

          <View className="items-center pt-4">
            <LinkText
              onPress={() => router.replace('/(auth)/sign-in')}
              testID="sign-up-to-sign-in"
            >
              Already have an account? Sign in
            </LinkText>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}
