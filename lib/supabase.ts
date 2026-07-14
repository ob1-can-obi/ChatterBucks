// MUST be first import — Supabase's URL/fetch polyfill for React Native.
// Do not reorder or the client will fail to construct on native.
// (RESEARCH.md line 877; Shared Pattern in PATTERNS.md line 197.)
import 'react-native-url-polyfill/auto';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { Database } from '@/types/database.types';

/**
 * Verification-state-gated storage adapter (D-05, Pattern 2 in RESEARCH.md lines 872-924).
 *
 * - Verified user: session tokens persist in expo-secure-store (native) / localStorage (web)
 *   → user stays signed in across app restart (rolling refresh — Supabase default).
 * - Unverified user: session tokens live in an in-memory Map only
 *   → session dies when the JS runtime dies (app close on native, tab close on web).
 *
 * The flag is set to `true` when onAuthStateChange (see lib/auth.ts:initAuthStateListener)
 * reports a session whose user has `email_confirmed_at != null`. On flag flip, existing
 * memoryStore contents remain; Supabase's session-refresh path will re-write via setItem
 * into the newly-selected backend.
 *
 * Threat T-01-03-02: unverified sessions cannot be stolen from persistent storage because
 * they are never written there.
 */
const memoryStore = new Map<string, string>();
let verifiedFlag = false;

/**
 * Flip the storage adapter between memory (unverified) and SecureStore/localStorage (verified).
 * Called from lib/auth.ts:initAuthStateListener on every auth state change.
 *
 * Threat T-01-03-08: `verifiedFlag` is module-scoped (never exported); mutation is only
 * possible via this setter. Enforced by the TypeScript module system.
 */
export function setSessionVerified(v: boolean): void {
  verifiedFlag = v;
}

/**
 * Read-only accessor for tests. DO NOT use in production code.
 * Underscore prefix + explicit `ForTest` suffix signals internal usage.
 */
export const _getVerifiedFlagForTest = (): boolean => verifiedFlag;

const storage = {
  getItem: async (key: string): Promise<string | null> => {
    if (verifiedFlag) {
      if (Platform.OS === 'web') {
        // eslint-disable-next-line no-restricted-syntax
        return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
      }
      return await SecureStore.getItemAsync(key);
    }
    return memoryStore.get(key) ?? null;
  },
  setItem: async (key: string, value: string): Promise<void> => {
    if (verifiedFlag) {
      if (Platform.OS === 'web') {
        // eslint-disable-next-line no-restricted-syntax
        if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
      } else {
        await SecureStore.setItemAsync(key, value);
      }
      return;
    }
    memoryStore.set(key, value);
  },
  removeItem: async (key: string): Promise<void> => {
    // Always try to clear from both stores on signout — belt-and-suspenders.
    if (Platform.OS === 'web') {
      // eslint-disable-next-line no-restricted-syntax
      if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
    } else {
      await SecureStore.deleteItemAsync(key).catch(() => {});
    }
    memoryStore.delete(key);
  },
};

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  // Log rather than throw at import time — tests run without envs and shouldn't crash the
  // module import. Runtime Supabase calls will surface a clear error.
  // Threat T-01-03-05: DoS from missing envs avoided by warning instead of throwing.
  // eslint-disable-next-line no-console
  console.warn(
    '[lib/supabase] EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_ANON_KEY is not set — Supabase calls will fail. Copy .env.example → .env and fill values.',
  );
}

/**
 * Singleton Supabase client — the ONLY createClient call in the app.
 *
 * Anti-pattern (RESEARCH.md line 219, threat T-01-03-03): calling createClient a second
 * time anywhere else in the codebase. Every module must `import { supabase } from '@/lib/supabase'`.
 *
 * Configuration:
 *   - storage: conditional adapter above (D-05)
 *   - autoRefreshToken: true — rolling refresh keeps verified users signed in effectively forever
 *   - persistSession: true — the storage adapter decides *where* to persist
 *   - detectSessionInUrl: web only — Pitfall 6 (OAuth on web writes tokens to URL fragment)
 *   - flowType: 'pkce' — ASVS V6 (RESEARCH.md line 921); threat T-01-03-04
 */
export const supabase: SupabaseClient<Database> = createClient<Database>(
  SUPABASE_URL ?? 'http://localhost:54321',
  SUPABASE_ANON_KEY ?? 'no-key-set',
  {
    auth: {
      storage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: Platform.OS === 'web',
      flowType: 'pkce',
    },
  },
);
