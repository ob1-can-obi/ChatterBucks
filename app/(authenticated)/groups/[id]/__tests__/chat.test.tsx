/**
 * chat.test.tsx — Integration tests for the Phase 2 live chat screen.
 *
 * Tests 1-12 per Plan 07 spec. All Phase 2 hooks are mocked (screen integration
 * test, not hook unit test). Phase 1 primitives render real implementations.
 */

/* eslint-disable import/first -- jest.mock blocks must precede screen import */
import React from 'react';
import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { render } from '@/test-utils/render';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render as rtlRender } from '@testing-library/react-native';
import { queryKeys } from '@/lib/hooks/queryKeys';
import type { MessagesInfiniteData } from '@/lib/hooks/useMessages';

// ─── FlashList mock (same pattern as members.test.tsx) ───────────────────────
jest.mock('@shopify/flash-list', () => {
  const RN = jest.requireActual('react-native');
  const ReactLib = jest.requireActual('react');
  return {
    FlashList: function MockFlashList({
      data,
      renderItem,
      ListEmptyComponent,
      testID,
    }: {
      data: unknown[];
      renderItem: ({ item }: { item: unknown }) => unknown;
      ListEmptyComponent?: unknown;
      testID?: string;
    }) {
      if (!data || data.length === 0) {
        return ReactLib.createElement(
          RN.View,
          { testID: testID ?? 'chat-list' },
          ListEmptyComponent ?? null,
        );
      }
      return ReactLib.createElement(
        RN.View,
        { testID: testID ?? 'chat-list' },
        data.map((item, index) =>
          ReactLib.createElement(
            RN.View,
            { key: index, testID: `flash-list-item-${index}` },
            renderItem({ item }),
          ),
        ),
      );
    },
  };
});

// ─── Route mock ──────────────────────────────────────────────────────────────
jest.mock('expo-router', () => ({
  router: { replace: jest.fn(), push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({ id: 'group-123' }),
}));

// ─── Auth store ──────────────────────────────────────────────────────────────
jest.mock('@/lib/stores/authStore', () => ({
  useAuthStore: (selector: (s: { user: { id: string } | null }) => unknown) =>
    selector({ user: { id: 'user-alice' } }),
}));

// ─── Chat queue store ─────────────────────────────────────────────────────────
const mockEnqueue = jest.fn();
const mockDequeue = jest.fn();
let mockQueue: { id: string; groupId: string; body: string; attachmentIds: string[]; queuedAt: string }[] = [];

jest.mock('@/lib/stores/chatQueueStore', () => ({
  useChatQueueStore: (selector: (s: {
    queue: typeof mockQueue;
    enqueue: typeof mockEnqueue;
    dequeue: typeof mockDequeue;
  }) => unknown) =>
    selector({ queue: mockQueue, enqueue: mockEnqueue, dequeue: mockDequeue }),
}));

// ─── Netinfo ─────────────────────────────────────────────────────────────────
let mockIsConnected: boolean | null = true;
jest.mock('@react-native-community/netinfo', () => ({
  useNetInfo: () => ({ isConnected: mockIsConnected }),
}));

// ─── Phase 2 hooks ───────────────────────────────────────────────────────────
const mockFetchPreviousPage = jest.fn();
const mockSendMutate = jest.fn();
const mockEditMutate = jest.fn();
const mockDeleteMutate = jest.fn();
const mockUploadMutateAsync = jest.fn(async () => ({
  storagePath: 'group-123/msg-001/photo.jpg',
  attachmentId: 'att-001',
}));

type MockMessage = {
  id: string;
  group_id: string;
  member_id: string | null;
  body: string;
  created_at: string;
  edited_at: string | null;
  deleted_at: string | null;
  is_ai: boolean;
  _sendState?: 'sent' | 'sending' | 'failed' | 'queued';
  group_members: { id: string; display_name: string; user_id: string } | null;
  attachments: { id: string; storage_path: string; kind: string }[];
};

// Default: no messages (empty state)
let mockMessages: MockMessage[] = [];
let mockIsLoading = false;
let mockError: Error | null = null;

// Stable current-user group_members.id — Alice's member row. Formerly derived
// from rawMessages via a scan (bug #currentmemberid-derivation); now provided by
// the dedicated useCurrentGroupMember hook and mocked here for all tests.
let mockCurrentMemberId: string | null = 'member-alice';

// Controls whether useCurrentGroupMember reports it is still resolving.
// When true, ComposeBar's send button is disabled (isUploading gate). Tests that
// need the send button enabled (the majority) leave this at the default false.
let mockIsMemberLoading = false;

jest.mock('@/lib/hooks/useMessages', () => ({
  useMessages: () => ({
    data: mockMessages.length > 0 ? { pages: [mockMessages], pageParams: [undefined] } : undefined,
    fetchPreviousPage: mockFetchPreviousPage,
    isFetchingPreviousPage: false,
    isLoading: mockIsLoading,
    error: mockError,
  }),
}));

jest.mock('@/lib/hooks/useCurrentGroupMember', () => ({
  useCurrentGroupMember: () => ({
    data: mockCurrentMemberId,
    isLoading: mockIsMemberLoading,
    error: null,
  }),
}));

jest.mock('@/lib/hooks/useSendMessage', () => ({
  useSendMessage: () => ({
    mutate: mockSendMutate,
    mutateAsync: jest.fn(),
    isPending: false,
  }),
}));

jest.mock('@/lib/hooks/useEditMessage', () => ({
  useEditMessage: () => ({
    mutate: mockEditMutate,
    mutateAsync: jest.fn(),
    isPending: false,
  }),
}));

jest.mock('@/lib/hooks/useDeleteMessage', () => ({
  useDeleteMessage: () => ({
    mutate: mockDeleteMutate,
    mutateAsync: jest.fn(),
    isPending: false,
  }),
}));

jest.mock('@/lib/hooks/useUploadChatImage', () => ({
  useUploadChatImage: () => ({
    mutate: jest.fn(),
    mutateAsync: mockUploadMutateAsync,
    isPending: false,
  }),
}));

jest.mock('@/lib/hooks/useSignedImageUrl', () => ({
  useSignedImageUrl: () => ({ data: 'https://signed-url.example.com/photo.jpg' }),
}));

// ─── Import component AFTER all mocks ────────────────────────────────────────
import ChatScreen from '@/app/(authenticated)/groups/[id]/chat';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function makeMessage(overrides: Partial<MockMessage> = {}): MockMessage {
  return {
    id: 'msg-001',
    group_id: 'group-123',
    member_id: 'member-alice',
    body: 'Hello from Alice',
    created_at: new Date().toISOString(),
    edited_at: null,
    deleted_at: null,
    is_ai: false,
    _sendState: 'sent',
    group_members: { id: 'member-alice', display_name: 'Alice', user_id: 'user-alice' },
    attachments: [],
    ...overrides,
  };
}

// ─── Tests ───────────────────────────────────────────────────────────────────

beforeEach(() => {
  mockMessages = [];
  mockIsLoading = false;
  mockError = null;
  mockIsConnected = true;
  mockQueue = [];
  mockCurrentMemberId = 'member-alice';
  mockIsMemberLoading = false;
  jest.clearAllMocks();
});

// Test 1: Loading state
describe('Test 1: Loading state', () => {
  it('renders "Loading messages…" when isLoading=true', () => {
    mockIsLoading = true;
    const { getByText } = render(<ChatScreen />);
    expect(getByText('Loading messages…')).toBeTruthy();
  });
});

// Test 2: Empty state
describe('Test 2: Empty state', () => {
  it('renders EmptyState with heading "No messages yet" when no messages', () => {
    const { getByText } = render(<ChatScreen />);
    expect(getByText('No messages yet')).toBeTruthy();
  });
});

// Test 3: Messages render as bubbles
describe('Test 3: Messages render', () => {
  it('renders message body text from the FlashList data', () => {
    mockMessages = [makeMessage({ body: 'Hello world' })];
    const { getByText } = render(<ChatScreen />);
    expect(getByText('Hello world')).toBeTruthy();
  });
});

// Test 4: Send message
describe('Test 4: Send message', () => {
  it('calls useSendMessage.mutate when compose bar sends a message', async () => {
    const { getByTestId } = render(<ChatScreen />);
    const input = getByTestId('compose-bar-input');
    const sendBtn = getByTestId('compose-bar-send');

    fireEvent.changeText(input, 'My new message');
    await act(async () => { fireEvent.press(sendBtn); });

    expect(mockSendMutate).toHaveBeenCalledWith(
      expect.objectContaining({ body: 'My new message' }),
    );
  });
});

// Test 5: Long-press own message opens action sheet with Edit + Copy Text + Delete
describe('Test 5: Long-press own message', () => {
  it('shows Edit, Copy Text, and Delete for own messages', async () => {
    mockMessages = [makeMessage({ id: 'msg-own', body: 'Mine' })];
    const { getByTestId, getByText } = render(<ChatScreen />);
    const bubble = getByTestId('bubble-msg-own-pressable');

    await act(async () => { fireEvent(bubble, 'longPress'); });

    expect(getByText('Edit')).toBeTruthy();
    expect(getByText('Copy Text')).toBeTruthy();
    expect(getByText('Delete')).toBeTruthy();
  });
});

// Test 6: Long-press other message shows Copy Text only
describe('Test 6: Long-press other message', () => {
  it('shows only Copy Text for other member messages (no Edit/Delete)', async () => {
    mockMessages = [
      makeMessage({
        id: 'msg-bob',
        body: "Bob's message",
        member_id: 'member-bob',
        group_members: { id: 'member-bob', display_name: 'Bob', user_id: 'user-bob' },
      }),
    ];
    const { getByTestId, getByText, queryByText } = render(<ChatScreen />);
    const bubble = getByTestId('bubble-msg-bob-pressable');

    await act(async () => { fireEvent(bubble, 'longPress'); });

    expect(getByText('Copy Text')).toBeTruthy();
    expect(queryByText('Edit')).toBeNull();
    expect(queryByText('Delete')).toBeNull();
  });
});

// Test 7: Delete confirmation modal → useDeleteMessage.mutate called
describe('Test 7: Delete flow', () => {
  it('opens delete modal on Delete tap, calls useDeleteMessage.mutate on confirm', async () => {
    mockMessages = [makeMessage({ id: 'msg-del', body: 'Delete me' })];
    const { getByTestId, getByText } = render(<ChatScreen />);

    // Long-press to open action sheet
    const bubble = getByTestId('bubble-msg-del-pressable');
    await act(async () => { fireEvent(bubble, 'longPress'); });

    // Tap Delete
    await act(async () => { fireEvent.press(getByText('Delete')); });

    // Modal should appear with verbatim title
    expect(getByText('Delete message?')).toBeTruthy();

    // Confirm delete
    const confirmBtn = getByTestId('delete-message-modal-primary');
    await act(async () => { fireEvent.press(confirmBtn); });

    expect(mockDeleteMutate).toHaveBeenCalledWith({ messageId: 'msg-del' });
  });
});

// Test 8: Offline state — OfflineBanner + messages go to queue
describe('Test 8: Offline state', () => {
  it('renders OfflineBanner and queues messages when offline', async () => {
    mockIsConnected = false;
    const { getByTestId } = render(<ChatScreen />);

    // OfflineBanner should be visible
    expect(getByTestId('offline-banner')).toBeTruthy();

    // Send a message — should go to queue, not sendMutation
    const input = getByTestId('compose-bar-input');
    fireEvent.changeText(input, 'Offline message');
    await act(async () => {
      fireEvent.press(getByTestId('compose-bar-send'));
    });

    expect(mockEnqueue).toHaveBeenCalledWith(
      expect.objectContaining({ body: 'Offline message', groupId: 'group-123' }),
    );
    expect(mockSendMutate).not.toHaveBeenCalled();
  });
});

// Test 9: Reconnect flushes queue
describe('Test 9: Queue flush on reconnect', () => {
  it('flushes queued messages via sendMutation when reconnecting', async () => {
    // Start offline with a queued message
    mockIsConnected = false;
    mockQueue = [
      {
        id: 'queued-1',
        groupId: 'group-123',
        body: 'Queued msg',
        attachmentIds: [],
        queuedAt: new Date().toISOString(),
      },
    ];

    const { rerender } = render(<ChatScreen />);

    // Reconnect
    mockIsConnected = true;
    await act(async () => {
      rerender(<ChatScreen />);
    });

    await waitFor(() => {
      expect(mockSendMutate).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'queued-1', body: 'Queued msg' }),
        expect.any(Object),
      );
    });
  });
});

// Test 10: Failed bubble opens Retry/Delete sheet; Retry triggers mutation with same id
describe('Test 10: Failed bubble retry', () => {
  it('shows Retry/Delete sheet on failed bubble tap and calls sendMutation on Retry', async () => {
    mockMessages = [
      makeMessage({ id: 'msg-fail', body: 'Failed msg', _sendState: 'failed' }),
    ];
    const { getByTestId, getByText } = render(<ChatScreen />);

    // Tap the failed indicator (alert-circle) which triggers onFailedPress
    const failedPressable = getByTestId('bubble-msg-fail-failed-pressable');
    await act(async () => { fireEvent.press(failedPressable); });

    // Retry sheet should appear
    expect(getByText('Retry')).toBeTruthy();

    // Tap Retry
    await act(async () => { fireEvent.press(getByTestId('failed-action-retry')); });

    expect(mockSendMutate).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'msg-fail', body: 'Failed msg' }),
    );
  });
});

// Test 11: Edit flow — ComposeBar enters edit mode, Save Edit calls useEditMessage.mutate
describe('Test 11: Edit mode wiring (Plan 06 ComposeBar props)', () => {
  it('enters edit mode via long-press Edit; Editing label visible; Save Edit calls useEditMessage.mutate', async () => {
    mockMessages = [makeMessage({ id: 'msg-edit', body: 'Original text' })];
    const { getByTestId, getByText, queryByTestId } = render(<ChatScreen />);

    // Long-press own message to open action sheet
    const bubble = getByTestId('bubble-msg-edit-pressable');
    await act(async () => { fireEvent(bubble, 'longPress'); });

    // Tap Edit in action sheet
    await act(async () => { fireEvent.press(getByTestId('action-edit')); });

    // ComposeBar should be in edit mode (Editing label visible — Plan 06 editingMode prop)
    expect(getByText('Editing')).toBeTruthy();

    // Save Edit button should be visible
    expect(getByTestId('compose-bar-save-edit')).toBeTruthy();

    // Discard Edit button should be visible
    expect(getByTestId('compose-bar-discard-edit')).toBeTruthy();

    // Attach button should be hidden (D-14 — editingMode=true hides attach in ComposeBar)
    expect(queryByTestId('compose-bar-attach')).toBeNull();

    // Modify the text and tap Save Edit
    const input = getByTestId('compose-bar-input');
    fireEvent.changeText(input, 'Edited text');
    await act(async () => { fireEvent.press(getByTestId('compose-bar-save-edit')); });

    expect(mockEditMutate).toHaveBeenCalledWith({
      messageId: 'msg-edit',
      body: 'Edited text',
    });
  });
});

// Test 12: Discard Edit reverts ComposeBar to compose mode without calling useEditMessage
describe('Test 12: Discard Edit', () => {
  it('tapping Discard Edit exits edit mode and does NOT call useEditMessage.mutate', async () => {
    mockMessages = [makeMessage({ id: 'msg-discard', body: 'Keep this text' })];
    const { getByTestId, getByText, queryByText } = render(<ChatScreen />);

    // Long-press own message
    const bubble = getByTestId('bubble-msg-discard-pressable');
    await act(async () => { fireEvent(bubble, 'longPress'); });

    // Tap Edit
    await act(async () => { fireEvent.press(getByTestId('action-edit')); });

    // Verify in edit mode
    expect(getByText('Editing')).toBeTruthy();

    // Tap Discard Edit
    await act(async () => { fireEvent.press(getByTestId('compose-bar-discard-edit')); });

    // useEditMessage.mutate must NOT have been called
    expect(mockEditMutate).not.toHaveBeenCalled();

    // ComposeBar reverts to compose mode — Editing label gone
    expect(queryByText('Editing')).toBeNull();

    // Compose mode send button and attach should be back
    expect(getByTestId('compose-bar-send')).toBeTruthy();
    expect(getByTestId('compose-bar-attach')).toBeTruthy();
  });
});

// Test 13 (regression, bug #currentmemberid-derivation):
// When useMessages returns empty history (fresh group, first message ever), the
// screen must still know the current user's group_members.id via
// useCurrentGroupMember so that a subsequent optimistic message (member_id equal
// to that id) renders as own (right-aligned, bg-accent) rather than being tagged
// null and falling through to the "other-member" bubble style.
//
// The regression asserted at the level of interleave output: with rawMessages
// empty and one queued/optimistic message whose member_id matches
// currentMemberId, MessageBubble receives isOwn=true. We check that by asserting
// the outer bubble container uses items-end (own alignment) — same class the
// production MessageBubble sets from isOwn (MessageBubble.tsx L70).
describe('Test 13: Regression — empty rawMessages + own optimistic bubble renders as own', () => {
  it('renders own message on empty rawMessages when useCurrentGroupMember returns a member_id', async () => {
    // Fresh group: no history at all
    mockMessages = [];
    // But the current user IS a claimed member — hook returns their group_members.id
    mockCurrentMemberId = 'gm-current';
    // And there's a queued/optimistic message in flight for the current user
    mockQueue = [
      {
        id: 'optimistic-1',
        groupId: 'group-123',
        body: 'Hello',
        attachmentIds: [],
        queuedAt: new Date().toISOString(),
      },
    ];

    const { getByTestId } = render(<ChatScreen />);

    // The optimistic bubble should render with own alignment.
    // MessageBubble outer container className is `w-full ${alignment} px-md`, where
    // alignment='items-end' for isOwn=true (MessageBubble.tsx L70, L82).
    const outer = getByTestId('bubble-optimistic-1');
    const outerClass = (outer.props as { className?: string }).className ?? '';
    expect(outerClass).toContain('items-end');
    expect(outerClass).not.toContain('items-start');
  });
});

// Test 14 (regression, bug #currentmemberid-derivation residual):
// When useCurrentGroupMember is still loading (isLoading=true, data=undefined),
// the ComposeBar send button must be disabled so the user cannot dispatch an
// optimistic message with member_id=null (which would render as other-style).
// Once the hook resolves (isLoading=false), the button must re-enable.
//
// This test verifies the isMemberLoading gate added to chat.tsx:
//   isUploading={uploadMutation.isPending || isMemberLoading}
// ComposeBar's canSend is false when isUploading=true, so pressing send is a no-op.
describe('Test 14: Regression — send is blocked while useCurrentGroupMember is loading', () => {
  it('does not call useSendMessage.mutate if member hook is still loading', async () => {
    // Member query still in flight
    mockIsMemberLoading = true;
    mockCurrentMemberId = undefined as unknown as string | null;

    const { getByTestId } = render(<ChatScreen />);
    const input = getByTestId('compose-bar-input');
    const sendBtn = getByTestId('compose-bar-send');

    fireEvent.changeText(input, 'Too early');
    await act(async () => { fireEvent.press(sendBtn); });

    // Send must not fire while member id is loading
    expect(mockSendMutate).not.toHaveBeenCalled();
  });
});

// Test 15 (regression, bug #currentmemberid-derivation cycle 3):
// useSendMessage.onMutate ALWAYS sets member_id: null on the optimistic bubble —
// the server derives the real member_id from auth.uid() inside the SECURITY
// DEFINER RPC and it cannot be passed from the client. This means the previous
// isOwn check (msg.member_id != null && ...) always evaluates false for any
// optimistic message, rendering it as other-style (left-aligned gray) even though
// the current user sent it.
//
// The fix: renderItem treats any message with _sendState 'sending'|'sent'|'failed'
// as own (isOwn=true), since only the current client produces such messages.
// Server-authoritative messages (no _sendState) continue to use the member_id
// comparison — which is correct because by the time Realtime delivers the real
// row, the RPC has populated a valid member_id.
describe('Test 15: Regression — optimistic sending bubble with member_id=null renders as own', () => {
  it('renders right-aligned (items-end) for a message with _sendState sending and member_id null', () => {
    // Simulate what useSendMessage.onMutate produces: member_id=null, _sendState=sending
    mockMessages = [
      makeMessage({
        id: 'msg-optimistic',
        body: 'Hi',
        member_id: null,         // useSendMessage always sets null — server derives it
        _sendState: 'sending',  // optimistic flag
        group_members: null,     // no group_members on optimistic row
      }),
    ];
    // currentMemberId is resolved (hook returned successfully)
    mockCurrentMemberId = 'member-alice';

    const { getByTestId } = render(<ChatScreen />);

    // The optimistic sending bubble must render as own (right-aligned).
    // MessageBubble outer container className is `w-full ${alignment} px-md`
    // where alignment='items-end' when isOwn=true.
    const outer = getByTestId('bubble-msg-optimistic');
    const outerClass = (outer.props as { className?: string }).className ?? '';
    expect(outerClass).toContain('items-end');
    expect(outerClass).not.toContain('items-start');
  });
});

// Test 16 (regression, bug #chat-gray-after-member-join):
// When a second member (Vivaswanth) joins the group, Jishnu's own server-persisted
// messages must still render as own (right-aligned blue). The bug manifested when
// the non-user-scoped queryKey for currentGroupMember allowed a stale cache entry
// from the second user's session to overwrite Jishnu's own member id — causing
// msg.member_id ('gm-jishnu') to not match currentMemberId ('gm-vivaswanth') and
// all of Jishnu's messages to render as other (gray, left-aligned).
//
// Fix: queryKey is now scoped by [groupId, userId] so each user gets an isolated
// cache slot, and queryClient.clear() is called on SIGNED_OUT in initAuthStateListener.
//
// This test simulates the two-member state: currentMemberId = 'gm-jishnu' (Jishnu's
// cached member id), two server-persisted messages (one from Jishnu, one from
// Vivaswanth). It asserts that only Jishnu's message renders as own (items-end)
// and Vivaswanth's message renders as other (items-start). If currentMemberId were
// contaminated with 'gm-vivaswanth', Jishnu's message would incorrectly get items-start.
describe('Test 16: Regression — own messages stay own after second member joins (bug #chat-gray-after-member-join)', () => {
  it('renders Jishnu own message as items-end and Vivaswanth message as items-start when currentMemberId=gm-jishnu', () => {
    // Two server-persisted messages — NO _sendState (server-authoritative rows)
    mockMessages = [
      makeMessage({
        id: 'msg-jishnu',
        body: 'I covered the Airbnb',
        member_id: 'gm-jishnu',
        group_members: { id: 'gm-jishnu', display_name: 'Jishnu', user_id: 'user-jishnu' },
        _sendState: undefined,
      }),
      makeMessage({
        id: 'msg-vivaswanth',
        body: 'I am good. How are you',
        member_id: 'gm-vivaswanth',
        group_members: { id: 'gm-vivaswanth', display_name: 'Vivaswanth', user_id: 'user-vivaswanth' },
        _sendState: undefined,
      }),
    ];

    // Jishnu's hook returns HIS member id — this is the value that must not be
    // contaminated by Vivaswanth's session (the bug being fixed).
    mockCurrentMemberId = 'gm-jishnu';

    const { getByTestId } = render(<ChatScreen />);

    // Jishnu's own message must be right-aligned (own bubble style)
    const jishnuBubble = getByTestId('bubble-msg-jishnu');
    const jishnuClass = (jishnuBubble.props as { className?: string }).className ?? '';
    expect(jishnuClass).toContain('items-end');
    expect(jishnuClass).not.toContain('items-start');

    // Vivaswanth's message must be left-aligned (other bubble style)
    const vivaswanthBubble = getByTestId('bubble-msg-vivaswanth');
    const vivaswanthClass = (vivaswanthBubble.props as { className?: string }).className ?? '';
    expect(vivaswanthClass).toContain('items-start');
    expect(vivaswanthClass).not.toContain('items-end');
  });

  it('renders Jishnu own message as items-start (wrong) when currentMemberId is contaminated with gm-vivaswanth — documents the pre-fix failure mode', () => {
    // Same messages as above — but currentMemberId is the stale contaminated value
    // (what Jishnu's cache would contain after Vivaswanth logged in on the same browser)
    mockMessages = [
      makeMessage({
        id: 'msg-jishnu-contaminated',
        body: 'I covered the Airbnb',
        member_id: 'gm-jishnu',
        group_members: { id: 'gm-jishnu', display_name: 'Jishnu', user_id: 'user-jishnu' },
        _sendState: undefined,
      }),
    ];

    // Contaminated: cache has Vivaswanth's member id instead of Jishnu's
    mockCurrentMemberId = 'gm-vivaswanth';

    const { getByTestId } = render(<ChatScreen />);

    // With contaminated currentMemberId, Jishnu's own message renders as items-start (the bug)
    const jishnuBubble = getByTestId('bubble-msg-jishnu-contaminated');
    const jishnuClass = (jishnuBubble.props as { className?: string }).className ?? '';
    expect(jishnuClass).toContain('items-start');
    expect(jishnuClass).not.toContain('items-end');
  });
});

// Test 18 (regression, P1-01 code-review fix):
// When user taps "Delete" on a failed-send optimistic message bubble, the failed
// message must be removed from the TanStack Query infinite cache immediately —
// not left to linger until gcTime eviction (~5 min) or app restart.
//
// Fix: handleFailedDeleteLocal now calls queryClient.setQueryData, filtering
// the failed message out of every page in the infinite query.
describe('Test 18: Regression — Delete on failed bubble removes it from messages cache (P1-01)', () => {
  it('removes the failed message from the cache when user taps Delete on failed bubble', async () => {
    const failedMessageId = 'client-temp-1';

    // Create a shared QueryClient so we can inspect the cache after the action
    const testQueryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: 0, staleTime: 0 },
        mutations: { retry: false },
      },
    });

    // Seed the cache with an InfiniteData structure containing the failed message.
    // This mirrors what useSendMessage.onMutate writes when optimistically inserting
    // and then marking as failed.
    const failedMessage = makeMessage({
      id: failedMessageId,
      body: 'Failed send',
      member_id: null,
      _sendState: 'failed',
      group_members: null,
    });

    testQueryClient.setQueryData<MessagesInfiniteData>(
      queryKeys.messages('group-123'),
      {
        pages: [[failedMessage]],
        pageParams: [undefined],
      },
    );

    // mockMessages must also include the failed message so the FlashList renders
    // the bubble and the failed-pressable testID is reachable.
    mockMessages = [failedMessage];

    // Render with the shared QueryClient so useQueryClient() inside ChatScreen
    // resolves to testQueryClient (not a fresh one from AllProviders).
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={testQueryClient}>{children}</QueryClientProvider>
    );

    const { getByTestId } = rtlRender(<ChatScreen />, { wrapper });

    // Tap the failed indicator to open the Retry/Delete sheet
    const failedPressable = getByTestId(`bubble-${failedMessageId}-failed-pressable`);
    await act(async () => { fireEvent.press(failedPressable); });

    // Tap Delete in the failed-bubble action sheet
    const deleteBtn = getByTestId('failed-action-delete');
    await act(async () => { fireEvent.press(deleteBtn); });

    // Assert: the cache no longer contains the failed message
    const cacheData = testQueryClient.getQueryData<MessagesInfiniteData>(
      queryKeys.messages('group-123'),
    );
    const allCachedMessages = cacheData?.pages.flat() ?? [];
    expect(allCachedMessages.find((m) => m.id === failedMessageId)).toBeUndefined();
  });
});

// Test 17 (regression, bug #chat-offline-flush-race / P0-02):
// The offline-queue flush useEffect previously included the full sendMutation object
// (from useSendMessage) in its dependency array. TanStack Query v5 returns a new
// object reference on every render, so the effect re-executed on every render —
// not just on connectivity transitions. Under React 19 concurrent batched renders,
// two executions could both observe wasOffline=true → nowOnline=true before the first
// ref update committed, causing every queued message to be sent twice.
//
// Fix (Option B): destructure the stable mutate function from sendMutation and depend
// on that instead. In TanStack v5 the mutate function reference is identity-stable;
// only the wrapper object churns per render.
//
// This test sets up 2 queued messages, starts offline, triggers multiple renders while
// still offline (simulating React re-renders that should NOT fire the flush), then
// transitions to online. It asserts that each message is sent exactly once (not 2×).
describe('Test 17: Regression — offline-flush effect fires exactly once per reconnect (P0-02)', () => {
  it('sends each queued message exactly once on reconnect even after multiple renders', async () => {
    // Arrange: start offline with 2 queued messages for this group
    mockIsConnected = false;
    mockQueue = [
      {
        id: 'q-msg-1',
        groupId: 'group-123',
        body: 'First queued',
        attachmentIds: [],
        queuedAt: new Date().toISOString(),
      },
      {
        id: 'q-msg-2',
        groupId: 'group-123',
        body: 'Second queued',
        attachmentIds: [],
        queuedAt: new Date().toISOString(),
      },
    ];

    const { rerender } = render(<ChatScreen />);

    // Trigger several extra renders WHILE STILL OFFLINE — these must not cause the
    // flush effect to fire (isConnectedRef correctly stays false throughout).
    await act(async () => {
      rerender(<ChatScreen />);
      rerender(<ChatScreen />);
      rerender(<ChatScreen />);
    });

    // Confirm no sends have happened yet (still offline)
    expect(mockSendMutate).not.toHaveBeenCalled();

    // Now reconnect
    mockIsConnected = true;
    await act(async () => {
      rerender(<ChatScreen />);
    });

    // Each message must be sent exactly once — not twice or more
    await waitFor(() => {
      expect(mockSendMutate).toHaveBeenCalledTimes(2);
    });
    expect(mockSendMutate).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'q-msg-1', body: 'First queued' }),
      expect.any(Object),
    );
    expect(mockSendMutate).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'q-msg-2', body: 'Second queued' }),
      expect.any(Object),
    );
  });
});

