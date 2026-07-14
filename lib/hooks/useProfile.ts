import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { queryKeys } from '@/lib/hooks/queryKeys';

/**
 * Current user's public.users profile row — AUTH-05. Fed by Profile screen (01-07) and the
 * header avatar on Groups list (01-08 via useProfile also, so the avatar refreshes when
 * useUpdateProfile mutates).
 *
 * If no session exists, the queryFn throws — the caller's screen should gate on the authStore
 * `hasHydrated` + `session` before rendering to avoid a flash of error state.
 *
 * Note: does NOT contain an app-level `.eq('id', auth.uid())` sanity filter — auth.getUser()
 * returns the current user id, and RLS on public.users scopes SELECT to `id = auth.uid()`.
 * The `.eq('id', user.id)` here is not authorization, it's the query predicate for `.single()`.
 */
export function useProfile() {
  return useQuery({
    queryKey: queryKeys.profile(),
    queryFn: async () => {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      const user = userData.user;
      if (!user) throw new Error('Not signed in');

      const { data, error } = await supabase
        .from('users')
        .select('id, display_name, avatar_url, created_at')
        .eq('id', user.id)
        .single();
      if (error) throw error;
      return data;
    },
  });
}
