import '../global.css';

import { useEffect } from 'react';
import { Platform } from 'react-native';
import { Slot } from 'expo-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { supabase } from '@/lib/supabase';
import { initAuthStateListener } from '@/lib/auth';

/**
 * Root layout.
 *
 * Responsibilities:
 *   0. Import `../global.css` at the very top so Metro/NativeWind emits the compiled
 *      Tailwind stylesheet into the web bundle. Without this side-effect import, `className`
 *      values resolve to zero CSS on the web target (native is unaffected because
 *      NativeWind's Babel transform + `react-native-css-interop` inject styles at runtime).
 *   1. Provider stack — QueryClientProvider (server state) wraps every route.
 *   2. Auth-state listener bootstrap — initAuthStateListener() is called ONCE at mount.
 *      The listener writes to authStore + toggles the D-05 storage flag; without it,
 *      no screen would ever see a hydrated auth state.
 *   3. Pitfall 6 mitigation (RESEARCH.md lines 808-816) — on web, explicitly call
 *      supabase.auth.getSession() at mount so Supabase's `detectSessionInUrl`
 *      parses the OAuth callback fragment / password-reset code from the URL.
 *
 * The QueryClient is instantiated at module scope (not inside the component)
 * so hot-reload does not orphan the cache across renders.
 */

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000, // 1min — reasonable for chat-adjacent CRUD
      gcTime: 5 * 60_000, // 5min
      refetchOnWindowFocus: Platform.OS === 'web',
      retry: 1,
    },
  },
});

export default function RootLayout() {
  useEffect(() => {
    // initAuthStateListener returns an unsubscribe fn.
    // Preserve it as the effect cleanup so dev fast-refresh doesn't leak listeners.
    const unsubscribe = initAuthStateListener();

    if (Platform.OS === 'web') {
      // Pitfall 6: web-only getSession() at mount to trigger URL-fragment parse.
      void supabase.auth.getSession();
    }

    return unsubscribe;
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <Slot />
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
