import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';

export type ClaimPreview = {
  placeholder_display_name: string;
  group_name: string;
  is_claimed: boolean;
  is_revoked: boolean;
};

/**
 * Public preview for /claim/:token — D-13 pre-signup claim-link landing.
 *
 * Wraps `get_claim_link_preview(p_token)` (SECURITY DEFINER; callable when
 * signed out). Returns the first row (RPC returns TABLE).
 *
 * Cache key: `['claim-preview', token]` — flat, non-nested (same rationale as
 * useJoinPreview — previews live outside `queryKeys.groups()`).
 *
 * `enabled: !!token` prevents the query firing during Expo Router param
 * hydration.
 */
export function useClaimPreview(token: string) {
  return useQuery({
    queryKey: ['claim-preview', token],
    enabled: !!token,
    queryFn: async (): Promise<ClaimPreview | null> => {
      const { data, error } = await supabase.rpc('get_claim_link_preview', { p_token: token });
      if (error) throw error;
      const rows = (data ?? []) as ClaimPreview[];
      return rows[0] ?? null;
    },
  });
}
