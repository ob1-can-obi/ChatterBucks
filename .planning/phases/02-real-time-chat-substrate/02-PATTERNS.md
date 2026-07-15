# Phase 2: Real-Time Chat Substrate - Pattern Map

**Mapped:** 2026-07-15
**Files analyzed:** 18 new/modified files
**Analogs found:** 18 / 18

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `supabase/migrations/20260715000000_phase2_chat.sql` | migration | CRUD | `supabase/migrations/20260714000000_phase1_foundation.sql` | exact |
| `lib/hooks/queryKeys.ts` | utility | CRUD | `lib/hooks/queryKeys.ts` (extend in-place) | exact |
| `lib/hooks/useMessages.ts` | hook | request-response + event-driven | `lib/hooks/useGroups.ts` | role-match |
| `lib/hooks/useSendMessage.ts` | hook | request-response | `lib/hooks/useCreateGroup.ts` | role-match |
| `lib/hooks/useEditMessage.ts` | hook | request-response | `lib/hooks/useDeletePlaceholder.ts` | role-match |
| `lib/hooks/useDeleteMessage.ts` | hook | request-response | `lib/hooks/useDeletePlaceholder.ts` | exact |
| `lib/hooks/useUploadChatImage.ts` | hook | file-I/O | `lib/hooks/useUpdateProfile.ts` | role-match |
| `lib/stores/chatQueueStore.ts` | store | event-driven | `lib/stores/uiStore.ts` | exact |
| `components/chat/MessageBubble.tsx` | component | request-response | `components/primitives/Avatar.tsx` | role-match |
| `components/chat/TombstoneBubble.tsx` | component | request-response | `components/primitives/Toast.tsx` | role-match |
| `components/chat/TimeSeparator.tsx` | component | transform | `components/primitives/HelperText.tsx` | role-match |
| `components/chat/SenderLabel.tsx` | component | request-response | `components/primitives/Avatar.tsx` | role-match |
| `components/chat/ComposeBar.tsx` | component | request-response | `components/primitives/TextInput.tsx` + `components/primitives/Button.tsx` | role-match |
| `components/chat/AttachSheet.tsx` | component | file-I/O | `components/primitives/Sheet.tsx` | exact |
| `components/chat/ImagePreviewScreen.tsx` | component | file-I/O | `app/(authenticated)/groups/[id]/members.tsx` (overlay pattern) | partial |
| `components/chat/OfflineBanner.tsx` | component | event-driven | `components/primitives/Banner.tsx` | exact |
| `components/chat/NewMessageButton.tsx` | component | event-driven | `components/primitives/Button.tsx` | role-match |
| `components/chat/AiMessageDecoration.tsx` | component | request-response | `components/primitives/Banner.tsx` | partial |
| `app/(authenticated)/groups/[id]/chat.tsx` | screen | event-driven + streaming | `app/(authenticated)/groups/[id]/members.tsx` | role-match |
| `.maestro/helpers/seed.ts` | test-utility | CRUD | `.maestro/helpers/seed.ts` (extend in-place) | exact |

---

## Pattern Assignments

### `supabase/migrations/20260715000000_phase2_chat.sql` (migration, CRUD)

**Analog:** `supabase/migrations/20260714000000_phase1_foundation.sql` (structure only — read its header conventions)

**Pattern — Migration block order to follow:**
The Phase 1 migration defines a consistent ordering:
1. Extensions / types
2. Table CREATE or ALTER
3. Indexes
4. RLS ENABLE + CREATE POLICY statements
5. Functions (SECURITY DEFINER, `SET search_path = ''`)
6. Triggers
7. Storage bucket inserts

Phase 2 MUST follow this ordering. Key blocks:

```sql
-- 1. Extend messages table
ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS edited_at  TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS is_ai      BOOLEAN NOT NULL DEFAULT FALSE;

-- 2. Audit table
CREATE TABLE IF NOT EXISTS public.messages_history (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id           UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  body                 TEXT NOT NULL,
  edited_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  edited_by_member_id  UUID REFERENCES public.group_members(id) ON DELETE SET NULL
);
ALTER TABLE public.messages_history ENABLE ROW LEVEL SECURITY;

-- 3. Realtime publication (CRITICAL — without this no postgres_changes events fire)
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.attachments;

-- 4. Attach trigger (function created in Phase 1, trigger not attached)
DROP TRIGGER IF EXISTS on_message_inserted ON public.messages;
CREATE TRIGGER on_message_inserted
  AFTER INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.bump_group_updated_at();

-- 5. RLS SELECT policy (required for Realtime to broadcast events to subscribers)
CREATE POLICY "Members can read messages in their groups"
  ON public.messages FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.group_members
      WHERE group_id = messages.group_id
        AND user_id = (SELECT auth.uid())
    )
  );

-- 6. Storage bucket (private — signed URLs required for image bubbles)
INSERT INTO storage.buckets (id, name, public)
VALUES ('chat-images', 'chat-images', false)
ON CONFLICT (id) DO NOTHING;
```

**SECURITY DEFINER RPC pattern** (copy from Phase 1 RPC shape — `SET search_path = ''`, validate caller membership before acting, never expose internal fields to caller):
```sql
CREATE OR REPLACE FUNCTION public.send_message(
  p_id            UUID,
  p_group_id      UUID,
  p_body          TEXT,
  p_attachment_ids UUID[]
) RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_member_id UUID;
BEGIN
  SELECT id INTO v_member_id FROM public.group_members
    WHERE group_id = p_group_id AND user_id = auth.uid();
  IF v_member_id IS NULL THEN
    RAISE EXCEPTION 'Not a member of this group';
  END IF;

  INSERT INTO public.messages (id, group_id, member_id, body, created_at)
    VALUES (p_id, p_group_id, v_member_id, p_body, now());

  IF p_attachment_ids IS NOT NULL THEN
    UPDATE public.attachments SET message_id = p_id WHERE id = ANY(p_attachment_ids);
  END IF;

  RETURN p_id;
END;
$$;
```

---

### `lib/hooks/queryKeys.ts` (utility, extend in-place)

**Analog:** `lib/hooks/queryKeys.ts` (the file itself — extend, do not replace)

**Current file pattern** (lines 22-37):
```typescript
export const queryKeys = {
  all: ['chatterbucks'] as const,
  groups: () => [...queryKeys.all, 'groups'] as const,
  group: (groupId: string) => [...queryKeys.groups(), groupId] as const,
  groupMembers: (groupId: string) => [...queryKeys.all, 'groupMembers', groupId] as const,
  profile: () => [...queryKeys.all, 'profile'] as const,
} as const;
```

**Phase 2 additions to add inside the same object:**
```typescript
  /** Paginated messages for one group (CHAT-01). Infinite query — key prefix invalidates all pages. */
  messages: (groupId: string) => [...queryKeys.all, 'messages', groupId] as const,

  /** Signed URL cache for a single storage object path (Pitfall 10 — private bucket). */
  signedImageUrl: (storagePath: string) => [...queryKeys.all, 'signedImageUrl', storagePath] as const,
```

---

### `lib/hooks/useMessages.ts` (hook, request-response + event-driven)

**Analog:** `lib/hooks/useGroups.ts` (for the query shape) + `lib/hooks/useGroupMembers.ts` (for the scoped-by-id pattern)

**Imports pattern** (copy from `useGroupMembers.ts` lines 1-4):
```typescript
import { useEffect } from 'react';
import { useInfiniteQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { queryKeys } from '@/lib/hooks/queryKeys';
```

**Core pattern — `useInfiniteQuery` with newest-first pagination:**
```typescript
export function useMessages(groupId: string) {
  const queryClient = useQueryClient();

  const query = useInfiniteQuery({
    queryKey: queryKeys.messages(groupId),
    enabled: Boolean(groupId),
    queryFn: async ({ pageParam }) => {
      let q = supabase
        .from('messages')
        .select(`
          id, group_id, member_id, body, created_at, edited_at, deleted_at, is_ai,
          group_members(id, display_name, user_id),
          attachments(id, storage_path, kind)
        `)
        .eq('group_id', groupId)
        .order('created_at', { ascending: false })
        .limit(50);
      if (pageParam) {
        q = q.lt('created_at', pageParam as string);
      }
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
    initialPageParam: undefined as string | undefined,
    getPreviousPageParam: (firstPage) => firstPage.at(-1)?.created_at ?? undefined,
    getNextPageParam: () => undefined, // newest-first; "next" = older = previous page
  });

  // Realtime subscription — INSERT and UPDATE (soft-delete manifests as UPDATE on deleted_at)
  useEffect(() => {
    if (!groupId) return;
    const channel = supabase
      .channel(`chat-${groupId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `group_id=eq.${groupId}` },
        (payload) => {
          queryClient.setQueryData<InfiniteData<Message[]>>(
            queryKeys.messages(groupId),
            (old) => {
              if (!old) return old;
              // De-dup: optimistic bubble already has the same UUID (Pitfall 3)
              const exists = old.pages.flat().some((m) => m.id === payload.new.id);
              if (exists) return old;
              return {
                ...old,
                pages: [[payload.new as Message, ...old.pages[0]], ...old.pages.slice(1)],
              };
            }
          );
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'messages', filter: `group_id=eq.${groupId}` },
        (payload) => {
          queryClient.setQueryData<InfiniteData<Message[]>>(
            queryKeys.messages(groupId),
            (old) => {
              if (!old) return old;
              return {
                ...old,
                pages: old.pages.map((page) =>
                  page.map((m) => (m.id === payload.new.id ? (payload.new as Message) : m))
                ),
              };
            }
          );
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [groupId, queryClient]);

  return query;
}
```

---

### `lib/hooks/useSendMessage.ts` (hook, request-response)

**Analog:** `lib/hooks/useCreateGroup.ts` (RPC mutation shape)

**Imports pattern** (copy from `useCreateGroup.ts` lines 1-4):
```typescript
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { queryKeys } from '@/lib/hooks/queryKeys';
```

**Core pattern — optimistic mutation with rollback (new in Phase 2):**
The existing hooks use `onSuccess` invalidation only. Phase 2 introduces `onMutate` + `onError` rollback for the first time. Copy the structure below — it does NOT exist anywhere yet.

```typescript
export function useSendMessage(groupId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (vars: {
      id: string;
      body: string;
      attachmentIds?: string[];
    }): Promise<string> => {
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
      // Cancel in-flight fetches so they don't overwrite the optimistic update
      await queryClient.cancelQueries({ queryKey: queryKeys.messages(groupId) });
      // Snapshot for rollback
      const snapshot = queryClient.getQueryData(queryKeys.messages(groupId));
      // Write optimistic bubble (sendState added as a non-DB field)
      queryClient.setQueryData<InfiniteData<Message[]>>(
        queryKeys.messages(groupId),
        (old) => {
          if (!old) return old;
          const optimistic: Message = {
            id: vars.id,
            group_id: groupId,
            member_id: null, // filled by Realtime echo; sendState UI uses this slot
            body: vars.body,
            created_at: new Date().toISOString(),
            edited_at: null,
            deleted_at: null,
            is_ai: false,
            _sendState: 'sending' as const,
          } as Message;
          return {
            ...old,
            pages: [[optimistic, ...old.pages[0]], ...old.pages.slice(1)],
          };
        }
      );
      return { snapshot };
    },

    onError: (_err, vars, context) => {
      // Rollback to pre-mutation snapshot
      if (context?.snapshot) {
        queryClient.setQueryData(queryKeys.messages(groupId), context.snapshot);
      }
      // Then mark the bubble as failed (Realtime won't echo a failed insert)
      queryClient.setQueryData<InfiniteData<Message[]>>(
        queryKeys.messages(groupId),
        (old) => {
          if (!old) return old;
          return {
            ...old,
            pages: old.pages.map((page) =>
              page.map((m) =>
                m.id === vars.id ? { ...m, _sendState: 'failed' as const } : m
              )
            ),
          };
        }
      );
    },

    onSuccess: (_data, vars) => {
      // Upgrade bubble to 'sent'. Realtime echo will arrive and be de-duped.
      queryClient.setQueryData<InfiniteData<Message[]>>(
        queryKeys.messages(groupId),
        (old) => {
          if (!old) return old;
          return {
            ...old,
            pages: old.pages.map((page) =>
              page.map((m) =>
                m.id === vars.id ? { ...m, _sendState: 'sent' as const } : m
              )
            ),
          };
        }
      );
    },
  });
}
```

---

### `lib/hooks/useEditMessage.ts` (hook, request-response)

**Analog:** `lib/hooks/useDeletePlaceholder.ts` (RPC mutation + scoped invalidation)

**Imports pattern** (copy from `useDeletePlaceholder.ts` lines 1-4):
```typescript
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { queryKeys } from '@/lib/hooks/queryKeys';
```

**Core pattern:**
```typescript
export function useEditMessage(groupId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { messageId: string; body: string }): Promise<void> => {
      const { error } = await supabase.rpc('update_message_body', {
        p_message_id: vars.messageId,
        p_body: vars.body,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      // Realtime UPDATE event will update the cache; invalidate as fallback
      queryClient.invalidateQueries({ queryKey: queryKeys.messages(groupId) });
    },
  });
}
```

---

### `lib/hooks/useDeleteMessage.ts` (hook, request-response)

**Analog:** `lib/hooks/useDeletePlaceholder.ts` (exact shape — RPC soft-op, same invalidation pattern)

**Core pattern** (lines 17-29 of `useDeletePlaceholder.ts` with changed RPC name):
```typescript
export function useDeleteMessage(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { messageId: string }): Promise<void> => {
      const { error } = await supabase.rpc('delete_message', {
        p_message_id: vars.messageId,
      });
      if (error) throw error;
      // NEVER call supabase.from('messages').delete() — ON DELETE RESTRICT on
      // expense_citations.message_id will throw once Phase 4 adds citations.
    },
    onSuccess: () => {
      // Realtime UPDATE event (deleted_at change) propagates to cache.
      // Invalidate as fallback for non-Realtime paths.
      qc.invalidateQueries({ queryKey: queryKeys.messages(groupId) });
    },
  });
}
```

---

### `lib/hooks/useUploadChatImage.ts` (hook, file-I/O)

**Analog:** `lib/hooks/useUpdateProfile.ts` (mutation that calls a Supabase operation, then chains another action)

**Imports pattern:**
```typescript
import { useMutation } from '@tanstack/react-query';
import * as ImageManipulator from 'expo-image-manipulator';
import { SaveFormat } from 'expo-image-manipulator';
import { supabase } from '@/lib/supabase';
```

**Core pattern — sequential compress → upload → return path:**
```typescript
export function useUploadChatImage() {
  return useMutation({
    mutationFn: async (vars: {
      uri: string;       // from expo-image-picker assets[0].uri
      groupId: string;
      messageId: string; // client-generated UUID (same as send UUID for D-09)
    }): Promise<{ storagePath: string; attachmentId: string }> => {
      // 1. Compress: HEIC → JPEG, ≤2576px long edge, quality 0.85 (D-11)
      //    Always convert unconditionally — iOS URI extensions are unreliable.
      const compressed = await ImageManipulator.manipulateAsync(
        vars.uri,
        [{ resize: { width: 2576 } }],
        { compress: 0.85, format: SaveFormat.JPEG }
      );

      // 2. Upload to private chat-images bucket
      const storagePath = `chat-images/${vars.groupId}/${vars.messageId}/photo.jpg`;
      const response = await fetch(compressed.uri);
      const blob = await response.blob();
      const { error: uploadError } = await supabase.storage
        .from('chat-images')
        .upload(storagePath, blob, { contentType: 'image/jpeg', upsert: false });
      if (uploadError) throw uploadError;

      // 3. Create attachments row (message_id set later by send_message RPC)
      const { data, error: insertError } = await supabase
        .from('attachments')
        .insert({ storage_path: storagePath, kind: 'image', message_id: null })
        .select('id')
        .single();
      if (insertError) throw insertError;

      return { storagePath, attachmentId: data.id };
    },
  });
}
```

---

### `lib/stores/chatQueueStore.ts` (store, event-driven)

**Analog:** `lib/stores/uiStore.ts` (exact Zustand `create` pattern)

**Imports + shape pattern** (copy `uiStore.ts` lines 1-28 structure):
```typescript
import { create } from 'zustand';

export interface QueuedMessage {
  id: string;          // client-generated UUID
  groupId: string;
  body: string;
  attachmentIds: string[];
  queuedAt: string;    // ISO timestamp
}

export interface ChatQueueState {
  queue: QueuedMessage[];
}

export interface ChatQueueActions {
  enqueue: (msg: QueuedMessage) => void;
  dequeue: (id: string) => void;
  clearGroup: (groupId: string) => void;
}

export const useChatQueueStore = create<ChatQueueState & ChatQueueActions>((set) => ({
  queue: [],
  enqueue: (msg) => set((s) => ({ queue: [...s.queue, msg] })),
  dequeue: (id) => set((s) => ({ queue: s.queue.filter((m) => m.id !== id) })),
  clearGroup: (groupId) =>
    set((s) => ({ queue: s.queue.filter((m) => m.groupId !== groupId) })),
}));
```

---

### `components/chat/MessageBubble.tsx` (component, request-response)

**Analog:** `components/primitives/Avatar.tsx` (conditional branch rendering by prop; NativeWind class composition) + `components/primitives/Toast.tsx` (tone-mapped style maps)

**Imports pattern** (copy from `Avatar.tsx` lines 1-3 + add Feather):
```typescript
import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinkText } from '@/components/primitives/LinkText';
import { Avatar } from '@/components/primitives/Avatar';
```

**Core pattern — conditional rendering by `sendState` and `is_ai`:**

Copy the style-map + conditional branch pattern from `Avatar.tsx` (lines 29-77):

```typescript
type SendState = 'sent' | 'sending' | 'failed' | 'queued';

// Style maps keyed by sendState (same pattern as Avatar's sizeClass + initialsTextClass maps)
const bubbleBgByOwner: Record<'own' | 'other' | 'ai', string> = {
  own: 'bg-accent',
  other: 'bg-secondary',
  ai: 'bg-ai-bubble',   // new token — add to tailwind.config.js: 'ai-bubble': '#EFF6FF'
};

export function MessageBubble({ message, isOwn, sendState, onLongPress }: MessageBubbleProps) {
  const isDeleted = Boolean(message.deleted_at);
  const isAI = message.is_ai;

  if (isDeleted) {
    // Delegate to TombstoneBubble — don't render content here
    return <TombstoneBubble isOwn={isOwn} />;
  }

  const alignment = isOwn ? 'items-end' : 'items-start';
  const bubbleBg = isAI ? bubbleBgByOwner.ai : isOwn ? bubbleBgByOwner.own : bubbleBgByOwner.other;
  const textColor = isOwn ? 'text-dominant' : 'text-text-primary';
  const opacity = sendState === 'sending' || sendState === 'queued' ? 'opacity-60' : 'opacity-100';

  return (
    <Pressable
      onLongPress={onLongPress}
      className={`${alignment} max-w-[72%] px-md`}
      accessibilityRole="text"
      accessibilityLabel={message.body}
    >
      <View className={`${bubbleBg} ${opacity} rounded-xl px-sm py-sm`}>
        {/* Image attachment */}
        {message.attachments?.[0]?.kind === 'image' && (
          <Image
            source={{ uri: signedUrl }}   // signedUrl from useSignedImageUrl hook
            style={{ maxHeight: 280, borderRadius: 8 }}
            contentFit="contain"
          />
        )}
        {/* Text body with URL detection */}
        <MessageBodyWithLinks body={message.body} isOwn={isOwn} />
        {/* edited marker */}
        {message.edited_at ? (
          <Text className="text-label text-text-secondary italic mt-xs">edited</Text>
        ) : null}
      </View>
      {/* Send state icons (right of bubble) */}
      {sendState === 'sending' && (
        <Feather name="clock" size={14} color="#3C3C4399" style={{ marginTop: 4 }} />
      )}
      {sendState === 'failed' && (
        <Feather
          name="alert-circle"
          size={16}
          color="#FF3B30"
          accessibilityLabel="Message failed — tap for options"
        />
      )}
    </Pressable>
  );
}
```

---

### `components/chat/TombstoneBubble.tsx` (component, request-response)

**Analog:** `components/primitives/Toast.tsx` (simple presentational; conditional text by prop)

**Core pattern:**
```typescript
export function TombstoneBubble({ isOwn }: { isOwn: boolean }) {
  const copy = isOwn ? 'You deleted this message.' : 'This message was deleted.';
  return (
    <View className="bg-secondary rounded-xl px-sm py-sm max-w-[72%]">
      <Text className="text-body text-text-secondary italic">{copy}</Text>
    </View>
  );
}
```

---

### `components/chat/TimeSeparator.tsx` (component, transform)

**Analog:** `components/primitives/HelperText.tsx` (display-only text, NativeWind)

**Core pattern — date formatting with `date-fns`:**
```typescript
import { format, isToday, isYesterday, differenceInCalendarDays } from 'date-fns';

export function TimeSeparator({ timestamp }: { timestamp: Date }) {
  let label: string;
  if (isToday(timestamp)) {
    label = format(timestamp, 'h:mm a');           // "10:47 AM"
  } else if (isYesterday(timestamp)) {
    label = 'Yesterday';
  } else if (differenceInCalendarDays(new Date(), timestamp) < 7) {
    label = format(timestamp, 'EEEE');             // "Wednesday"
  } else if (timestamp.getFullYear() === new Date().getFullYear()) {
    label = format(timestamp, 'MMMM d');           // "July 12"
  } else {
    label = format(timestamp, 'MMMM d, yyyy');     // "July 12, 2025"
  }

  return (
    <View className="items-center py-sm">
      <Text className="text-label text-text-secondary">{label}</Text>
    </View>
  );
}
```

---

### `components/chat/SenderLabel.tsx` (component, request-response)

**Analog:** `components/primitives/Avatar.tsx` (Avatar composition + label text)

**Core pattern:**
```typescript
import { Avatar } from '@/components/primitives/Avatar';

export function SenderLabel({ member }: { member: { display_name: string; imageUrl?: string } }) {
  return (
    <View className="flex-row items-center gap-xs mb-xs">
      <Avatar name={member.display_name} imageUrl={member.imageUrl} size="sm" />
      <Text className="text-label text-text-secondary">{member.display_name}</Text>
    </View>
  );
}
```

---

### `components/chat/ComposeBar.tsx` (component, request-response)

**Analog:** `components/primitives/TextInput.tsx` (auto-grow input) + `components/primitives/Button.tsx` (disabled state via `blocked` guard)

**Imports pattern** (copy from `members.tsx` lines 7-9):
```typescript
import { View, Text, TextInput as RNTextInput, Pressable } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Button } from '@/components/primitives/Button';
```

**Core pattern — auto-expanding input + disabled send:**
```typescript
export function ComposeBar({ onSend, onAttach, isUploading }: ComposeBarProps) {
  const [body, setBody] = useState('');
  const charCount = body.length;
  const overLimit = charCount > 4000;
  const canSend = body.trim().length > 0 && !isUploading && !overLimit;

  return (
    <View className="border-t border-divider px-md py-sm flex-row items-end gap-sm min-h-row">
      <Pressable
        onPress={onAttach}
        accessibilityLabel="Attach image"
        className="min-h-touch justify-center"
      >
        <Feather name="paperclip" size={20} color="#3C3C4399" />
      </Pressable>

      <RNTextInput
        value={body}
        onChangeText={setBody}
        placeholder="Message"
        multiline
        numberOfLines={1}
        // Auto-expand up to 5 lines — TextInput native behavior with maxHeight
        style={{ flex: 1, maxHeight: 120 }}
        className="text-body text-text-primary"
        returnKeyType="send"
        onSubmitEditing={() => canSend && onSend(body)}
        blurOnSubmit={false}
      />

      {/* Character count hint (appears at >3800 chars) */}
      {charCount > 3800 && (
        <Text className={`text-label ${overLimit ? 'text-destructive' : 'text-text-secondary'}`}>
          {charCount} / 4000
        </Text>
      )}

      <Pressable
        onPress={() => canSend && onSend(body)}
        disabled={!canSend}
        accessibilityRole="button"
        accessibilityLabel="Send message"
        className="min-h-touch justify-center"
      >
        <Feather
          name="send"
          size={20}
          color={canSend ? '#007AFF' : '#3C3C4399'}
        />
      </Pressable>
    </View>
  );
}
```

---

### `components/chat/AttachSheet.tsx` (component, file-I/O)

**Analog:** `components/primitives/Sheet.tsx` (exact wrapper — Sheet handles backdrop, dismiss, title)

**Imports + pattern** (copy `Sheet.tsx` lines 1-50 as the outer shell; wrap with image picker calls):
```typescript
import { Sheet } from '@/components/primitives/Sheet';
import * as ImagePicker from 'expo-image-picker';

export function AttachSheet({ visible, onDismiss, onImagePicked }: AttachSheetProps) {
  // NOTE: expo-image-picker MUST be called directly in the onPress handler
  // (no intermediate await before the picker call — web browser blocks otherwise, Pitfall 8)
  const handleTakePhoto = async () => {
    onDismiss();  // close sheet first
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 1,  // compress happens in useUploadChatImage, not here
    });
    if (!result.canceled && result.assets[0]) {
      onImagePicked(result.assets[0].uri);
    }
  };

  const handleChooseLibrary = async () => {
    onDismiss();
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 1,
    });
    if (!result.canceled && result.assets[0]) {
      onImagePicked(result.assets[0].uri);
    }
  };

  return (
    <Sheet visible={visible} title="Add photo" onDismiss={onDismiss}>
      <Button variant="secondary" onPress={handleTakePhoto}>
        <Text className="text-body text-text-primary">Take Photo</Text>
      </Button>
      <Button variant="secondary" onPress={handleChooseLibrary}>
        <Text className="text-body text-text-primary">Choose from Library</Text>
      </Button>
    </Sheet>
  );
}
```

---

### `components/chat/ImagePreviewScreen.tsx` (component, file-I/O)

**Analog:** `app/(authenticated)/groups/[id]/members.tsx` (full-screen conditional overlay within a route; Button disabled while `isPending`)

**Core pattern — full-screen overlay with caption + send/discard:**
```typescript
import { Modal as RNModal, View, Text } from 'react-native';
import { Image } from 'expo-image';

export function ImagePreviewScreen({ imageUri, onSend, onCancel, isSending }: Props) {
  const [caption, setCaption] = useState('');
  const captionOverLimit = caption.length > 2000;

  return (
    <RNModal visible={Boolean(imageUri)} animationType="slide">
      <SafeAreaView className="flex-1 bg-dominant">
        <View className="flex-row items-center justify-between px-md py-sm">
          <Text className="text-heading text-text-primary">Preview</Text>
        </View>
        <View className="flex-1">
          <Image source={{ uri: imageUri }} contentFit="contain" style={{ flex: 1 }} />
        </View>
        <View className="px-md pb-2xl gap-sm">
          <RNTextInput
            value={caption}
            onChangeText={setCaption}
            placeholder="Add a caption (optional)"
            className="text-body text-text-primary border-b border-divider py-sm"
          />
          {captionOverLimit && (
            <Text className="text-label text-destructive">
              Caption is too long (2000 characters max).
            </Text>
          )}
          <Button
            variant="primary"
            onPress={() => onSend(caption)}
            loading={isSending}
            disabled={isSending || captionOverLimit}
          >
            <Text className="text-body text-dominant font-semibold">Send</Text>
          </Button>
          <Button variant="text" onPress={onCancel} disabled={isSending}>
            <Text className="text-body text-accent">Discard Image</Text>
          </Button>
        </View>
      </SafeAreaView>
    </RNModal>
  );
}
```

---

### `components/chat/OfflineBanner.tsx` (component, event-driven)

**Analog:** `components/primitives/Banner.tsx` (exact wrapper — tone + dismissible pattern)

**Core pattern** (wrap Banner, no new logic):
```typescript
import { Banner } from '@/components/primitives/Banner';

export function OfflineBanner({ isOffline }: { isOffline: boolean }) {
  if (!isOffline) return null;
  return (
    <Banner tone="warning" testID="offline-banner">
      You're offline — messages will send when you reconnect.
    </Banner>
  );
}
```

---

### `components/chat/NewMessageButton.tsx` (component, event-driven)

**Analog:** `components/primitives/Button.tsx` (accent variant, floating position)

**Core pattern:**
```typescript
import { Button } from '@/components/primitives/Button';

export function NewMessageButton({ onPress, visible }: { onPress: () => void; visible: boolean }) {
  if (!visible) return null;
  return (
    <View className="absolute bottom-lg self-center">
      <Button variant="primary" onPress={onPress} accessibilityLabel="Jump to newest messages">
        <Text className="text-body text-dominant font-semibold">New message ↓</Text>
      </Button>
    </View>
  );
}
```

---

### `components/chat/AiMessageDecoration.tsx` (component, request-response)

**Analog:** `components/primitives/Banner.tsx` (left-border + tinted background pattern; Phase 4 activation)

**Core pattern (schema-ready, not yet rendered with real data until Phase 4):**
```typescript
import { Feather } from '@expo/vector-icons';

export function AiMessageDecoration({ senderLabel }: { senderLabel: string }) {
  return (
    <View className="flex-row items-center gap-xs mb-xs border-l-2 border-accent pl-xs">
      <Feather name="cpu" size={24} color="#007AFF" />
      <Text className="text-label text-text-secondary">{senderLabel}</Text>
    </View>
  );
}
```

---

### `app/(authenticated)/groups/[id]/chat.tsx` (screen, event-driven + streaming)

**Analog:** `app/(authenticated)/groups/[id]/members.tsx` (FlashList + Sheet + Modal + hooks composition; same route-file shape)

**Imports pattern** (copy from `members.tsx` lines 1-30 — same import topology):
```typescript
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useLocalSearchParams } from 'expo-router';
import { Screen } from '@/components/primitives/Screen';
import { EmptyState } from '@/components/primitives/EmptyState';
import { Modal } from '@/components/primitives/Modal';
import { Toast } from '@/components/primitives/Toast';
import { useMessages } from '@/lib/hooks/useMessages';
import { useSendMessage } from '@/lib/hooks/useSendMessage';
import { useEditMessage } from '@/lib/hooks/useEditMessage';
import { useDeleteMessage } from '@/lib/hooks/useDeleteMessage';
import { useUploadChatImage } from '@/lib/hooks/useUploadChatImage';
import { useAuthStore } from '@/lib/stores/authStore';
import { useChatQueueStore } from '@/lib/stores/chatQueueStore';
import { MessageBubble } from '@/components/chat/MessageBubble';
import { TombstoneBubble } from '@/components/chat/TombstoneBubble';
import { TimeSeparator } from '@/components/chat/TimeSeparator';
import { SenderLabel } from '@/components/chat/SenderLabel';
import { ComposeBar } from '@/components/chat/ComposeBar';
import { AttachSheet } from '@/components/chat/AttachSheet';
import { ImagePreviewScreen } from '@/components/chat/ImagePreviewScreen';
import { OfflineBanner } from '@/components/chat/OfflineBanner';
import { NewMessageButton } from '@/components/chat/NewMessageButton';
```

**FlashList configuration** (copy from `members.tsx` lines 392-399, adapt for inverted chat):
```typescript
// From members.tsx — adapt: add inverted={true}, estimatedItemSize, onEndReached
<FlashList<ChatListItem>
  ref={listRef}
  data={flatMessages}          // newest-first array from useInfiniteQuery pages.flat()
  inverted={true}              // newest at bottom; "end" = top = older (Pitfall, RESEARCH.md)
  keyExtractor={(item) => item.id}
  renderItem={renderItem}
  estimatedItemSize={72}
  onEndReached={fetchPreviousPage}
  onEndReachedThreshold={0.3}
  ListHeaderComponent={
    isFetchingPreviousPage ? <ActivityIndicator /> : null
  }
  ListEmptyComponent={
    <EmptyState
      heading="No messages yet"
      body="Start the conversation. Talk about shared expenses and the ledger keeps itself up to date."
      primaryCTA={{ label: 'Invite people', onPress: () => router.push(`/groups/${id}/members`) }}
      secondaryLink={{ label: 'Add someone by name', onPress: () => router.push(`/groups/${id}/members`) }}
    />
  }
  testID="chat-list"
/>
```

**Loading / error guard** (copy from `members.tsx` lines 359-367):
```typescript
if (messagesQuery.isLoading) {
  return (
    <Screen title={groupName}>
      <View className="p-lg">
        <Text className="text-body text-text-secondary">Loading messages…</Text>
      </View>
    </Screen>
  );
}
```

**Delete confirmation** (copy `Modal` usage from `members.tsx` lines 402-416):
```typescript
<Modal
  visible={messageToDelete != null}
  title="Delete message?"
  body="This will remove the message for everyone. Expenses that cited this message will still show \"[source removed]\"."
  primaryLabel="Delete"
  primaryTone="destructive"
  destructive
  onConfirm={handleDeleteConfirm}
  onCancel={() => setMessageToDelete(null)}
  testID="delete-message-modal"
/>
```

---

### `.maestro/helpers/seed.ts` (test-utility, extend in-place)

**Analog:** `.maestro/helpers/seed.ts` (extend the `switch (action)` block; copy the existing `case` structure exactly)

**New cases to add** (copy the `seedGroup` case structure, lines 99-115):
```typescript
case 'seedMessage': {
  const groupName = envOr(payload, 'GROUP_NAME')!;
  const senderEmail = envOr(payload, 'SENDER_EMAIL')!;
  const body = envOr(payload, 'BODY') ?? 'Test message';
  const { data: group } = await supabase.from('groups').select('id').eq('name', groupName).single();
  const { data: member } = await supabase
    .from('group_members')
    .select('id')
    .eq('group_id', group?.id)
    .single(); // assumes sender is a member
  const messageId = crypto.randomUUID();
  const { error } = await supabase.from('messages').insert({
    id: messageId,
    group_id: group?.id,
    member_id: member?.id,
    body,
  });
  if (error) throw error;
  return { messageId };
}
case 'seedImageMessage': {
  // Similar to seedMessage but also inserts an attachments row.
  // Pattern: INSERT messages → INSERT attachments with message_id FK.
  // See seed.ts seedPlaceholder case (lines 116-143) for the two-step insert pattern.
}
```

Also extend `case 'resetDB'` to call a `truncate_phase2_test_tables` RPC (or extend Phase 1's RPC) that also truncates `messages_history`, `messages`, `attachments` in FK-safe order before the parent tables.

---

## Shared Patterns

### RLS-as-Sole-Authorization (all hooks)
**Source:** `lib/hooks/useGroups.ts` (line 8-13), `lib/hooks/useGroupMembers.ts` (line 9-12)
**Apply to:** `useMessages`, `useSendMessage`, `useEditMessage`, `useDeleteMessage`, `useUploadChatImage`

```typescript
// NO app-level .eq('user_id', ...) filter in any hook.
// RLS policies on messages/attachments/storage.objects do the scoping.
// Adding a client-side filter creates dual authorization that drifts from RLS.
```

### SECURITY DEFINER RPC for All Mutations
**Source:** `lib/hooks/useCreateGroup.ts` (lines 19-23), `lib/hooks/useDeletePlaceholder.ts` (lines 20-22)
**Apply to:** `useSendMessage`, `useEditMessage`, `useDeleteMessage`

```typescript
// Always: supabase.rpc('rpc_name', { p_param: value })
// Never: supabase.from('messages').insert() / .delete()
// Reason: RPC validates auth.uid(), sets server-side timestamps, prevents spoofing
```

### Error Propagation (all hooks)
**Source:** `lib/hooks/useGroups.ts` (lines 24-25), `lib/hooks/useCreateGroup.ts` (lines 22-24)
**Apply to:** All Phase 2 hooks

```typescript
// Errors propagate unchanged to the UI Toast/state layer — no wrapping:
const { data, error } = await supabase.rpc('send_message', params);
if (error) throw error;  // throw verbatim, not new Error(error.message)
```

### No Raw `<div>` / `window.` / `document.`
**Source:** `components/primitives/Avatar.tsx`, `components/primitives/Modal.tsx` (all use `View`, `Text`, `Pressable`)
**Apply to:** All Phase 2 components

All chat components use `View`, `Text`, `Pressable` from `react-native` — never bare HTML elements. ESLint rule from Phase 1 will fail the build on violations.

### Feather Icon Usage
**Source:** `components/primitives/Banner.tsx` (lines 3, 63-64)
**Apply to:** `ComposeBar`, `MessageBubble`, `AiMessageDecoration`

```typescript
import { Feather } from '@expo/vector-icons';
// Usage: <Feather name="send" size={20} color="#007AFF" />
// Icon names used in Phase 2: send, paperclip, clock, alert-circle, x, cpu
```

### NativeWind Class Pattern
**Source:** `components/primitives/Button.tsx` (lines 63-68 — array join), `components/primitives/Avatar.tsx` (lines 29-40 — style maps keyed by prop)
**Apply to:** `MessageBubble`, `TombstoneBubble`, `TimeSeparator`, `SenderLabel`

```typescript
// Conditional classes: array filter join (from Button.tsx lines 63-68)
const className = [
  'base-class another-class',
  condition ? 'conditional-class' : '',
].filter(Boolean).join(' ');

// Style map keyed by variant (from Avatar.tsx lines 29-40)
const bgByRole: Record<'own' | 'other' | 'ai', string> = {
  own: 'bg-accent',
  other: 'bg-secondary',
  ai: 'bg-ai-bubble',
};
```

### Test Mock Pattern for Supabase
**Source:** `lib/hooks/useGroups.test.ts` (lines 1-26), `test-utils/mock-supabase.ts`
**Apply to:** All Phase 2 hook tests

```typescript
// Jest mock pattern (copy from useGroups.test.ts lines 7-19):
let mockSupabase = makeMockSupabase();
jest.mock('@/lib/supabase', () => ({
  get supabase() { return mockSupabase; },
}));
// Phase 2 needs to extend makeMockSupabase() with a channel() mock:
// channel: jest.fn(() => ({ on: jest.fn().mockReturnThis(), subscribe: jest.fn() }))
```

### Mutation Test Pattern
**Source:** `lib/hooks/useCreateGroup.test.ts` (lines 17-25 — `makeWrapper` with `invalidateSpy`)
**Apply to:** `useSendMessage.test.ts`, `useEditMessage.test.ts`, `useDeleteMessage.test.ts`

```typescript
function makeWrapper() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const invalidateSpy = jest.spyOn(qc, 'invalidateQueries');
  const Wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: qc }, children);
  return { Wrapper, qc, invalidateSpy };
}
```

---

## No Analog Found

All Phase 2 files have analogs. However, two patterns are genuinely new to this codebase and the planner should pull from RESEARCH.md rather than copying from existing files:

| Pattern | File(s) | Data Flow | Reason |
|---|---|---|---|
| `useInfiniteQuery` with `InfiniteData` shape | `useMessages.ts` | streaming | No existing hook uses `useInfiniteQuery` — all Phase 1 hooks use flat `useQuery`. The `InfiniteData<Page[]>` shape for `setQueryData` has no codebase analog. Use RESEARCH.md Pattern 2 code examples verbatim. |
| Optimistic mutation with `onMutate`/`onError` rollback | `useSendMessage.ts` | request-response | Phase 1 mutations are all confirm-then-render. No `onMutate` + snapshot rollback exists anywhere. Use RESEARCH.md Pattern 3 code examples. |
| Supabase Realtime `channel().on(...).subscribe()` | `useMessages.ts` | event-driven | No existing file subscribes to Realtime channels. Use RESEARCH.md Pattern 2 code examples verbatim for the channel/subscribe/removeChannel lifecycle. |

---

## Metadata

**Analog search scope:** `lib/hooks/`, `lib/stores/`, `components/primitives/`, `app/(authenticated)/groups/[id]/`, `.maestro/helpers/`, `test-utils/`, `supabase/migrations/`
**Files scanned:** 25
**Pattern extraction date:** 2026-07-15
