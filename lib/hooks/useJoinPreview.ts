import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';

export type JoinPreview = {
  group_name: string;
  inviter_display_name: string;
  is_revoked: boolean;
};

/**
 * Public preview for /join/:token — D-07 pre-signup invited-user landing.
 *
 * Wraps `get_group_invite_preview(p_token)` (SECURITY DEFINER; callable when
 * signed out). Returns the first row (RPC returns TABLE) so consumers get
 * `{ group_name, inviter_display_name, is_revoked } | null` directly.
 *
 * Cache key: `['join-preview', token]` — flat, non-nested since these previews
 * live outside the `queryKeys.groups()` tree (they're read by unauthenticated
 * visitors before any group scope exists).
 *
 * `enabled: !!token` prevents the query firing during route param hydration
 * (Expo Router briefly resolves the param as undefined on first render).
 */
export function useJoinPreview(token: string) {
  return useQuery({
    queryKey: ['join-preview', token],
    enabled: !!token,
    queryFn: async (): Promise<JoinPreview | null> => {
      const { data, error } = await supabase.rpc('get_group_invite_preview', { p_token: token });
      if (error) throw error;
      const rows = (data ?? []) as JoinPreview[];
      return rows[0] ?? null;
    },
  });
}
