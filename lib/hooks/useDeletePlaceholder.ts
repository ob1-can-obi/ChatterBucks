import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { queryKeys } from '@/lib/hooks/queryKeys';

/**
 * Delete an unclaimed placeholder — D-17. Feeds Members tap-to-reveal actions (01-09).
 *
 * DEVIATION (Rule 3 auto-fix): Plan 01-06 expected `.from('group_members').delete().eq(...)` —
 * but Plan 02 shipped NO DELETE policy on group_members (line 639: "DELETE handled via
 * delete_placeholder RPC"). The RPC also writes an expense_history audit row BEFORE the
 * DELETE (Pitfall 11), which a raw client-side DELETE would skip. So this hook routes
 * through the RPC — see 01-06-SUMMARY.md.
 *
 * Authorization: the RPC enforces `status = 'placeholder'` AND the caller is a member of
 * the same group. No client-side re-check (Shared Pattern 2).
 */
export function useDeletePlaceholder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { memberId: string; groupId: string }): Promise<void> => {
      const { error } = await supabase.rpc('delete_placeholder', { p_member_id: vars.memberId });
      if (error) throw error;
    },
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: queryKeys.groupMembers(vars.groupId) });
      qc.invalidateQueries({ queryKey: queryKeys.groups() }); // member count changes
    },
  });
}
