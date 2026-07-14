import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { queryKeys } from '@/lib/hooks/queryKeys';

/**
 * Groups list — GRP-06. Sort order per D-18 (most-recent-activity first, modeled via updated_at DESC).
 *
 * RLS on public.groups (Plan 02 migration) scopes the SELECT to groups the current auth.uid()
 * is a member of — this hook contains NO app-level user_id filter (Shared Pattern 2, RESEARCH.md
 * lines 425-439). Adding one would create dual authorization that drifts from RLS.
 *
 * The `group_members(count)` embed relies on PostgREST's foreign-key-aware aggregate — returns
 * `[{ count: N }]` per row, which downstream consumers unpack.
 *
 * Errors propagate unchanged for the UI Toast layer to render (contract per <interfaces>).
 */
export function useGroups() {
  return useQuery({
    queryKey: queryKeys.groups(),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('groups')
        .select('id, name, settlement_currency, updated_at, group_members(count)')
        .order('updated_at', { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}
