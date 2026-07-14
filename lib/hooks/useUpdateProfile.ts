import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { queryKeys } from '@/lib/hooks/queryKeys';

/**
 * Update the current user's public.users row — AUTH-05. Feeds Profile screen (01-07).
 *
 * Invalidation strategy (see plan 01-06 <interfaces> — narrower option chosen, documented in
 * 01-06-SUMMARY.md rationale):
 *   - queryKeys.profile()                        → Profile screen re-fetches
 *   - [...queryKeys.all, 'groupMembers'] (partial match) → every group's Members list refreshes
 *     to pick up the new display_name / avatar_url
 *
 * TanStack Query prefix-match: passing `[chatterbucks, groupMembers]` as a queryKey invalidates
 * every cached query whose key starts with that prefix — so every
 * `[chatterbucks, groupMembers, <groupId>]` we have cached becomes stale and re-fetches on next
 * mount. Chose this over the broad `queryKeys.all` to avoid invalidating queries that don't
 * display the user's identity (e.g., group settings, invite tokens).
 */
export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: {
      display_name?: string;
      avatar_url?: string | null;
    }): Promise<void> => {
      const { data: userData, error: userErr } = await supabase.auth.getUser();
      if (userErr) throw userErr;
      const user = userData.user;
      if (!user) throw new Error('Not signed in');

      const { error } = await supabase.from('users').update(patch).eq('id', user.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.profile() });
      qc.invalidateQueries({ queryKey: [...queryKeys.all, 'groupMembers'] });
    },
  });
}
