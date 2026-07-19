import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { queryKeys } from '@/lib/hooks/queryKeys';
import { useAuthStore } from '@/lib/stores/authStore';

/**
 * Revoke a claim + regenerate the claim link — D-15 recovery. Wraps the
 * revoke_placeholder_claim RPC (Plan 02 migration, lines 362-403).
 *
 * DEVIATION (Rule 3 auto-fix): Plan 01-06 <interfaces> named this RPC `revoke_claim` with
 * VOID return. Plan 02 shipped it as `revoke_placeholder_claim` (returns TEXT — the new
 * token, so callers who want to immediately reshare a fresh link can). We use the shipped
 * name/signature — see 01-06-SUMMARY.md. The hook itself still returns void (the token is
 * available server-side; callers can re-query the members list to see the fresh link if
 * they need to display it).
 *
 * The three-table sequence (revoke link + reset member + insert new link) is one transaction
 * per Shared Pattern 3 — the client MUST call the RPC, never three separate mutations.
 */
export function useRevokeClaim() {
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.user?.id ?? null);
  return useMutation({
    mutationFn: async (vars: { memberId: string; groupId: string }): Promise<void> => {
      const { error } = await supabase.rpc('revoke_placeholder_claim', {
        p_member_id: vars.memberId,
      });
      if (error) throw error;
    },
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: queryKeys.groupMembers(vars.groupId) });
      qc.invalidateQueries({ queryKey: queryKeys.currentGroupMember(vars.groupId, userId) });
    },
  });
}
