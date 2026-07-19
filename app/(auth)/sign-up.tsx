import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, View, Text } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Screen } from '@/components/primitives/Screen';
import { Button } from '@/components/primitives/Button';
import { TextInput } from '@/components/primitives/TextInput';
import { LinkText } from '@/components/primitives/LinkText';
import { Toast } from '@/components/primitives/Toast';
import { signUpWithEmail, signInWithGoogle } from '@/lib/auth';
import { signUpFormSchema, type SignUpFormValues } from '@/lib/validation/auth';
import { useClaimPlaceholder } from '@/lib/hooks/useClaimPlaceholder';
import { useAuthStore } from '@/lib/stores/authStore';

/**
 * Sign-up screen — AUTH-01 + AUTH-04.
 *
 * D-02: single inline form with three fields (Display name, Email, Password).
 * D-03: primary email/password CTA above secondary Google CTA (visual priority).
 *
 * Verbatim UI-SPEC copy strings live in the render tree — do not paraphrase.
 *
 * D-13 handoff (Divergence IV fix):
 *   `/claim/[token]` routes signed-out visitors here with
 *   `?claimToken=<T>&displayName=<N>` query params. When both are present:
 *     - displayName pre-fills the D-02 display-name input (visionary user
 *       callout — see D-07: "display name pre-filled from placeholder if the
 *       link is a per-placeholder claim link")
 *     - after successful sign-up (session flips null → present), we invoke
 *       useClaimPlaceholder(claimToken) and route to `/groups/{id}/chat` on
 *       success, or to `/` with a Toast on failure (D-15 wrong-hands scenario
 *       — the user isn't stranded on an empty Groups list).
 *
 * On plain sign-up (no claimToken), post-signup lands on `/` per D-01.
 */
export default function SignUp() {
  const params = useLocalSearchParams<{ claimToken?: string; displayName?: string }>();
  const claimToken = typeof params.claimToken === 'string' ? params.claimToken : undefined;
  const prefillDisplayName = typeof params.displayName === 'string' ? params.displayName : '';

  const [values, setValues] = useState<SignUpFormValues>({
    display_name: prefillDisplayName,
    email: '',
    password: '',
  });
  const [errors, setErrors] = useState<Partial<Record<keyof SignUpFormValues, string>>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [claimToast, setClaimToast] = useState<string | null>(null);
  // Session-null post-signup path (email-confirmation required). Separate state
  // from `claimToast` because tones differ (default vs. destructive) and the
  // shipped `sign-up-claim-toast` testID stays stable for the D-13 tests.
  // The two toasts are mutually exclusive at runtime: the claim path requires
  // a session (session=null aborts it), the info path requires no session.
  const [infoToast, setInfoToast] = useState<string | null>(null);

  // Session-transition auto-claim (D-13). The auth-state listener updates
  // `session` after signUpWithEmail resolves; when the session flips from null
  // → present AND a claimToken is in the URL, we fire the claim RPC exactly
  // once. `claimedRef` prevents double-fire across re-renders (StrictMode,
  // fast-refresh, etc.).
  const session = useAuthStore((s) => s.session);
  const claimMutation = useClaimPlaceholder();
  const claimedRef = useRef(false);

  useEffect(() => {
    if (!session) return;
    if (!claimToken) return;
    if (claimedRef.current) return;
    claimedRef.current = true;
    claimMutation.mutate(claimToken, {
      onSuccess: (groupId: string) => {
        router.replace(`/groups/${groupId}/chat`);
      },
      onError: (err: unknown) => {
        const msg = (err as { message?: string })?.message ?? 'Could not claim identity.';
        setClaimToast(msg);
        router.replace('/');
      },
    });
    // claimMutation reference is stable across renders (react-query returns
    // a new object per render but its .mutate identity is what we invoke);
    // gating on session + claimToken + claimedRef is sufficient.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, claimToken]);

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
      const result = await signUpWithEmail(parsed.data.email, parsed.data.password, parsed.data.display_name);
      // Three-way dispatch on (session, claimToken):
      //
      // 1. session present AND no claimToken → D-01 landing on Groups list.
      // 2. session present AND claimToken → defer to the session-transition
      //    effect above; it fires the claim RPC and routes to /groups/{id}/chat
      //    on success, or falls through to '/' with a Toast on failure.
      // 3. session null (Supabase email-confirmation-required response) — for
      //    BOTH plain sign-up and claim-link sign-up:
      //    → show info Toast so the user knows to check their email, then
      //      route to sign-in. When a claimToken is present, carry it forward
      //      as a query param so the claim flow can resume after the user
      //      confirms their email and signs in.
      if (result?.session) {
        if (!claimToken) {
          router.replace('/');
        }
        // claimToken case with live session: handled by useEffect above.
      } else {
        // session null — email confirmation required.
        setInfoToast('Check your email — we sent you a confirmation link, then sign in.');
        if (claimToken) {
          router.replace({ pathname: '/(auth)/sign-in', params: { claimToken } });
        } else {
          router.replace('/(auth)/sign-in');
        }
      }
    } catch (err: unknown) {
      const e = err as { message?: string; status?: number };
      const msg = e?.message?.toLowerCase() ?? '';
      if (e?.status === 429) {
        // Rate-limit precedence over already-registered — Supabase throttles repeated
        // signup attempts before returning a semantic 422.
        setSubmitError('Too many attempts. Try again in a bit.');
      } else if (msg.includes('registered') || msg.includes('already') || e?.status === 422) {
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

      {claimToast ? (
        <Toast
          message={claimToast}
          tone="destructive"
          duration={3500}
          onDismiss={() => setClaimToast(null)}
          testID="sign-up-claim-toast"
        />
      ) : null}

      {infoToast ? (
        <Toast
          message={infoToast}
          tone="default"
          duration={4000}
          onDismiss={() => setInfoToast(null)}
          testID="sign-up-info-toast"
        />
      ) : null}
    </Screen>
  );
}
