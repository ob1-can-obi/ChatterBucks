// MUST be first import — Supabase's URL/fetch polyfill for React Native.
// Do not reorder or the client will fail to construct on native.
// (RESEARCH.md line 877; Shared Pattern in PATTERNS.md line 197.)
import 'react-native-url-polyfill/auto';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { Database } from '@/types/database.types';

/**
 * Storage adapter: SecureStore on native, localStorage on web.
 *
 * Straight passthrough — no verification-state gating. The prior conditional
 * adapter (D-05) had a write-time-vs-flag-flip race that dropped sessions into
 * an in-process Map that never made it to persistent storage, causing
 * supabase-js to fall back to the anon publishable key on every request.
 */
const storage = {
  getItem: async (key: string): Promise<string | null> => {
    if (Platform.OS === 'web') {
      // eslint-disable-next-line no-restricted-syntax
      return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    }
    return await SecureStore.getItemAsync(key);
  },
  setItem: async (key: string, value: string): Promise<void> => {
    if (Platform.OS === 'web') {
      // eslint-disable-next-line no-restricted-syntax
      if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
      return;
    }
    await SecureStore.setItemAsync(key, value);
  },
  removeItem: async (key: string): Promise<void> => {
    if (Platform.OS === 'web') {
      // eslint-disable-next-line no-restricted-syntax
      if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
      return;
    }
    await SecureStore.deleteItemAsync(key).catch(() => {});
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
 *   - storage: SecureStore on native, localStorage on web
 *   - autoRefreshToken: true — rolling refresh keeps signed-in users signed in effectively forever
 *   - persistSession: true — the storage adapter above persists tokens across restarts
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
