import { create } from 'zustand';
import type { Session, User } from '@supabase/supabase-js';

export interface AuthState {
  session: Session | null;
  user: User | null;
  /**
   * Mirrors the D-05 verification flag. True when the current session's user has
   * email_confirmed_at != null (either from email verification OR from an OAuth
   * provider that returns pre-verified email like Google).
   *
   * Consumers (screens) read this to gate the VerifyEmailBanner (D-04).
   * Note: lib/supabase.ts holds its OWN module-scoped `verifiedFlag` for the storage
   * adapter — this store's flag mirrors it for React consumers.
   */
  verifiedFlag: boolean;
  /**
   * True once the initial onAuthStateChange event has fired. Screens that render
   * auth-conditional UI wait on this to avoid a flash of the wrong state.
   */
  hasHydrated: boolean;
}

export interface AuthActions {
  setSession: (session: Session | null) => void;
  setSessionVerified: (v: boolean) => void;
  setHydrated: (h: boolean) => void;
}

/**
 * Client-side auth state. Populated by initAuthStateListener() from lib/auth.ts
 * (called once at app boot from app/_layout.tsx in Plan 06).
 *
 * NEVER mutate outside of initAuthStateListener. This store is the single source of
 * truth for screens — direct calls from screens would race with the auth state listener.
 */
export const useAuthStore = create<AuthState & AuthActions>((set) => ({
  session: null,
  user: null,
  verifiedFlag: false,
  hasHydrated: false,
  setSession: (session) =>
    set({
      session,
      user: session?.user ?? null,
      verifiedFlag: session?.user?.email_confirmed_at != null,
    }),
  setSessionVerified: (verifiedFlag) => set({ verifiedFlag }),
  setHydrated: (hasHydrated) => set({ hasHydrated }),
}));
