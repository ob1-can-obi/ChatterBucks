import type { QueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/lib/stores/authStore';
import { getRedirectUrl } from '@/lib/redirect-url';

/**
 * AUTH-01 + AUTH-05: Sign up with email/password + display name (D-02).
 *
 * Display name is written to auth.users.raw_user_meta_data.display_name;
 * the on_auth_user_created trigger (Plan 02) reads it and inserts public.users
 * with the display name. Anti-pattern: setting display_name in a follow-up client
 * mutation — the trigger is the single source of truth for profile bootstrap.
 */
export async function signUpWithEmail(email: string, password: string, displayName: string) {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { display_name: displayName },
      emailRedirectTo: getRedirectUrl('/'),
    },
  });
  if (error) throw error;
  return data;
}

/**
 * AUTH-02: Sign in with email/password.
 */
export async function signInWithPassword(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

/**
 * AUTH-04: Google OAuth via PKCE flow.
 *
 * queryParams from RESEARCH.md line 959: `access_type: 'offline'` requests a
 * refresh token; `prompt: 'consent'` forces the consent screen so the refresh
 * token is actually returned (Google's default omits it on subsequent grants).
 */
export async function signInWithGoogle() {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: getRedirectUrl('/'),
      queryParams: { access_type: 'offline', prompt: 'consent' },
    },
  });
  if (error) throw error;
  return data;
}

/**
 * AUTH-03: Request password reset email.
 *
 * Anti-enumeration (Pitfall 7 + UI-SPEC error line 250; threat T-01-03-01):
 * silently swallow 400 errors ("user not found") so the caller cannot distinguish
 * registered vs. unknown emails. Only re-throw non-400 errors — those are real
 * infrastructure failures the UI should surface.
 *
 * The UI (Plan 06 forgot-password screen) shows the same success toast regardless
 * of Supabase's response.
 */
export async function requestPasswordReset(email: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: getRedirectUrl('/reset-password'),
  });
  if (error && error.status !== 400) throw error;
  // 400 → user does not exist; return silently per anti-enumeration
}

/**
 * AUTH-03 completion: Called from /reset-password screen after user submits new password.
 *
 * Supabase Auth has already auto-consumed the URL token and created a session at
 * screen mount (see Plan 06 reset-password screen + Pitfall 7). After this call
 * succeeds, the user is signed in via that session — Plan 06 screen redirects
 * to Groups list per D-06.
 */
export async function updatePassword(newPassword: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw error;
}

/**
 * Sign out. Clears session tokens from the storage adapter (SecureStore on native,
 * localStorage on web — see lib/supabase.ts storage.removeItem).
 */
export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

/**
 * Wire the onAuthStateChange listener that keeps authStore in sync with Supabase Auth.
 *
 * Call ONCE from app/_layout.tsx (Plan 06). Returns an unsubscribe function for
 * cleanup on unmount (although in practice the root layout never unmounts).
 *
 * Behavior:
 *   - Every auth event (SIGNED_IN, SIGNED_OUT, TOKEN_REFRESHED, USER_UPDATED)
 *     updates authStore.session (which also derives user + verifiedFlag mirror).
 *   - Marks store as hydrated so screens can render auth-conditional UI without flash.
 *   - On SIGNED_OUT: calls queryClient.clear() to wipe all cached data
 *     (bug fix: chat-gray-after-member-join). The QueryClient is a module-scope singleton
 *     in app/_layout.tsx. Without this flush, cached data from the previous user (e.g.,
 *     currentGroupMember returning 'gm-userA') persists into the next user's session.
 *     If staleTime has not elapsed, the next user sees stale data and their own messages
 *     render as "other." queryClient.clear() on SIGNED_OUT ensures a clean slate.
 *
 * @param queryClient - The singleton QueryClient from app/_layout.tsx. Passed in rather
 *   than imported directly to avoid a circular module dependency and to keep this function
 *   unit-testable (the caller controls the QueryClient instance).
 */
export function initAuthStateListener(queryClient: QueryClient): () => void {
  const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
    useAuthStore.getState().setSession(session);
    useAuthStore.getState().setHydrated(true);

    // Flush all cached query data on sign-out so the next user always starts
    // with a clean cache. This prevents cross-user cache contamination where
    // stale data from user A is served to user B during the staleTime window.
    if (event === 'SIGNED_OUT') {
      queryClient.clear();
    }
  });
  return () => sub.subscription.unsubscribe();
}
