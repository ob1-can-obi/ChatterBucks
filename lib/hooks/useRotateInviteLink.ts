import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { queryKeys } from '@/lib/hooks/queryKeys';
import { buildInviteUrl } from '@/lib/invites';

/**
 * Rotate the reusable group invite link — GRP-02, D-10. Wraps the rotate_group_invite RPC
 * (Plan 02 migration, lines 405-433). RPC returns the new token; hook builds the shareable URL.
 *
 * DEVIATION (Rule 3 auto-fix): Plan 01-06 <interfaces> named this RPC `rotate_invite_link`.
 * Plan 02 shipped it as `rotate_group_invite`. We use the shipped name — see 01-06-SUMMARY.md.
 */
export function useRotateInviteLink() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (groupId: string): Promise<{ token: string; inviteUrl: string }> => {
      const { data, error } = await supabase.rpc('rotate_group_invite', { p_group_id: groupId });
      if (error) throw error;
      if (!data) throw new Error('rotate_group_invite returned no token');
      const token = data as string;
      return { token, inviteUrl: buildInviteUrl(token) };
    },
    onSuccess: (_data, groupId) => {
      qc.invalidateQueries({ queryKey: queryKeys.group(groupId) });
    },
  });
}
