import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { queryKeys } from '@/lib/hooks/queryKeys';

/**
 * useEditMessage — edit own text message body (D-12).
 *
 * Routes through the update_message_body SECURITY DEFINER RPC. The RPC:
 *   1. Writes the current body to public.messages_history (audit trail — Phase 4 uses this
 *      to resolve citations against the historical text snapshot the AI saw).
 *   2. UPDATEs public.messages SET body = p_body, edited_at = now().
 *
 * Do NOT bypass this RPC with a raw table update — the audit-write would be skipped
 * and Phase 4's citation resolution would silently reference the current text instead of the
 * historical snapshot, violating the trust-model invariant that every AI-derived expense is
 * traceable to the exact message the AI read at extraction time.
 *
 * Realtime UPDATE event echoes the change to all subscribers (including sender). Cache
 * refresh happens via useMessages' UPDATE handler. This hook's onSuccess invalidation is
 * defense-in-depth for tests and edge cases where Realtime is unavailable.
 */
export function useEditMessage(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { messageId: string; body: string }): Promise<void> => {
      const { error } = await supabase.rpc('update_message_body', {
        p_message_id: vars.messageId,
        p_body: vars.body,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      // Realtime UPDATE event will refresh the cache in real-time;
      // invalidate as fallback for non-Realtime code paths (tests, Realtime unavailable)
      qc.invalidateQueries({ queryKey: queryKeys.messages(groupId) });
    },
  });
}
