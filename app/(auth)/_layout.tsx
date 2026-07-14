import { Redirect, Slot, usePathname } from 'expo-router';
import { useAuthStore } from '@/lib/stores/authStore';

/**
 * (auth) route group — reverse auth guard (Shared Pattern 1, PATTERNS.md line 369).
 *
 * If a session exists, redirect signed-in users away from sign-up/sign-in EXCEPT
 * for /reset-password: Supabase Auth auto-creates a session when the reset link's
 * token is consumed, and the reset-password screen must be reachable to complete
 * the D-06 flow. Any other (auth)/* route with a session is redirected to `/`.
 *
 * Do NOT guard until the store is hydrated (avoids a redirect flash).
 */
export default function AuthLayout() {
  const hasHydrated = useAuthStore((s) => s.hasHydrated);
  const session = useAuthStore((s) => s.session);
  const pathname = usePathname();

  if (!hasHydrated) return <Slot />;

  const isResetPassword = pathname.endsWith('/reset-password');
  if (session && !isResetPassword) {
    return <Redirect href="/" />;
  }
  return <Slot />;
}
