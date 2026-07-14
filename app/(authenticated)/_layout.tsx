import { View, Text, Pressable } from 'react-native';
import { Redirect, Slot } from 'expo-router';
import { Banner } from '@/components/primitives/Banner';
import { useAuthStore } from '@/lib/stores/authStore';
import { useUIStore } from '@/lib/stores/uiStore';
import { supabase } from '@/lib/supabase';

/**
 * (authenticated) route group — every child screen requires a signed-in session.
 *
 * Guards (Shared Pattern 1):
 *   pre-hydration → blank View (no flash of sign-in for a signed-in user on hard refresh)
 *   no session    → redirect to /sign-in
 *
 * D-04 verify-email banner:
 *   Shown app-wide inside (authenticated) when user.email_confirmed_at == null.
 *   Dismissible per session via useUIStore.dismissVerifyBanner (uiStore is ephemeral
 *   in-memory only, so the banner re-appears on every fresh load until the user
 *   actually verifies).
 *   Verbatim UI-SPEC line 127 copy: "Verify your email to keep your account signed in. Resend link"
 *   "Resend link" is a tappable affordance that calls supabase.auth.resend.
 */
export default function AuthenticatedLayout() {
  const hasHydrated = useAuthStore((s) => s.hasHydrated);
  const session = useAuthStore((s) => s.session);
  const user = useAuthStore((s) => s.user);
  const verifyBannerDismissed = useUIStore((s) => s.verifyBannerDismissed);
  const dismissVerifyBanner = useUIStore((s) => s.dismissVerifyBanner);

  if (!hasHydrated) {
    return <View style={{ flex: 1 }} testID="authenticated-hydrating" />;
  }
  if (!session) {
    return <Redirect href="/(auth)/sign-in" />;
  }

  const needsVerification = user?.email_confirmed_at == null;
  const showBanner = needsVerification && !verifyBannerDismissed;

  async function onResend() {
    if (!user?.email) return;
    try {
      await supabase.auth.resend({ type: 'signup', email: user.email });
      // No user-facing confirmation — banner disappears when email_confirmed_at flips
      // (via the auth-state listener).
    } catch {
      // Silently swallow (anti-enumeration adjacent; T-01-07-06 accepted DoS).
    }
  }

  return (
    <View style={{ flex: 1 }}>
      {showBanner ? (
        <Banner
          tone="warning"
          dismissible
          onDismiss={dismissVerifyBanner}
          testID="verify-email-banner"
        >
          {/* UI-SPEC line 127 verbatim — full string appears literally in the source. */}
          Verify your email to keep your account signed in. Resend link
        </Banner>
      ) : null}
      {/* Separately rendered inline "Resend link" affordance — tap target below the
          banner text. The Banner primitive renders children inside <Text>, so the
          verbatim string above is unambiguous copy. The tappable is positioned
          adjacent for touch access. */}
      {showBanner ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="Resend verification link"
          onPress={onResend}
          testID="verify-email-resend"
          className="min-h-touch justify-center px-md"
        >
          <Text className="text-label text-accent underline">Resend link</Text>
        </Pressable>
      ) : null}
      <Slot />
    </View>
  );
}
