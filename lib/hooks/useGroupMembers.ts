import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { queryKeys } from '@/lib/hooks/queryKeys';

/**
 * Members list for one group — GRP-05. Alphabetical sort per D-20 (single flat list with placeholder pill).
 *
 * RLS on public.group_members (Plan 02 migration, RESEARCH.md lines 1161-1169) scopes the SELECT
 * to groups the current auth.uid() belongs to — no app-level filter here.
 *
 * Scoped by group_id (NOT id, NOT user_id). Adding a per-user filter here would break the
 * "peer visibility" contract from D-11 — every member sees every other member of their group.
 */
export function useGroupMembers(groupId: string) {
  return useQuery({
    queryKey: queryKeys.groupMembers(groupId),
    enabled: Boolean(groupId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('group_members')
        .select('id, user_id, display_name, status, claimed_at, created_at')
        .eq('group_id', groupId)
        .order('display_name', { ascending: true });
      if (error) throw error;
      return data;
    },
  });
}
