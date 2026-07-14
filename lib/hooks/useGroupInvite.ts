import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { queryKeys } from '@/lib/hooks/queryKeys';
import { buildInviteUrl } from '@/lib/invites';

/**
 * Reusable group invite link — GRP-02, D-09/D-10. Fetches the currently-active
 * `public.group_invites` row for a group (there is at most one active per group
 * per the `group_invites_active_per_group_idx` partial-unique index in Plan 02).
 *
 * The row is created automatically by `create_group_with_creator` RPC (Plan 02
 * migration lines 318-319) and rotated by `rotate_group_invite` RPC — this hook
 * only reads.
 *
 * NOTE (bridge hook created by Plan 01-09): the Plan 01-06 <interfaces> block
 * described a `useGroupInviteLink` under `useInvites.ts`, but 01-06 shipped
 * without it. Adding as a Rule 3 blocking fix so 01-09 can render the shareable
 * `${appOrigin()}/join/${token}` URL in the Members Add-member sheet and in the
 * Settings screen.
 *
 * RLS: SELECT on group_invites is scoped to members of the group (Plan 02
 * migration lines 642-651) — no client-side user filter needed.
 */
export function useGroupInvite(groupId: string) {
  return useQuery({
    queryKey: [...queryKeys.group(groupId), 'invite'] as const,
    enabled: Boolean(groupId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('group_invites')
        .select('token, revoked_at')
        .eq('group_id', groupId)
        .is('revoked_at', null)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      return {
        token: data.token as string,
        inviteUrl: buildInviteUrl(data.token as string),
      };
    },
  });
}
