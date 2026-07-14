import { Redirect } from 'expo-router';
import { View } from 'react-native';
import { useAuthStore } from '@/lib/stores/authStore';

/**
 * Root redirector.
 *
 * Signed-in  → /(authenticated)   — Groups list (owned by Plan 01-08 at app/(authenticated)/index.tsx)
 * Signed-out → /(auth)/sign-in
 *
 * Pre-hydration state renders an empty <View/> (not a spinner) — the listener
 * in _layout.tsx hydrates on the initial auth event (typically <100ms), and a
 * spinner flash before the destination screen would be visual noise.
 *
 * NOTE: the Groups list at app/(authenticated)/index.tsx resolves to `/` for a
 * signed-in user AFTER this redirector runs — no file overlap because Expo
 * Router treats route-group paths differently than the file-level index.
 */
export default function Index() {
  const hasHydrated = useAuthStore((s) => s.hasHydrated);
  const session = useAuthStore((s) => s.session);

  if (!hasHydrated) {
    return <View style={{ flex: 1 }} testID="index-hydrating" />;
  }

  if (session) return <Redirect href="/(authenticated)" />;
  return <Redirect href="/(auth)/sign-in" />;
}
