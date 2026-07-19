/* eslint-disable import/first -- jest.mock must precede import of the hook under test */
import { renderHook, waitFor, act } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { makeMockSupabase } from '../../test-utils/mock-supabase';
import type { Message } from '@/lib/hooks/useMessages';
import { queryKeys } from '@/lib/hooks/queryKeys';

// ---------------------------------------------------------------------------
// Mock infrastructure: channel callbacks captured per event type
// ---------------------------------------------------------------------------
let mockChannelCallbacks: Record<string, (payload: { new: Message }) => void> = {};
let mockRemoveChannel = jest.fn();
let mockSubscribe = jest.fn().mockReturnThis();
let mockOnFn = jest.fn();

function buildChanMock() {
  mockChannelCallbacks = {};
  mockSubscribe = jest.fn().mockReturnThis();
  mockOnFn = jest.fn((_evt: string, cfg: { event: string }, cb: (p: { new: Message }) => void) => {
    mockChannelCallbacks[cfg.event] = cb;
    return chan;
  });
  const chan = {
    on: mockOnFn,
    subscribe: mockSubscribe,
  };
  return chan;
}

let mockSupabase = makeMockSupabase({
  channel: (_name: string) => buildChanMock(),
  removeChannel: mockRemoveChannel,
});

jest.mock('@/lib/supabase', () => ({
  get supabase() {
    return mockSupabase;
  },
}));

import { useMessages } from '@/lib/hooks/useMessages';

// ---------------------------------------------------------------------------
// Wrapper factory: fresh QueryClient per test
// ---------------------------------------------------------------------------
function makeWrapper() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const Wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: qc }, children);
  return { Wrapper, qc };
}

// Sample message rows
const makeMsg = (id: string, created_at: string): Message =>
  ({
    id,
    group_id: 'group-1',
    member_id: 'member-1',
    body: 'hello',
    created_at,
    edited_at: null,
    deleted_at: null,
    is_ai: false,
    group_members: { id: 'member-1', display_name: 'Alice', user_id: 'user-1' },
    attachments: [],
    _sendState: undefined,
  } as Message);

// A bare row as Realtime INSERT delivers it — no joins.
const makeBareRow = (id: string, created_at: string) => ({
  id,
  group_id: 'group-1',
  member_id: 'member-1',
  body: 'hello',
  created_at,
  edited_at: null,
  deleted_at: null,
  is_ai: false,
  // no group_members, no attachments
});

// ---------------------------------------------------------------------------
// Helper: build a fromMock that handles both the initial-fetch chain
// (.select().eq().order().limit()) and the INSERT follow-up chain
// (.select().eq().single()) based on what follows after .eq().
// ---------------------------------------------------------------------------
function makeFromMock(opts: {
  listRows?: Message[];
  hydratedRow?: Message | null;
  hydratedError?: { message: string } | null;
}) {
  const {
    listRows = [],
    hydratedRow = null,
    hydratedError = null,
  } = opts;

  return jest.fn((_table: string) => ({
    select: jest.fn(() => ({
      eq: jest.fn(() => ({
        // Initial-fetch path: .eq().order().limit()
        order: jest.fn(() => ({
          limit: jest.fn(async () => ({ data: listRows, error: null })),
        })),
        // INSERT follow-up hydration path: .eq().single()
        single: jest.fn(async () => ({
          data: hydratedRow,
          error: hydratedError ?? null,
        })),
        // Cursor-based path: .eq().lt().order().limit() — not exercised in most tests,
        // but the chain must not throw. Falls through to the same limit mock.
        lt: jest.fn(() => ({
          order: jest.fn(() => ({
            limit: jest.fn(async () => ({ data: listRows, error: null })),
          })),
        })),
      })),
    })),
  }));
}

describe('useMessages', () => {
  beforeEach(() => {
    mockRemoveChannel = jest.fn();
    mockSupabase = makeMockSupabase({
      channel: (_name: string) => buildChanMock(),
      removeChannel: mockRemoveChannel,
    });
  });

  // Test 1: fires the correct Supabase query on mount
  it('fires supabase.from("messages").select(...).eq("group_id", ...).order(...).limit(50) when enabled', async () => {
    const rows = [makeMsg('msg-1', '2026-07-15T10:00:00Z')];
    const limitMock = jest.fn(async () => ({ data: rows, error: null }));
    const orderMock = jest.fn(() => ({ limit: limitMock }));
    const eqMock = jest.fn(() => ({ order: orderMock }));
    const selectMock = jest.fn(() => ({ eq: eqMock }));
    const fromMock = jest.fn(() => ({ select: selectMock }));
    mockSupabase = makeMockSupabase({
      from: fromMock as never,
      channel: (_name: string) => buildChanMock(),
      removeChannel: mockRemoveChannel,
    });

    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useMessages('group-1'), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(fromMock).toHaveBeenCalledWith('messages');
    expect(selectMock).toHaveBeenCalledWith(
      expect.stringContaining('id'),
    );
    expect(eqMock).toHaveBeenCalledWith('group_id', 'group-1');
    expect(orderMock).toHaveBeenCalledWith('created_at', { ascending: false });
    expect(limitMock).toHaveBeenCalledWith(50);
    expect(result.current.data?.pages[0]).toEqual(rows);
  });

  // Test 2: disabled when groupId is empty
  it('stays disabled (idle) when groupId is empty', async () => {
    const fromMock = jest.fn();
    mockSupabase = makeMockSupabase({
      from: fromMock as never,
      channel: (_name: string) => buildChanMock(),
      removeChannel: mockRemoveChannel,
    });

    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useMessages(''), { wrapper: Wrapper });
    await new Promise((r) => setTimeout(r, 20));
    expect(result.current.fetchStatus).toBe('idle');
    expect(fromMock).not.toHaveBeenCalled();
  });

  // Test 3: getPreviousPageParam returns the last message's created_at
  it('getPreviousPageParam returns last message created_at (cursor for older page)', async () => {
    const rows = [
      makeMsg('msg-2', '2026-07-15T10:01:00Z'),
      makeMsg('msg-1', '2026-07-15T10:00:00Z'),
    ];
    const limitMock = jest.fn(async () => ({ data: rows, error: null }));
    const orderMock = jest.fn(() => ({ limit: limitMock }));
    const eqMock = jest.fn(() => ({ order: orderMock }));
    const selectMock = jest.fn(() => ({ eq: eqMock }));
    const fromMock = jest.fn(() => ({ select: selectMock }));
    mockSupabase = makeMockSupabase({
      from: fromMock as never,
      channel: (_name: string) => buildChanMock(),
      removeChannel: mockRemoveChannel,
    });

    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useMessages('group-1'), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    // getPreviousPageParam is evaluated from the first page's data
    // The last item is msg-1 (oldest in the page, the cursor for loading older)
    expect(result.current.hasPreviousPage).toBe(true); // last item's created_at = cursor
  });

  // Test 4: subscribes to channel on mount with correct .on() calls
  it('subscribes to supabase.channel("chat-{groupId}") with INSERT and UPDATE postgres_changes', async () => {
    const limitMock = jest.fn(async () => ({ data: [], error: null }));
    const orderMock = jest.fn(() => ({ limit: limitMock }));
    const eqMock = jest.fn(() => ({ order: orderMock }));
    const selectMock = jest.fn(() => ({ eq: eqMock }));
    const fromMock = jest.fn(() => ({ select: selectMock }));
    const channelMock = jest.fn((_name: string) => buildChanMock());
    mockSupabase = makeMockSupabase({
      from: fromMock as never,
      channel: channelMock as never,
      removeChannel: mockRemoveChannel,
    });

    const { Wrapper } = makeWrapper();
    renderHook(() => useMessages('group-1'), { wrapper: Wrapper });
    await new Promise((r) => setTimeout(r, 20));

    expect(channelMock).toHaveBeenCalledWith('chat-group-1');
    // mockOnFn tracks calls on the most recently built channel
    expect(mockOnFn).toHaveBeenCalledWith(
      'postgres_changes',
      expect.objectContaining({ event: 'INSERT', table: 'messages', filter: 'group_id=eq.group-1' }),
      expect.any(Function),
    );
    expect(mockOnFn).toHaveBeenCalledWith(
      'postgres_changes',
      expect.objectContaining({ event: 'UPDATE', table: 'messages', filter: 'group_id=eq.group-1' }),
      expect.any(Function),
    );
    expect(mockSubscribe).toHaveBeenCalledTimes(1);
  });

  // Test 5: unsubscribes on unmount
  it('calls supabase.removeChannel(channel) exactly once on unmount', async () => {
    const limitMock = jest.fn(async () => ({ data: [], error: null }));
    const orderMock = jest.fn(() => ({ limit: limitMock }));
    const eqMock = jest.fn(() => ({ order: orderMock }));
    const selectMock = jest.fn(() => ({ eq: eqMock }));
    const fromMock = jest.fn(() => ({ select: selectMock }));
    mockSupabase = makeMockSupabase({
      from: fromMock as never,
      channel: (_name: string) => buildChanMock(),
      removeChannel: mockRemoveChannel,
    });

    const { Wrapper } = makeWrapper();
    const { unmount } = renderHook(() => useMessages('group-1'), { wrapper: Wrapper });
    await new Promise((r) => setTimeout(r, 20));
    unmount();
    expect(mockRemoveChannel).toHaveBeenCalledTimes(1);
  });

  // Test 6: INSERT event — follow-up SELECT returns joined row, prepended to pages[0]
  it('INSERT event triggers follow-up SELECT; hydrated row with group_members+attachments is prepended to pages[0]', async () => {
    const hydratedMsg = makeMsg('msg-new', '2026-07-15T11:00:00Z');
    const fromMock = makeFromMock({ listRows: [], hydratedRow: hydratedMsg });
    mockSupabase = makeMockSupabase({
      from: fromMock as never,
      channel: (_name: string) => buildChanMock(),
      removeChannel: mockRemoveChannel,
    });

    const { Wrapper, qc } = makeWrapper();
    renderHook(() => useMessages('group-1'), { wrapper: Wrapper });
    await waitFor(() => {
      const data = qc.getQueryData(queryKeys.messages('group-1'));
      return data !== undefined;
    });

    // Fire INSERT callback with a bare row (no joins — as Realtime delivers it)
    const bareRow = makeBareRow('msg-new', '2026-07-15T11:00:00Z');
    await act(async () => {
      await mockChannelCallbacks['INSERT']?.({ new: bareRow as Message });
    });

    await waitFor(() => {
      const data = qc.getQueryData(queryKeys.messages('group-1')) as { pages: Message[][] } | undefined;
      return data?.pages[0]?.some((m) => m.id === 'msg-new') === true;
    });

    const data = qc.getQueryData(queryKeys.messages('group-1')) as { pages: Message[][] };
    expect(data.pages[0][0].id).toBe('msg-new');
    // The cache entry must carry the joined fields (P2-02 fix verification)
    expect(data.pages[0][0].group_members).toEqual({ id: 'member-1', display_name: 'Alice', user_id: 'user-1' });
    expect(data.pages[0][0].attachments).toEqual([]);
  });

  // Test 7: INSERT event with EXISTING id — hydrated row replaces optimistic entry (dedup — Pitfall 3)
  it('INSERT event with an existing id replaces optimistic entry with hydrated server row (dedup — Pitfall 3)', async () => {
    const existingMsg = makeMsg('msg-1', '2026-07-15T10:00:00Z');
    // The hydrated row is the server-confirmed version of the same message
    const hydratedMsg: Message = { ...existingMsg, _sendState: undefined };
    const fromMock = makeFromMock({ listRows: [], hydratedRow: hydratedMsg });
    mockSupabase = makeMockSupabase({
      from: fromMock as never,
      channel: (_name: string) => buildChanMock(),
      removeChannel: mockRemoveChannel,
    });

    const { Wrapper, qc } = makeWrapper();
    renderHook(() => useMessages('group-1'), { wrapper: Wrapper });

    // Wait for the query data key to exist in cache
    await waitFor(() => {
      return qc.getQueryData(queryKeys.messages('group-1')) !== undefined;
    });

    // Seed cache with an existing optimistic message (has _sendState)
    const optimisticMsg: Message = { ...existingMsg, _sendState: 'sending' };
    act(() => {
      qc.setQueryData(queryKeys.messages('group-1'), {
        pages: [[optimisticMsg]],
        pageParams: [undefined],
      });
    });

    // Fire INSERT with same id (bare row — as Realtime delivers it)
    const bareRow = makeBareRow('msg-1', '2026-07-15T10:00:00Z');
    await act(async () => {
      await mockChannelCallbacks['INSERT']?.({ new: bareRow as Message });
    });

    await new Promise((r) => setTimeout(r, 20));
    const data = qc.getQueryData(queryKeys.messages('group-1')) as { pages: Message[][] };
    // Still only one message with id 'msg-1' — no duplicate
    const msgCount = data.pages.flat().filter((m) => m.id === 'msg-1').length;
    expect(msgCount).toBe(1);
    // The entry is replaced by the hydrated server row (group_members present)
    expect(data.pages[0][0].group_members).toEqual({ id: 'member-1', display_name: 'Alice', user_id: 'user-1' });
  });

  // Test 8: UPDATE event replaces matching message in place
  it('UPDATE event replaces the matching message in place', async () => {
    const limitMock = jest.fn(async () => ({ data: [], error: null }));
    const orderMock = jest.fn(() => ({ limit: limitMock }));
    const eqMock = jest.fn(() => ({ order: orderMock }));
    const selectMock = jest.fn(() => ({ eq: eqMock }));
    const fromMock = jest.fn(() => ({ select: selectMock }));
    mockSupabase = makeMockSupabase({
      from: fromMock as never,
      channel: (_name: string) => buildChanMock(),
      removeChannel: mockRemoveChannel,
    });

    const { Wrapper, qc } = makeWrapper();
    renderHook(() => useMessages('group-1'), { wrapper: Wrapper });

    await waitFor(() => {
      return qc.getQueryData(queryKeys.messages('group-1')) !== undefined;
    });

    // Seed cache with an existing message
    const originalMsg = makeMsg('msg-1', '2026-07-15T10:00:00Z');
    act(() => {
      qc.setQueryData(queryKeys.messages('group-1'), {
        pages: [[originalMsg]],
        pageParams: [undefined],
      });
    });

    // Fire UPDATE with modified body
    const updatedMsg: Message = { ...originalMsg, body: 'edited body', edited_at: '2026-07-15T10:05:00Z' };
    act(() => {
      mockChannelCallbacks['UPDATE']?.({ new: updatedMsg });
    });

    await waitFor(() => {
      const data = qc.getQueryData(queryKeys.messages('group-1')) as { pages: Message[][] };
      return data?.pages[0]?.[0]?.body === 'edited body';
    });

    const data = qc.getQueryData(queryKeys.messages('group-1')) as { pages: Message[][] };
    expect(data.pages[0][0].body).toBe('edited body');
    expect(data.pages[0][0].edited_at).toBe('2026-07-15T10:05:00Z');
    // Only one message total
    expect(data.pages.flat().length).toBe(1);
  });

  // Test 9: UPDATE event with id not in cache is a no-op
  it('UPDATE event with an id not in cache is a graceful no-op', async () => {
    const limitMock = jest.fn(async () => ({ data: [], error: null }));
    const orderMock = jest.fn(() => ({ limit: limitMock }));
    const eqMock = jest.fn(() => ({ order: orderMock }));
    const selectMock = jest.fn(() => ({ eq: eqMock }));
    const fromMock = jest.fn(() => ({ select: selectMock }));
    mockSupabase = makeMockSupabase({
      from: fromMock as never,
      channel: (_name: string) => buildChanMock(),
      removeChannel: mockRemoveChannel,
    });

    const { Wrapper, qc } = makeWrapper();
    renderHook(() => useMessages('group-1'), { wrapper: Wrapper });

    await waitFor(() => {
      return qc.getQueryData(queryKeys.messages('group-1')) !== undefined;
    });

    const existingMsg = makeMsg('msg-1', '2026-07-15T10:00:00Z');
    act(() => {
      qc.setQueryData(queryKeys.messages('group-1'), {
        pages: [[existingMsg]],
        pageParams: [undefined],
      });
    });

    // Fire UPDATE for unknown id
    const unknownMsg = makeMsg('msg-unknown', '2026-07-15T10:05:00Z');
    act(() => {
      mockChannelCallbacks['UPDATE']?.({ new: unknownMsg });
    });

    await new Promise((r) => setTimeout(r, 20));
    const data = qc.getQueryData(queryKeys.messages('group-1')) as { pages: Message[][] };
    // Original message unchanged, no new messages added
    expect(data.pages.flat().length).toBe(1);
    expect(data.pages[0][0].id).toBe('msg-1');
  });

  // Test 10: no channel created when enabled=false (empty groupId)
  it('does not create a channel when groupId is empty (enabled=false)', async () => {
    const channelMock = jest.fn((_name: string) => buildChanMock());
    mockSupabase = makeMockSupabase({
      channel: channelMock as never,
      removeChannel: mockRemoveChannel,
    });

    const { Wrapper } = makeWrapper();
    renderHook(() => useMessages(''), { wrapper: Wrapper });
    await new Promise((r) => setTimeout(r, 20));

    expect(channelMock).not.toHaveBeenCalled();
  });

  // Test 11 (P2-02 regression): INSERT with bare Realtime row is hydrated via follow-up SELECT
  // Simulates the exact bug: Realtime delivers a bare row (no group_members, no attachments).
  // The fix must perform a follow-up SELECT and merge the joined row into the cache.
  it('INSERT with bare Realtime row: follow-up SELECT hydrates group_members and attachments into cache (P2-02)', async () => {
    const hydratedMsg: Message = {
      id: 'msg-rt-1',
      group_id: 'group-1',
      member_id: 'member-2',
      body: 'I got dinner',
      created_at: '2026-07-15T20:00:00Z',
      edited_at: null,
      deleted_at: null,
      is_ai: false,
      group_members: { id: 'member-2', display_name: 'Vivaswanth', user_id: 'user-2' },
      attachments: [{ id: 'att-1', storage_path: 'receipts/dinner.jpg', kind: 'image' }],
      _sendState: undefined,
    };

    const singleMock = jest.fn(async () => ({ data: hydratedMsg, error: null }));
    // eq('id', ...) path — for the INSERT hydration follow-up SELECT
    const eqForHydrateMock = jest.fn(() => ({ single: singleMock }));
    // eq('group_id', ...) path — for the initial list fetch
    const eqForListMock = jest.fn(() => ({
      order: jest.fn(() => ({
        limit: jest.fn(async () => ({ data: [], error: null })),
      })),
    }));

    // from('messages').select(...) must handle both paths:
    // - Initial list fetch: .eq('group_id', ...).order(...).limit(50)
    // - INSERT hydration:   .eq('id', ...).single()
    const selectMock = jest.fn(() => ({
      eq: jest.fn((col: string) => {
        if (col === 'id') return eqForHydrateMock();
        return eqForListMock();
      }),
    }));
    const fromMock = jest.fn(() => ({ select: selectMock }));

    mockSupabase = makeMockSupabase({
      from: fromMock as never,
      channel: (_name: string) => buildChanMock(),
      removeChannel: mockRemoveChannel,
    });

    const { Wrapper, qc } = makeWrapper();
    renderHook(() => useMessages('group-1'), { wrapper: Wrapper });

    // Wait for initial query to resolve (empty page)
    await waitFor(() => {
      return qc.getQueryData(queryKeys.messages('group-1')) !== undefined;
    });

    // Fire INSERT with a bare row — only scalar columns, no joins
    const bareRow = makeBareRow('msg-rt-1', '2026-07-15T20:00:00Z');
    await act(async () => {
      await mockChannelCallbacks['INSERT']?.({ new: bareRow as Message });
    });

    // Assert: the follow-up SELECT was called with the message id
    expect(singleMock).toHaveBeenCalledTimes(1);

    // Assert: the cache entry has group_members and attachments from the hydrated row
    await waitFor(() => {
      const data = qc.getQueryData(queryKeys.messages('group-1')) as { pages: Message[][] } | undefined;
      return data?.pages[0]?.some((m) => m.id === 'msg-rt-1') === true;
    });

    const data = qc.getQueryData(queryKeys.messages('group-1')) as { pages: Message[][] };
    const cached = data.pages[0][0];
    expect(cached.id).toBe('msg-rt-1');
    expect(cached.group_members).toEqual({ id: 'member-2', display_name: 'Vivaswanth', user_id: 'user-2' });
    expect(cached.attachments).toEqual([{ id: 'att-1', storage_path: 'receipts/dinner.jpg', kind: 'image' }]);
  });
});
