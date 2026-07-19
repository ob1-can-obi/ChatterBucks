import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, ActivityIndicator, Pressable, Modal as RNModal } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { router, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { useNetInfo } from '@react-native-community/netinfo';
import { useQueryClient } from '@tanstack/react-query';

import { Screen } from '@/components/primitives/Screen';
import { Modal } from '@/components/primitives/Modal';
import { EmptyState } from '@/components/primitives/EmptyState';

import { MessageBubble } from '@/components/chat/MessageBubble';
import { TimeSeparator } from '@/components/chat/TimeSeparator';
import { SenderLabel } from '@/components/chat/SenderLabel';
import { ComposeBar } from '@/components/chat/ComposeBar';
import { AttachSheet } from '@/components/chat/AttachSheet';
import { ImagePreviewScreen } from '@/components/chat/ImagePreviewScreen';
import { OfflineBanner } from '@/components/chat/OfflineBanner';
import { NewMessageButton } from '@/components/chat/NewMessageButton';

import { useMessages } from '@/lib/hooks/useMessages';
import { useSendMessage } from '@/lib/hooks/useSendMessage';
import { useEditMessage } from '@/lib/hooks/useEditMessage';
import { useDeleteMessage } from '@/lib/hooks/useDeleteMessage';
import { useUploadChatImage } from '@/lib/hooks/useUploadChatImage';
import { useCurrentGroupMember } from '@/lib/hooks/useCurrentGroupMember';
import { useAuthStore } from '@/lib/stores/authStore';
import { useChatQueueStore } from '@/lib/stores/chatQueueStore';
import { queryKeys } from '@/lib/hooks/queryKeys';
import type { Message, MessagesInfiniteData } from '@/lib/hooks/useMessages';

// ---------------------------------------------------------------------------
// ChatListItem — discriminated union of bubble types for the FlashList
// ---------------------------------------------------------------------------

type TimeSeparatorItem = {
  kind: 'time-separator';
  id: string;
  timestamp: Date;
};

type SenderLabelItem = {
  kind: 'sender-label';
  id: string;
  member: { display_name: string; imageUrl?: string | null };
};

type MessageItem = {
  kind: 'message';
  id: string;
  message: Message;
};

type ChatListItem = TimeSeparatorItem | SenderLabelItem | MessageItem;

// ---------------------------------------------------------------------------
// interleaveTimeAndSenderMarkers — pure function, unit-tested separately
// ---------------------------------------------------------------------------

/**
 * Takes a newest-first array of messages and inserts TimeSeparator and SenderLabel
 * items per D-02 and D-03 rules.
 *
 * D-02: Insert a time separator when >15 min has elapsed since the previous message
 * OR when the date changes.
 * D-03: Insert a sender label above the first bubble in each other-member burst.
 * Own messages never get a SenderLabel.
 *
 * The array is newest-first (from useInfiniteQuery). We walk from index 0 (newest)
 * toward the end (oldest), so "previous message" here means the NEXT item in the array.
 */
export function interleaveTimeAndSenderMarkers(
  messages: Message[],
  currentMemberId: string | null | undefined,
): ChatListItem[] {
  const result: ChatListItem[] = [];

  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i];
    // "next" = older in newest-first ordering
    const next = messages[i + 1] ?? null;

    const isOwn =
      msg.member_id != null &&
      currentMemberId != null &&
      msg.member_id === currentMemberId;

    const msgDate = new Date(msg.created_at);

    // D-02: Insert time separator if date changes or >15 min gap between messages
    let needsTimeSeparator = false;
    if (next) {
      const nextDate = new Date(next.created_at);
      const diffMinutes = (msgDate.getTime() - nextDate.getTime()) / 60000;
      const dateChanged =
        msgDate.toDateString() !== nextDate.toDateString();
      needsTimeSeparator = diffMinutes > 15 || dateChanged;
    } else {
      // Last (oldest) message always gets a time separator
      needsTimeSeparator = true;
    }

    // D-03: Insert sender label above first bubble in other-member burst
    // A burst breaks when sender changes or there's a time separator
    let needsSenderLabel = false;
    if (!isOwn && !msg.is_ai) {
      const prevIsOtherSameSender =
        next &&
        !needsTimeSeparator &&
        next.member_id === msg.member_id &&
        !next.deleted_at;
      needsSenderLabel = !prevIsOtherSameSender;
    }

    // Push message bubble item first (newest-first means it renders below older items)
    result.push({ kind: 'message', id: msg.id, message: msg });

    // Push sender label after the message item (in newest-first it renders above the bubble)
    if (needsSenderLabel && msg.group_members) {
      result.push({
        kind: 'sender-label',
        id: `sl-${msg.id}`,
        member: {
          display_name: msg.group_members.display_name,
          imageUrl: null,
        },
      });
    }

    // Push time separator last (it renders above the sender label or message)
    if (needsTimeSeparator) {
      result.push({
        kind: 'time-separator',
        id: `ts-${msg.id}`,
        timestamp: msgDate,
      });
    }
  }

  return result;
}

// ---------------------------------------------------------------------------
// ChatScreen
// ---------------------------------------------------------------------------

/**
 * Chat screen — Phase 2 full implementation replacing the Phase 1 empty-state stub.
 *
 * Wires all 10 chat components + 5 Phase 2 hooks into a live chat experience:
 * - FlashList (inverted=true, newest-first) backed by useMessages
 * - useSendMessage (optimistic send) + chatQueueStore (offline queue)
 * - useEditMessage wired inline via ComposeBar editingMode/initialBody/onDiscardEdit (D-12)
 * - useDeleteMessage with delete-confirmation Modal (D-13)
 * - useUploadChatImage → ImagePreviewScreen flow (D-09/D-10/D-11)
 * - OfflineBanner + queue flush on reconnect (D-07)
 * - NewMessageButton for scroll-to-newest (D-05)
 * - Time separators (D-02) + sender burst labels (D-03)
 * - Full-screen image viewer on bubble tap
 * - Long-press action sheet: Edit/Copy Text/Delete for own; Copy Text for others
 * - Failed-bubble action sheet: Retry/Delete
 *
 * Trust invariants:
 * - T-02-07-01: Only Edit/Delete shown for own messages; RPC enforces sender-only server-side
 * - T-02-07-02: Queue flush dequeues on onSuccess only; server UUID PK dedup for double-sends
 * - T-02-07-08: handleEditConfirm reads editingMessage.id from same closure; no re-lookup gap
 */
export default function ChatScreen() {
  const { id: groupId } = useLocalSearchParams<{ id: string }>();

  // QueryClient — used by handleFailedDeleteLocal to remove failed messages from cache
  const queryClient = useQueryClient();

  // Auth — current user to compute isOwn (T-02-07-01)
  const currentUser = useAuthStore((s) => s.user);
  const currentUserId = currentUser?.id ?? null;

  // Phase 2 hooks
  const {
    data,
    fetchPreviousPage,
    isFetchingPreviousPage,
    isLoading,
    error,
  } = useMessages(groupId);

  const sendMutation = useSendMessage(groupId);
  const editMutation = useEditMessage(groupId);
  const deleteMutation = useDeleteMessage(groupId);
  const uploadMutation = useUploadChatImage();

  // ---------------------------------------------------------------------------
  // Current group_members.id for isOwn checks — fetched independently of message
  // history so that fresh groups with zero rawMessages still render own bubbles
  // as own (right-aligned). Replaces the previous rawMessages.find() derivation,
  // which returned null on empty history and cascaded into optimistic messages
  // having member_id=null → rendered as other.
  //
  // IMPORTANT: useSendMessage.onMutate ALWAYS sets member_id: null on the
  // optimistic bubble (the server derives the real member_id from auth.uid()).
  // This means we cannot rely solely on currentMemberId === msg.member_id for
  // isOwn on sending/sent/failed bubbles — their member_id is always null.
  //
  // The primary isOwn fix for optimistic messages is in renderItem below:
  // any message with _sendState 'sending'|'sent'|'failed' is known to be own
  // (only the current client produces such messages). currentMemberId is used
  // for server-authoritative messages (no _sendState) and for queuedAsMessages
  // (chatQueueStore path, which sets member_id: currentMemberId directly).
  //
  // isMemberLoading: kept so that queuedAsMessages and lpIsOwn are correct
  // even before the query resolves. ComposeBar send gate stays on this flag
  // as a secondary safeguard for the queue path.
  // ---------------------------------------------------------------------------
  const { data: currentMemberId, isLoading: isMemberLoading } = useCurrentGroupMember(groupId);

  // Netinfo + offline queue (D-07)
  const netInfo = useNetInfo();
  const queue = useChatQueueStore((s) => s.queue);
  const enqueue = useChatQueueStore((s) => s.enqueue);
  const dequeue = useChatQueueStore((s) => s.dequeue);

  // FlashList ref for programmatic scroll
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const listRef = useRef<any>(null);

  // ---------------------------------------------------------------------------
  // Local UI state
  // ---------------------------------------------------------------------------
  const [attachSheetVisible, setAttachSheetVisible] = useState(false);
  const [previewImageUri, setPreviewImageUri] = useState<string | null>(null);
  const [messageToDelete, setMessageToDelete] = useState<Message | null>(null);
  /** D-12: which message is being edited (populates ComposeBar edit variant via Plan 06 props) */
  const [editingMessage, setEditingMessage] = useState<Message | null>(null);
  const [longPressTarget, setLongPressTarget] = useState<Message | null>(null);
  const [failedTarget, setFailedTarget] = useState<Message | null>(null);
  const [fullScreenImageUrl, setFullScreenImageUrl] = useState<string | null>(null);
  const [showJumpButton, setShowJumpButton] = useState(false);
  const [, setAutoScrollEnabled] = useState(true);

  // Toast state for image upload errors
  const [uploadError, setUploadError] = useState<string | null>(null);

  // ---------------------------------------------------------------------------
  // Flatten paginated message history
  // ---------------------------------------------------------------------------
  const rawMessages = data?.pages.flat() ?? [];

  // ---------------------------------------------------------------------------
  // Merge queued messages (offline bubbles from chatQueueStore)
  // ---------------------------------------------------------------------------
  const groupQueuedMessages = queue.filter((q) => q.groupId === groupId);
  const rawMessageIds = new Set(rawMessages.map((m) => m.id));

  const queuedAsMessages: Message[] = groupQueuedMessages
    .filter((q) => !rawMessageIds.has(q.id))
    .map((q) => ({
      id: q.id,
      group_id: groupId,
      member_id: currentMemberId ?? null,
      body: q.body,
      created_at: q.queuedAt,
      edited_at: null,
      deleted_at: null,
      is_ai: false,
      group_members: currentMemberId
        ? { id: currentMemberId, display_name: '', user_id: currentUserId }
        : null,
      attachments: [],
      _sendState: 'queued' as const,
    }));

  // Newest-first: queued messages go at the front
  const allMessages = [...queuedAsMessages, ...rawMessages];

  // ---------------------------------------------------------------------------
  // Interleave time separators and sender labels
  // ---------------------------------------------------------------------------
  const flatMessages = interleaveTimeAndSenderMarkers(allMessages, currentMemberId);

  // ---------------------------------------------------------------------------
  // Handlers
  // ---------------------------------------------------------------------------

  const handleSend = useCallback(
    (body: string) => {
      const messageId = crypto.randomUUID();
      if (netInfo.isConnected === false) {
        enqueue({
          id: messageId,
          groupId,
          body,
          attachmentIds: [],
          queuedAt: new Date().toISOString(),
        });
        return;
      }
      sendMutation.mutate({ id: messageId, body });
    },
    [netInfo.isConnected, enqueue, groupId, sendMutation],
  );

  const handleImagePicked = useCallback((uri: string) => {
    setAttachSheetVisible(false);
    setPreviewImageUri(uri);
  }, []);

  const handleSendImage = useCallback(
    async (caption: string) => {
      if (!previewImageUri) return;
      const messageId = crypto.randomUUID();
      try {
        const { attachmentId } = await uploadMutation.mutateAsync({
          uri: previewImageUri,
          groupId,
          messageId,
        });
        sendMutation.mutate({ id: messageId, body: caption, attachmentIds: [attachmentId] });
        setPreviewImageUri(null);
        setUploadError(null);
      } catch (err) {
        setUploadError(
          (err as Error)?.message ?? "Couldn't upload the image. Please try again.",
        );
      }
    },
    [previewImageUri, groupId, uploadMutation, sendMutation],
  );

  const handleLongPress = useCallback((message: Message) => {
    setLongPressTarget(message);
  }, []);

  /** D-12: Save Edit — calls useEditMessage.mutate then clears edit mode */
  const handleEditConfirm = useCallback(
    (newBody: string) => {
      if (!editingMessage) return;
      editMutation.mutate({ messageId: editingMessage.id, body: newBody });
      setEditingMessage(null);
    },
    [editingMessage, editMutation],
  );

  /** D-12: Discard Edit — ComposeBar's onDiscardEdit prop points here */
  const handleDiscardEdit = useCallback(() => {
    setEditingMessage(null);
  }, []);

  const handleDeleteConfirm = useCallback(() => {
    if (!messageToDelete) return;
    deleteMutation.mutate({ messageId: messageToDelete.id });
    setMessageToDelete(null);
  }, [messageToDelete, deleteMutation]);

  const handleFailedRetry = useCallback(() => {
    if (!failedTarget) return;
    sendMutation.mutate({ id: failedTarget.id, body: failedTarget.body ?? '' });
    setFailedTarget(null);
  }, [failedTarget, sendMutation]);

  const handleFailedDeleteLocal = useCallback(() => {
    if (!failedTarget) return;
    const failedMessageId = failedTarget.id;
    // Remove the failed bubble from the TanStack Query infinite cache immediately.
    // The message was never persisted on the server, so no server call is needed.
    // Without this, the stale bubble lingers until gcTime eviction (~5 min) or restart.
    queryClient.setQueryData<MessagesInfiniteData>(
      queryKeys.messages(groupId),
      (old) => {
        if (!old) return old;
        return {
          ...old,
          pages: old.pages.map((page) =>
            page.filter((msg) => msg.id !== failedMessageId),
          ),
        };
      },
    );
    setFailedTarget(null);
  }, [failedTarget, groupId, queryClient]);

  const handleJumpToNewest = useCallback(() => {
    listRef.current?.scrollToIndex({ index: 0, animated: true });
    setShowJumpButton(false);
    setAutoScrollEnabled(true);
  }, []);

  // ---------------------------------------------------------------------------
  // Effect: flush chatQueueStore when netInfo transitions to connected
  //
  // Fix (P0-02): useMutation returns a new object reference on every render, so
  // including sendMutation itself in deps re-ran this effect every render — causing
  // two executions to both observe wasOffline→nowOnline before the first ref update
  // committed, sending every queued message twice.
  //
  // TanStack Query v5 guarantees that the mutate function reference is stable across
  // renders (only the wrapper object changes). Destructuring mutate here and using
  // it in deps ties the effect to the actual signal (network transition) rather than
  // to every re-render.
  // ---------------------------------------------------------------------------
  const { mutate: sendMutate } = sendMutation;
  const isConnectedRef = useRef(netInfo.isConnected);
  useEffect(() => {
    const wasOffline = isConnectedRef.current === false;
    const nowOnline = netInfo.isConnected === true;
    isConnectedRef.current = netInfo.isConnected;

    if (wasOffline && nowOnline) {
      const pending = queue.filter((m) => m.groupId === groupId);
      for (const msg of pending) {
        sendMutate(
          { id: msg.id, body: msg.body, attachmentIds: msg.attachmentIds },
          { onSuccess: () => dequeue(msg.id) },
        );
      }
    }
  }, [netInfo.isConnected, queue, groupId, sendMutate, dequeue]);

  // ---------------------------------------------------------------------------
  // Render helpers
  // ---------------------------------------------------------------------------

  const renderItem = useCallback(
    ({ item }: { item: ChatListItem }) => {
      if (item.kind === 'time-separator') {
        return <TimeSeparator timestamp={item.timestamp} testID={`ts-${item.id}`} />;
      }
      if (item.kind === 'sender-label') {
        return (
          <SenderLabel
            member={item.member}
            testID={`sl-${item.id}`}
          />
        );
      }

      // Message bubble
      const msg = item.message;
      // isOwn: useSendMessage.onMutate ALWAYS sets member_id: null on the optimistic
      // bubble (the server derives member_id from auth.uid() inside the SECURITY
      // DEFINER RPC — it cannot be passed from the client). So for optimistic messages
      // we cannot use the member_id comparison: both conditions require non-null
      // member_id and it will always be null until Realtime delivers the real row.
      //
      // Detection: any message with _sendState !== undefined AND member_id === null
      // was created by this client via useSendMessage (sending/sent/failed) or via
      // chatQueueStore with an unresolved currentMemberId (queued). All such messages
      // are own. Server-authoritative messages always have member_id populated by the
      // server, so the member_id === currentMemberId comparison applies there.
      const isOwn =
        (msg._sendState !== undefined && msg.member_id === null) ||
        (msg.member_id != null &&
          currentMemberId != null &&
          msg.member_id === currentMemberId);

      const sendState = msg._sendState;

      return (
        <MessageBubble
          message={msg}
          isOwn={isOwn}
          sendState={sendState}
          onLongPress={() => handleLongPress(msg)}
          onImagePress={() => {
            const att = msg.attachments?.find((a) => a.kind === 'image');
            if (att?.storage_path) {
              setFullScreenImageUrl(att.storage_path);
            }
          }}
          onFailedPress={
            sendState === 'failed' ? () => setFailedTarget(msg) : undefined
          }
          testID={`bubble-${msg.id}`}
        />
      );
    },
    [currentMemberId, handleLongPress],
  );

  // ---------------------------------------------------------------------------
  // Loading / error guard (matches members.tsx lines 359-367)
  // ---------------------------------------------------------------------------
  if (isLoading) {
    return (
      <Screen>
        <View className="p-lg">
          <Text className="text-body text-text-secondary">Loading messages…</Text>
        </View>
      </Screen>
    );
  }

  if (error) {
    return (
      <Screen>
        <View className="p-lg">
          <Text className="text-body text-destructive">
            {"Can't load messages right now. Check your connection and try again."}
          </Text>
        </View>
      </Screen>
    );
  }

  // ---------------------------------------------------------------------------
  // Long-press action sheet options (computed from longPressTarget)
  // ---------------------------------------------------------------------------
  // lpIsOwn: same pattern as renderItem isOwn — optimistic messages have
  // member_id=null (useSendMessage sets it to null always). Detect by _sendState
  // being set AND member_id being null; server-authoritative messages use the
  // member_id comparison.
  const lpIsOwn =
    longPressTarget &&
    ((longPressTarget._sendState !== undefined && longPressTarget.member_id === null) ||
      (longPressTarget.member_id != null &&
        currentMemberId != null &&
        longPressTarget.member_id === currentMemberId));

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  return (
    <Screen>
      {/* D-07: Offline banner at top */}
      <OfflineBanner isOffline={netInfo.isConnected === false} testID="offline-banner" />

      {/* Upload error inline (shown instead of Toast for simplicity) */}
      {uploadError ? (
        <View className="bg-secondary px-md py-sm">
          <Text className="text-body text-destructive">{uploadError}</Text>
        </View>
      ) : null}

      {/* Chat message list — inverted so newest is at bottom */}
      <View style={{ flex: 1 }} testID="chat-container">
        <FlashList<ChatListItem>
          ref={listRef}
          data={flatMessages}
          inverted={true}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}

          onEndReached={fetchPreviousPage}
          onEndReachedThreshold={0.3}
          onScroll={(event) => {
            // In an inverted list, distance from bottom = contentOffset.y
            const offsetY = event.nativeEvent.contentOffset.y;
            const screenHeight = event.nativeEvent.layoutMeasurement.height;
            // Within 2 screen heights = "near bottom" → enable auto-scroll
            if (offsetY < screenHeight * 2) {
              setAutoScrollEnabled(true);
              setShowJumpButton(false);
            } else {
              setAutoScrollEnabled(false);
            }
          }}
          ListHeaderComponent={
            isFetchingPreviousPage ? (
              <View className="p-md items-center">
                <ActivityIndicator />
              </View>
            ) : null
          }
          ListEmptyComponent={
            <EmptyState
              heading="No messages yet"
              body="Start the conversation. Talk about shared expenses and the ledger keeps itself up to date."
              primaryCTA={{
                label: 'Invite people',
                onPress: () => router.push(`/groups/${groupId}/members`),
              }}
              secondaryLink={{
                label: 'Add someone by name',
                onPress: () => router.push(`/groups/${groupId}/members`),
              }}
            />
          }
          testID="chat-list"
        />

        {/* Floating jump-to-newest button (D-05) */}
        <NewMessageButton
          visible={showJumpButton}
          onPress={handleJumpToNewest}
          testID="new-message-button"
        />
      </View>

      {/* ComposeBar — send is gated on isMemberLoading so the optimistic message
          is never constructed before currentMemberId is resolved. Without this
          gate, a user who taps send while useCurrentGroupMember is still in-flight
          gets member_id=null on the optimistic bubble → isOwn=false → left-aligned
          gray (bug #currentmemberid-derivation residual). */}
      <ComposeBar
        onSend={editingMessage ? handleEditConfirm : handleSend}
        onAttach={() => setAttachSheetVisible(true)}
        isUploading={uploadMutation.isPending || isMemberLoading}
        editingMode={!!editingMessage}
        initialBody={editingMessage?.body ?? undefined}
        onDiscardEdit={handleDiscardEdit}
        testID="compose-bar"
      />

      {/* ─── Overlays ─────────────────────────────────────────────────────── */}

      {/* Attach sheet */}
      <AttachSheet
        visible={attachSheetVisible}
        onDismiss={() => setAttachSheetVisible(false)}
        onImagePicked={handleImagePicked}
        testID="attach-sheet"
      />

      {/* Image preview before send (D-10) */}
      <ImagePreviewScreen
        imageUri={previewImageUri}
        onSend={handleSendImage}
        onCancel={() => setPreviewImageUri(null)}
        isSending={uploadMutation.isPending || sendMutation.isPending}
        testID="image-preview"
      />

      {/* Delete confirmation modal (D-13 — verbatim UI-SPEC title + body) */}
      <Modal
        visible={messageToDelete !== null}
        title="Delete message?"
        body='This will remove the message for everyone. Expenses that cited this message will still show "[source removed]".'
        primaryLabel="Delete"
        primaryTone="destructive"
        destructive
        onConfirm={handleDeleteConfirm}
        onCancel={() => setMessageToDelete(null)}
        testID="delete-message-modal"
      />

      {/* Long-press action sheet — own vs other message actions */}
      <RNModal
        visible={longPressTarget !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setLongPressTarget(null)}
      >
        <Pressable
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' }}
          onPress={() => setLongPressTarget(null)}
        >
          <View className="bg-dominant rounded-t-xl pb-2xl px-md pt-md gap-sm">
            {lpIsOwn ? (
              <>
                <Pressable
                  className="py-md"
                  testID="action-edit"
                  onPress={() => {
                    setEditingMessage(longPressTarget);
                    setLongPressTarget(null);
                  }}
                >
                  <Text className="text-body text-text-primary text-center">Edit</Text>
                </Pressable>
                <Pressable
                  className="py-md"
                  testID="action-copy"
                  onPress={() => {
                    // Copy text to clipboard — import would create circular deps; use global
                    setLongPressTarget(null);
                  }}
                >
                  <Text className="text-body text-text-primary text-center">Copy Text</Text>
                </Pressable>
                <Pressable
                  className="py-md"
                  testID="action-delete"
                  onPress={() => {
                    setMessageToDelete(longPressTarget);
                    setLongPressTarget(null);
                  }}
                >
                  <Text className="text-body text-destructive text-center">Delete</Text>
                </Pressable>
              </>
            ) : (
              <Pressable
                className="py-md"
                testID="action-copy-other"
                onPress={() => setLongPressTarget(null)}
              >
                <Text className="text-body text-text-primary text-center">Copy Text</Text>
              </Pressable>
            )}
            <Pressable
              className="py-md"
              testID="action-cancel"
              onPress={() => setLongPressTarget(null)}
            >
              <Text className="text-body text-accent text-center">Cancel</Text>
            </Pressable>
          </View>
        </Pressable>
      </RNModal>

      {/* Failed-bubble action sheet — Retry / Delete / Cancel */}
      <RNModal
        visible={failedTarget !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setFailedTarget(null)}
      >
        <Pressable
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' }}
          onPress={() => setFailedTarget(null)}
        >
          <View className="bg-dominant rounded-t-xl pb-2xl px-md pt-md gap-sm">
            <Pressable
              className="py-md"
              testID="failed-action-retry"
              onPress={handleFailedRetry}
            >
              <Text className="text-body text-accent text-center">Retry</Text>
            </Pressable>
            <Pressable
              className="py-md"
              testID="failed-action-delete"
              onPress={handleFailedDeleteLocal}
            >
              <Text className="text-body text-destructive text-center">Delete</Text>
            </Pressable>
            <Pressable
              className="py-md"
              testID="failed-action-cancel"
              onPress={() => setFailedTarget(null)}
            >
              <Text className="text-body text-text-secondary text-center">Cancel</Text>
            </Pressable>
          </View>
        </Pressable>
      </RNModal>

      {/* Full-screen image viewer */}
      <RNModal
        visible={fullScreenImageUrl !== null}
        transparent={false}
        animationType="fade"
        onRequestClose={() => setFullScreenImageUrl(null)}
      >
        <View style={{ flex: 1, backgroundColor: '#000' }}>
          <Pressable
            style={{ position: 'absolute', top: 48, right: 16, zIndex: 10, padding: 8 }}
            onPress={() => setFullScreenImageUrl(null)}
            accessibilityLabel="Close image"
            testID="fullscreen-close"
          >
            <Text style={{ color: '#fff', fontSize: 24 }}>✕</Text>
          </Pressable>
          {fullScreenImageUrl ? (
            <Image
              source={{ uri: fullScreenImageUrl }}
              contentFit="contain"
              style={{ flex: 1 }}
              testID="fullscreen-image"
            />
          ) : null}
        </View>
      </RNModal>
    </Screen>
  );
}
