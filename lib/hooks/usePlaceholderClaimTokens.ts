import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { queryKeys } from '@/lib/hooks/queryKeys';

/**
 * Active per-placeholder claim tokens for every placeholder member of a group.
 * Returns a map `{ [group_member_id]: token }` so the Members screen can render
 * the shareable claim URL inline when a placeholder row is expanded.
 *
 * NOTE (bridge hook created by Plan 01-09): 01-06's `useGroupMembers` returns
 * only the member columns (id, user_id, display_name, status, claimed_at,
 * created_at) — no join to `member_claim_links`. Rather than refactor the
 * shipped hook (owned by 01-06), this plan adds a companion query keyed
 * alongside groupMembers.
 *
 * RLS on member_claim_links is scoped to the same-group membership rule
 * (Plan 02 migration lines 655-666) — no client-side filter needed.
 *
 * Cache key nests under groupMembers so any invalidation of
 * `queryKeys.groupMembers(groupId)` (add/rename/delete/claim/revoke) also
 * refetches the token map — no separate invalidation glue required.
 */
export function usePlaceholderClaimTokens(groupId: string) {
  return useQuery({
    queryKey: [...queryKeys.groupMembers(groupId), 'claimTokens'] as const,
    enabled: Boolean(groupId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('member_claim_links')
        .select('group_member_id, token, group_members!inner(group_id)')
        .eq('group_members.group_id', groupId)
        .is('revoked_at', null)
        .is('claimed_at', null);
      if (error) throw error;
      const map: Record<string, string> = {};
      for (const row of data ?? []) {
        map[(row as { group_member_id: string }).group_member_id] = (row as { token: string }).token;
      }
      return map;
    },
  });
}
