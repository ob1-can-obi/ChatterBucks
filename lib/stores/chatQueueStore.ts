import { create } from 'zustand';

/**
 * chatQueueStore — offline message queue per D-07 (CONTEXT.md).
 *
 * When NetInfo.isConnected is false, useSendMessage pushes the pending send into this
 * store instead of calling the RPC. On reconnect, the OfflineBanner / chat screen
 * flushes the queue in insertion order — each queued message becomes a normal
 * useSendMessage.mutate() call (which then transitions queued → sending → sent/failed).
 *
 * Not persisted — offline drafts are lost on app restart. Matches iMessage behavior.
 * If persistence becomes a requirement, add `zustand/middleware/persist` and store the
 * queue in AsyncStorage (NOT SecureStore — messages are not auth credentials).
 */

export interface QueuedMessage {
  /** Client-generated UUID — the same one that will be passed to send_message RPC. */
  id: string;
  groupId: string;
  body: string;
  attachmentIds: string[];
  /** ISO-8601 timestamp captured when the send was attempted while offline. */
  queuedAt: string;
}

export interface ChatQueueState {
  queue: QueuedMessage[];
}

export interface ChatQueueActions {
  /** Append a queued message to the end of the queue. */
  enqueue: (msg: QueuedMessage) => void;
  /** Remove a queued message by id. No-op if id not present. */
  dequeue: (id: string) => void;
  /** Remove all queued messages for a group (e.g., user leaves group). */
  clearGroup: (groupId: string) => void;
}

export const useChatQueueStore = create<ChatQueueState & ChatQueueActions>((set) => ({
  queue: [],
  enqueue: (msg) => set((s) => ({ queue: [...s.queue, msg] })),
  dequeue: (id) => set((s) => ({ queue: s.queue.filter((m) => m.id !== id) })),
  clearGroup: (groupId) =>
    set((s) => ({ queue: s.queue.filter((m) => m.groupId !== groupId) })),
}));
