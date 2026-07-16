import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View, Text } from 'react-native';
import { router } from 'expo-router';
import { Screen } from '@/components/primitives/Screen';
import { Button } from '@/components/primitives/Button';
import { TextInput } from '@/components/primitives/TextInput';
import { LinkText } from '@/components/primitives/LinkText';
import { signInWithPassword, signInWithGoogle } from '@/lib/auth';
import { signInFormSchema, type SignInFormValues } from '@/lib/validation/auth';

/**
 * Sign-in screen — AUTH-02 + AUTH-04.
 *
 * D-03: Google secondary is symmetric with sign-up (both surfaces offer Google).
 * Password field NEVER auto-focuses; Email auto-focuses on mount (UI-SPEC line 335).
 */
export default function SignIn() {
  const [values, setValues] = useState<SignInFormValues>({ email: '', password: '' });
  const [errors, setErrors] = useState<Partial<Record<keyof SignInFormValues, string>>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit() {
    setSubmitError(null);
    const parsed = signInFormSchema.safeParse(values);
    if (!parsed.success) {
      const fieldErrors: Partial<Record<keyof SignInFormValues, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof SignInFormValues;
        if (!fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      setErrors(fieldErrors);
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      await signInWithPassword(parsed.data.email, parsed.data.password);
      router.replace('/');
    } catch (err: unknown) {
      const e = err as { message?: string; status?: number };
      const msg = e?.message?.toLowerCase() ?? '';
      if (e?.status === 429) {
        // Rate-limit precedence: shown before 400/401 so repeated wrong-password attempts
        // that trigger Supabase rate-limiting are labeled correctly (user needs to wait,
        // not just try a different password).
        setSubmitError('Too many attempts. Try again in a bit.');
      } else if (e?.status === 400 || e?.status === 401 || msg.includes('invalid')) {
        // UI-SPEC line 249
        setSubmitError(
          "Email or password doesn't match. Try again, or reset your password.",
        );
      } else {
        setSubmitError("Can't reach ChatterBucks right now. Check your connection and try again.");
      }
    } finally {
      setLoading(false);
    }
  }

  async function onGoogle() {
    try {
      await signInWithGoogle();
    } catch {
      setSubmitError("Google sign-in didn't complete. Try again, or use email and password.");
    }
  }

  return (
    <Screen title="Welcome back">
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <View className="px-4 pt-6" style={{ gap: 16 }}>
          <TextInput
            label="Email"
            value={values.email}
            onChangeText={(v) => setValues({ ...values, email: v })}
            error={errors.email}
            keyboardType="email-address"
            autoCapitalize="none"
            testID="sign-in-email"
          />
          <TextInput
            label="Password"
            value={values.password}
            onChangeText={(v) => setValues({ ...values, password: v })}
            error={errors.password}
            secureTextEntry
            testID="sign-in-password"
          />

          {submitError ? (
            <Text className="text-body text-destructive" testID="sign-in-submit-error">
              {submitError}
            </Text>
          ) : null}

          <Button variant="primary" onPress={onSubmit} loading={loading} testID="sign-in-submit">
            <Text className="text-body text-dominant font-semibold">Sign in</Text>
          </Button>

          <View className="items-end">
            <LinkText
              onPress={() => router.push('/(auth)/forgot-password')}
              testID="sign-in-forgot"
            >
              Forgot password?
            </LinkText>
          </View>

          <Button variant="secondary" onPress={onGoogle} testID="sign-in-google">
            <Text className="text-body text-text-primary">Or continue with Google</Text>
          </Button>

          <View className="items-center pt-4">
            <LinkText
              onPress={() => router.replace('/(auth)/sign-up')}
              testID="sign-in-to-sign-up"
            >
              Don't have an account? Sign up
            </LinkText>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}
