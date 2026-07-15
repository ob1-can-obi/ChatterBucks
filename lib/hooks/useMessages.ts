import { useEffect } from 'react';
import { useInfiniteQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { queryKeys } from '@/lib/hooks/queryKeys';
import type { Database } from '@/types/database.types';

// ---------------------------------------------------------------------------
// Composite Message type — single import point for downstream plans (04, 05, 06, 07)
// ---------------------------------------------------------------------------

export type Message = Database['public']['Tables']['messages']['Row'] & {
  group_members: Pick<
    Database['public']['Tables']['group_members']['Row'],
    'id' | 'display_name' | 'user_id'
  > | null;
  attachments: Pick<
    Database['public']['Tables']['attachments']['Row'],
    'id' | 'storage_path' | 'kind'
  >[];
  /**
   * Optimistic-UI-only field — never persisted, never from server.
   * Populated by useSendMessage to drive bubble opacity/icon.
   * Preserved through UPDATE events (see UPDATE callback below).
   */
  _sendState?: 'sending' | 'sent' | 'failed' | 'queued';
};

export type MessagesInfiniteData = InfiniteData<Message[], string | undefined>;

// ---------------------------------------------------------------------------
// useMessages — paginated newest-first query + Realtime subscription
// ---------------------------------------------------------------------------

/**
 * Loads the most recent 50 messages for a group and subscribes to
 * `postgres_changes` INSERT + UPDATE events, merging them into the
 * TanStack Query cache.
 *
 * Key invariants:
 * - D-16: Subscribes on mount, unsubscribes on unmount (memory-leak guard T-02-03-05).
 * - D-17: Newest-first ordering; `getPreviousPageParam` returns the cursor for older pages.
 * - Pitfall 3: INSERT callback de-dups against the optimistic bubble's UUID before prepending.
 * - T-02-03-06: UPDATE callback preserves the client `_sendState` field so a 'failed' bubble
 *   is not silently overwritten by a stale Realtime UPDATE.
 * - RLS-as-sole-authorization: no client-side `user_id` filter — RLS on public.messages
 *   (Plan 01 migration) gates access to the rows the caller is allowed to see.
 */
export function useMessages(groupId: string) {
  const queryClient = useQueryClient();

  const query = useInfiniteQuery({
    queryKey: queryKeys.messages(groupId),
    enabled: Boolean(groupId),
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      let q = supabase
        .from('messages')
        .select(
          `id, group_id, member_id, body, created_at, edited_at, deleted_at, is_ai,
           group_members(id, display_name, user_id),
           attachments(id, storage_path, kind)`,
        )
        .eq('group_id', groupId)
        .order('created_at', { ascending: false })
        .limit(50);

      if (pageParam) {
        q = q.lt('created_at', pageParam);
      }

      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as Message[];
    },
    // "Previous" in TanStack terms = older in newest-first chat (inverted FlashList).
    // The cursor is the `created_at` of the last (oldest) item in the current first page.
    getPreviousPageParam: (firstPage) => firstPage.at(-1)?.created_at ?? undefined,
    // No downward pagination — newest messages always arrive via Realtime.
    getNextPageParam: () => undefined,
  });

  // ---------------------------------------------------------------------------
  // Realtime subscription — INSERT and UPDATE postgres_changes
  // Cleanup on unmount (T-02-03-05 memory-leak mitigation).
  // ---------------------------------------------------------------------------
  useEffect(() => {
    // Guard: no channel when disabled (Test 10 — Pitfall 3 guard surface).
    if (!groupId) return;

    const channel = supabase.channel(`chat-${groupId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `group_id=eq.${groupId}`,
        },
        (payload) => {
          queryClient.setQueryData<MessagesInfiniteData>(
            queryKeys.messages(groupId),
            (old) => {
              if (!old) return old;
              // De-dup: optimistic bubble already carries the same UUID (Pitfall 3).
              // `some` traverses all pages so pagination doesn't break dedup.
              const exists = old.pages.flat().some((m) => m.id === payload.new.id);
              if (exists) return old;
              return {
                ...old,
                pages: [
                  [payload.new as Message, ...(old.pages[0] ?? [])],
                  ...old.pages.slice(1),
                ],
              };
            },
          );
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'messages',
          filter: `group_id=eq.${groupId}`,
        },
        (payload) => {
          queryClient.setQueryData<MessagesInfiniteData>(
            queryKeys.messages(groupId),
            (old) => {
              if (!old) return old;
              return {
                ...old,
                pages: old.pages.map((page) =>
                  page.map((m) =>
                    m.id === payload.new.id
                      ? // Preserve the client-only _sendState field (T-02-03-06):
                        // the server row doesn't have _sendState, so spreading payload.new
                        // would silently wipe a 'failed' bubble the UI still needs to show.
                        { ...(payload.new as Message), _sendState: m._sendState }
                      : m,
                  ),
                ),
              };
            },
          );
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [groupId, queryClient]);

  return query;
}
