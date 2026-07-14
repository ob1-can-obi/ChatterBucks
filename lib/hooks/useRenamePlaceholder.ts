import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { queryKeys } from '@/lib/hooks/queryKeys';
import { placeholderNameSchema } from '@/lib/validation/group';

/**
 * Rename an unclaimed placeholder — D-17. Feeds Members tap-to-reveal actions (01-09).
 *
 * DEVIATION (Rule 3 auto-fix): Plan 01-06 expected `.from('group_members').update(...)` —
 * but Plan 02 shipped NO UPDATE policy on group_members (line 636-637: "UPDATE handled via
 * SECURITY DEFINER RPCs... to prevent bypassing the audit-trail RPCs"). The rename_placeholder
 * RPC writes an expense_history audit row (old_name → new_name) that a raw client-side UPDATE
 * would skip. So this hook routes through the RPC — see 01-06-SUMMARY.md.
 *
 * Client-side validation via placeholderNameSchema (from Plan 03) — throws if the new name
 * is empty or too long. The Toast primitive (Plan 05) will render the zod error message
 * (which matches UI-SPEC error copy line 254 verbatim). Validation runs BEFORE the network
 * call so a bad input never generates a wasted round-trip.
 *
 * Authorization: the RPC enforces `status = 'placeholder'` AND caller-is-member. No client-side
 * re-check (Shared Pattern 2).
 */
export function useRenamePlaceholder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: {
      memberId: string;
      groupId: string;
      displayName: string;
    }): Promise<void> => {
      // Validation FIRST — throws before any network I/O on invalid input.
      const validated = placeholderNameSchema.parse(vars.displayName);

      const { error } = await supabase.rpc('rename_placeholder', {
        p_member_id: vars.memberId,
        p_new_name: validated,
      });
      if (error) throw error;
    },
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: queryKeys.groupMembers(vars.groupId) });
    },
  });
}
