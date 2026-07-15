import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { queryKeys } from '@/lib/hooks/queryKeys';

/**
 * Accept a reusable group invite — GRP-02, D-09, D-12.
 *
 * Wraps `join_group_via_invite(p_token)`. The RPC is idempotent for existing
 * members (D-12): if the caller is already a member of the group, the RPC
 * returns the group_id WITHOUT inserting a duplicate row. This hook therefore
 * returns `{ groupId }` uniformly regardless of "did we insert" — callers use
 * the returned groupId to `router.replace('/groups/:groupId/chat')`.
 *
 * Returns `null` when the token is invalid or revoked (RPC returns NULL). The
 * mutationFn does NOT throw in that case — instead, callers check
 * `mutation.data` before redirecting. This lets the /join screen render the
 * "invite revoked" empty state without wrapping every consumer in try/catch.
 *
 * Invalidations: on success we invalidate both `queryKeys.groups()` (list
 * gains a new group for the caller) and `queryKeys.groupMembers(groupId)`
 * (roster gains the new member). Consumers already inside the group tab see
 * their membership reflect in real time.
 */
export function useJoinGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { token: string }): Promise<{ groupId: string } | null> => {
      const { data, error } = await supabase.rpc('join_group_via_invite', { p_token: vars.token });
      if (error) throw error;
      if (!data) return null;
      return { groupId: data as string };
    },
    onSuccess: (result) => {
      qc.invalidateQueries({ queryKey: queryKeys.groups() });
      if (result?.groupId) {
        qc.invalidateQueries({ queryKey: queryKeys.groupMembers(result.groupId) });
      }
    },
  });
}
