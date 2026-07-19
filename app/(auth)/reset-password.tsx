import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, View, Text, ActivityIndicator } from 'react-native';
import { router } from 'expo-router';
import { Screen } from '@/components/primitives/Screen';
import { Button } from '@/components/primitives/Button';
import { TextInput } from '@/components/primitives/TextInput';
import { supabase } from '@/lib/supabase';
import { updatePassword } from '@/lib/auth';
import { passwordSchema } from '@/lib/validation/auth';

/**
 * Reset-password screen — D-06 universal-link handler.
 *
 * Three-phase state machine (Pitfall 7, RESEARCH.md lines 818-826):
 *   checking  — mount effect calls supabase.auth.getSession()
 *   valid     — session exists (Supabase's detectSessionInUrl auto-consumed the token)
 *   expired   — no session → link has expired or was never valid
 *
 * On successful submit, silently router.replace('/') — NO toast (UI-SPEC line 339).
 * The fact that the user lands on the Groups list signed in IS the confirmation.
 */
type Phase = 'checking' | 'valid' | 'expired';

export default function ResetPassword() {
  const [phase, setPhase] = useState<Phase>('checking');
  const [password, setPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | undefined>(undefined);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (cancelled) return;
      setPhase(data.session ? 'valid' : 'expired');
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function onSubmit() {
    setSubmitError(null);
    const parsed = passwordSchema.safeParse(password);
    if (!parsed.success) {
      setPasswordError(
        parsed.error.issues[0]?.message ?? 'Password needs at least 8 characters.',
      );
      return;
    }
    setPasswordError(undefined);
    setLoading(true);
    try {
      await updatePassword(parsed.data);
      // D-06 + UI-SPEC line 339: NO toast. Silent redirect.
      router.replace('/');
    } catch (err: unknown) {
      const e = err as { message?: string; status?: number };
      if (e?.status === 429) {
        setSubmitError('Too many attempts. Try again in a bit.');
      } else {
        setSubmitError(
          e?.message ??
            "Can't reach ChatterBucks right now. Check your connection and try again.",
        );
      }
    } finally {
      setLoading(false);
    }
  }

  if (phase === 'checking') {
    return (
      <Screen title="Set a new password">
        <View
          className="flex-1 items-center justify-center"
          testID="reset-password-checking"
        >
          <ActivityIndicator color="#007AFF" /> {/* theme.colors.accent */}
        </View>
      </Screen>
    );
  }

  if (phase === 'expired') {
    return (
      <Screen title="Set a new password">
        <View className="px-md pt-xl gap-md" testID="reset-password-expired">
          {/* UI-SPEC line 251 verbatim */}
          <Text className="text-body text-text-primary">
            This reset link has expired. Request a new one.
          </Text>
          <Button
            variant="primary"
            onPress={() => router.replace('/(auth)/forgot-password')}
            testID="reset-password-request-new"
          >
            <Text className="text-body text-dominant font-semibold">Request new link</Text>
          </Button>
        </View>
      </Screen>
    );
  }

  return (
    <Screen title="Set a new password">
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <View className="px-md pt-lg gap-md">
          <TextInput
            label="New password"
            value={password}
            onChangeText={setPassword}
            error={passwordError}
            secureTextEntry
            testID="reset-password-input"
          />

          {submitError ? (
            <Text
              className="text-body text-destructive"
              testID="reset-password-submit-error"
            >
              {submitError}
            </Text>
          ) : null}

          {/* UI-SPEC line 125 CTA — verbatim */}
          <Button
            variant="primary"
            onPress={onSubmit}
            loading={loading}
            testID="reset-password-submit"
          >
            <Text className="text-body text-dominant font-semibold">Save password</Text>
          </Button>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}
