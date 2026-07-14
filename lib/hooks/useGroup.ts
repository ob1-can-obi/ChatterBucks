import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { queryKeys } from '@/lib/hooks/queryKeys';

/**
 * Single group detail. Fed by group header (01-08) and group settings screen (01-09).
 *
 * `enabled: Boolean(groupId)` prevents an errant fetch during Expo Router transitions where
 * the [id] param may briefly be undefined or empty string.
 *
 * RLS on public.groups scopes the SELECT — no app-level user_id filter (Shared Pattern 2).
 */
export function useGroup(groupId: string) {
  return useQuery({
    queryKey: queryKeys.group(groupId),
    enabled: Boolean(groupId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('groups')
        .select('id, name, settlement_currency, created_by, created_at, updated_at')
        .eq('id', groupId)
        .single();
      if (error) throw error;
      return data;
    },
  });
}
