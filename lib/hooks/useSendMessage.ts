import { useMutation, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { queryKeys } from '@/lib/hooks/queryKeys';
import type { Message, MessagesInfiniteData } from '@/lib/hooks/useMessages';

/**
 * useSendMessage — optimistic send mutation with rollback on failure.
 *
 * Implements D-18: send via SECURITY DEFINER RPC — NEVER raw insert.
 * Implements D-05: optimistic bubble at 60% opacity (via _sendState:'sending').
 * Implements D-06: failure state via _sendState:'failed' with red ! icon.
 * Implements CHAT-04: client-generated UUID preserved end-to-end through onMutate.
 *
 * Round-trip UUID invariant (CHAT-04):
 *   vars.id → optimistic bubble.id → p_id in RPC → server stores as messages.id
 *   When Realtime echoes the INSERT, useMessages dedup by id prevents duplicate bubble.
 *
 * Threat model: T-02-03-01 — the optimistic bubble is a client-only artefact.
 * The server-authoritative row (delivered via Realtime UPDATE echo) replaces it and
 * overwrites member_id / created_at — neither can be spoofed via the optimistic path.
 *
 * D-18 compliance: always use the send_message RPC, never raw client-side inserts.
 */
export function useSendMessage(groupId: string) {
  const queryClient = useQueryClient();

  return useMutation<
    string,
    Error,
    { id: string; body: string; attachmentIds?: string[] },
    { snapshot: MessagesInfiniteData | undefined }
  >({
    mutationFn: async (vars) => {
      const { data, error } = await supabase.rpc('send_message', {
        p_id: vars.id,
        p_group_id: groupId,
        p_body: vars.body,
        p_attachment_ids: vars.attachmentIds ?? [],
      });
      if (error) throw error;
      return data as string;
    },

    onMutate: async (vars) => {
      // Cancel in-flight queries so they don't overwrite the optimistic update.
      await queryClient.cancelQueries({ queryKey: queryKeys.messages(groupId) });

      // Snapshot for rollback on error.
      const snapshot = queryClient.getQueryData<MessagesInfiniteData>(
        queryKeys.messages(groupId),
      );

      // Write optimistic bubble — _sendState drives the 60% opacity + clock icon.
      queryClient.setQueryData<MessagesInfiniteData>(queryKeys.messages(groupId), (old) => {
        const optimistic: Message = {
          id: vars.id,
          group_id: groupId,
          member_id: null, // server derives from auth.uid() — not spoofable
          body: vars.body,
          created_at: new Date().toISOString(),
          edited_at: null,
          deleted_at: null,
          is_ai: false,
          group_members: null,
          attachments: [],
          _sendState: 'sending' as const,
        } as Message;

        if (!old) {
          return { pages: [[optimistic]], pageParams: [undefined] };
        }
        return {
          ...old,
          pages: [[optimistic, ...(old.pages[0] ?? [])], ...old.pages.slice(1)],
        };
      });

      return { snapshot };
    },

    onError: (_err, vars, context) => {
      // Step 1: rollback cache to snapshot (removes the optimistic bubble).
      if (context?.snapshot) {
        queryClient.setQueryData<MessagesInfiniteData>(
          queryKeys.messages(groupId),
          context.snapshot,
        );
      }

      // Step 2: re-write the bubble in a 'failed' state so the user can see it and retry.
      // If the snapshot rollback removed the bubble entirely (snapshot was empty), prepend it.
      queryClient.setQueryData<InfiniteData<Message[], string | undefined>>(
        queryKeys.messages(groupId),
        (old) => {
          if (!old) {
            // No cache at all after rollback — prepend a fresh failed bubble.
            const failedBubble: Message = {
              id: vars.id,
              group_id: groupId,
              member_id: null,
              body: vars.body,
              created_at: new Date().toISOString(),
              edited_at: null,
              deleted_at: null,
              is_ai: false,
              group_members: null,
              attachments: [],
              _sendState: 'failed' as const,
            } as Message;
            return { pages: [[failedBubble]], pageParams: [undefined] };
          }

          // Mark existing bubble 'failed' if it survived the rollback (snapshot had it),
          // or prepend a new failed bubble if the snapshot didn't have it.
          const exists = old.pages.flat().some((m) => m.id === vars.id);
          if (exists) {
            return {
              ...old,
              pages: old.pages.map((page) =>
                page.map((m) =>
                  m.id === vars.id ? { ...m, _sendState: 'failed' as const } : m,
                ),
              ),
            };
          }
          // Snapshot didn't have this id — prepend a fresh failed bubble.
          const failedBubble: Message = {
            id: vars.id,
            group_id: groupId,
            member_id: null,
            body: vars.body,
            created_at: new Date().toISOString(),
            edited_at: null,
            deleted_at: null,
            is_ai: false,
            group_members: null,
            attachments: [],
            _sendState: 'failed' as const,
          } as Message;
          return {
            ...old,
            pages: [[failedBubble, ...(old.pages[0] ?? [])], ...old.pages.slice(1)],
          };
        },
      );
    },

    onSuccess: (_data, vars) => {
      // Upgrade the optimistic bubble to 'sent'.
      // Do NOT invalidate — the Realtime INSERT echo will arrive and be de-duped by UUID.
      queryClient.setQueryData<MessagesInfiniteData>(queryKeys.messages(groupId), (old) => {
        if (!old) return old;
        return {
          ...old,
          pages: old.pages.map((page) =>
            page.map((m) => (m.id === vars.id ? { ...m, _sendState: 'sent' as const } : m)),
          ),
        };
      });
    },
  });
}
