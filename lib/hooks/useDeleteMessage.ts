import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { queryKeys } from '@/lib/hooks/queryKeys';

/**
 * useDeleteMessage — soft-delete own message (D-13).
 *
 * Routes through the delete_message SECURITY DEFINER RPC which does:
 *   `UPDATE public.messages SET deleted_at = now() WHERE id = p_message_id`
 *
 * NEVER issue a hard-delete on the messages table directly:
 *   - The Phase 1 migration set expense_citations.message_id ON DELETE RESTRICT,
 *     so a hard DELETE will FAIL with a foreign-key violation once Phase 4 writes its
 *     first citation row (Pitfall 4). This would silently break expense traceability.
 *   - The soft-delete tombstone (deleted_at IS NOT NULL) preserves the message row so that
 *     AI citations resolve to "[source removed]" rather than 404-ing (D-13 trust invariant).
 *   - The delete_message RPC enforces server-side that the caller is the message author
 *     (auth.uid() matches member_id → group_members.user_id) — no duplicate auth check needed
 *     here (Shared Pattern 2: RLS-as-sole-authorization).
 *
 * Realtime UPDATE event (on deleted_at column change) propagates the tombstone flip to all
 * subscribers via useMessages' UPDATE handler. This hook's onSuccess invalidation is
 * defense-in-depth for non-Realtime code paths.
 */
export function useDeleteMessage(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { messageId: string }): Promise<void> => {
      const { error } = await supabase.rpc('delete_message', {
        p_message_id: vars.messageId,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      // Realtime UPDATE event (deleted_at change) propagates tombstone to all subscribers.
      // Invalidate as fallback for non-Realtime paths (tests, Realtime unavailable).
      qc.invalidateQueries({ queryKey: queryKeys.messages(groupId) });
    },
  });
}
