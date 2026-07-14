import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { queryKeys } from '@/lib/hooks/queryKeys';
import { buildClaimUrl } from '@/lib/invites';

/**
 * Add a placeholder member — GRP-03, D-13. Two Supabase calls in the mutationFn:
 *   1) INSERT the group_members row (status='placeholder', user_id=null)
 *   2) SELECT the trigger-generated member_claim_links row (on_placeholder_member_created,
 *      Plan 02 migration + RESEARCH.md lines 586-606) to get the token
 *
 * Atomicity of the underlying rows is guaranteed by the Postgres trigger (single transaction
 * on the INSERT); the client's second call only reads the token back. If the read fails, the
 * placeholder + link both already exist in the DB — caller may retry mutate which will INSERT
 * a duplicate placeholder. Threat T-01-06-04 (accepted for Phase 1; noted for Phase 3 refactor
 * to a SECURITY DEFINER create_placeholder_with_link RPC).
 *
 * The RLS INSERT policy on group_members (Plan 02 lines 624-634) enforces:
 *   - caller must be a member of the group
 *   - status must be 'placeholder' and user_id must be NULL
 * So the hook does NOT re-check those — Shared Pattern 2.
 */
export function useAddPlaceholder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { groupId: string; displayName: string }): Promise<{
      memberId: string;
      token: string;
      claimUrl: string;
    }> => {
      const { data: member, error: insErr } = await supabase
        .from('group_members')
        .insert({
          group_id: vars.groupId,
          display_name: vars.displayName,
          status: 'placeholder',
          user_id: null,
        })
        .select('id')
        .single();
      if (insErr) throw insErr;
      if (!member) throw new Error('Insert returned no row');

      const { data: link, error: linkErr } = await supabase
        .from('member_claim_links')
        .select('token')
        .eq('group_member_id', member.id)
        .is('revoked_at', null)
        .is('claimed_at', null)
        .single();
      if (linkErr) throw linkErr;
      if (!link) throw new Error('Claim link not generated (trigger failure)');

      return {
        memberId: member.id,
        token: link.token,
        claimUrl: buildClaimUrl(link.token),
      };
    },
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: queryKeys.groupMembers(vars.groupId) });
      qc.invalidateQueries({ queryKey: queryKeys.groups() }); // member count changes
    },
  });
}
