import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { queryKeys } from '@/lib/hooks/queryKeys';
import { useAuthStore } from '@/lib/stores/authStore';

/**
 * Claim a placeholder identity — GRP-04, D-13. Wraps the claim_placeholder RPC (Plan 02 migration,
 * RESEARCH.md lines 1083-1116). The RPC has the first-come-first-claim guard (Pitfall 5) baked in:
 * if two clients race, only one gets the group_id back; the other gets NULL.
 *
 * On NULL return, throw a user-facing error string that matches UI-SPEC copy — the Toast primitive
 * in Plan 05 renders `error.message` verbatim.
 */
export function useClaimPlaceholder() {
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.user?.id ?? null);
  return useMutation({
    mutationFn: async (token: string): Promise<string> => {
      const { data, error } = await supabase.rpc('claim_placeholder', { p_token: token });
      if (error) throw error;
      if (!data) throw new Error('Link is invalid or already claimed');
      return data as string; // group_id
    },
    onSuccess: (groupId) => {
      qc.invalidateQueries({ queryKey: queryKeys.groups() });
      qc.invalidateQueries({ queryKey: queryKeys.groupMembers(groupId) });
      qc.invalidateQueries({ queryKey: queryKeys.currentGroupMember(groupId, userId) });
    },
  });
}
