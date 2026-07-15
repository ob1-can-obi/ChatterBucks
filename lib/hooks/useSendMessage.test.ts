/* eslint-disable import/first -- jest.mock must precede import of the hook under test */
import { renderHook, act, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { makeMockSupabase } from '../../test-utils/mock-supabase';
import type { Message, MessagesInfiniteData } from '@/lib/hooks/useMessages';
import { queryKeys } from '@/lib/hooks/queryKeys';

// ---------------------------------------------------------------------------
// Mock infrastructure
// ---------------------------------------------------------------------------
let mockRpc = jest.fn(async () => ({ data: 'msg-1', error: null }));
let mockSupabase = makeMockSupabase({ rpc: mockRpc });

jest.mock('@/lib/supabase', () => ({
  get supabase() {
    return mockSupabase;
  },
}));

import { useSendMessage } from '@/lib/hooks/useSendMessage';

// ---------------------------------------------------------------------------
// Wrapper factory: shared QueryClient per test suite call
// ---------------------------------------------------------------------------
function makeWrapper() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const cancelSpy = jest.spyOn(qc, 'cancelQueries');
  const Wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: qc }, children);
  return { Wrapper, qc, cancelSpy };
}

// Helper: seed cache with initial InfiniteData
function seedMessages(qc: QueryClient, groupId: string, messages: Message[]) {
  qc.setQueryData<MessagesInfiniteData>(queryKeys.messages(groupId), {
    pages: [messages],
    pageParams: [undefined],
  });
}

// Sample message
const makeMsg = (id: string): Message =>
  ({
    id,
    group_id: 'group-1',
    member_id: 'member-1',
    body: 'original',
    created_at: '2026-07-15T10:00:00Z',
    edited_at: null,
    deleted_at: null,
    is_ai: false,
    group_members: null,
    attachments: [],
    _sendState: 'sent',
  } as Message);

describe('useSendMessage', () => {
  const groupId = 'group-1';

  beforeEach(() => {
    mockRpc = jest.fn(async () => ({ data: 'msg-1', error: null }));
    mockSupabase = makeMockSupabase({ rpc: mockRpc });
  });

  // Test 1: calls rpc('send_message') with correct args
  it("calls supabase.rpc('send_message', { p_id, p_group_id, p_body, p_attachment_ids }) on mutate", async () => {
    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useSendMessage(groupId), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync({ id: 'msg-1', body: 'hello' });
    });

    expect(mockRpc).toHaveBeenCalledWith('send_message', {
      p_id: 'msg-1',
      p_group_id: 'group-1',
      p_body: 'hello',
      p_attachment_ids: [],
    });
  });

  // Test 2: onMutate writes an optimistic bubble with _sendState:'sending'
  it("onMutate writes an optimistic bubble with _sendState:'sending' and correct id + body", async () => {
    const { Wrapper, qc } = makeWrapper();
    // Seed empty cache so optimistic update has a structure to write to
    seedMessages(qc, groupId, []);

    // Slow down rpc so we can inspect mid-flight state
    let resolveRpc!: (v: { data: string; error: null }) => void;
    mockRpc = jest.fn(
      () => new Promise<{ data: string; error: null }>((res) => { resolveRpc = res; }),
    );
    mockSupabase = makeMockSupabase({ rpc: mockRpc });

    const { result } = renderHook(() => useSendMessage(groupId), { wrapper: Wrapper });

    // Start mutation (don't await — we want to inspect mid-flight state)
    act(() => {
      result.current.mutate({ id: 'optimistic-id', body: 'hello optimistic' });
    });

    // Wait for mutation to enter 'pending' state (onMutate has run)
    await waitFor(() => expect(result.current.isPending).toBe(true));

    const data = qc.getQueryData<MessagesInfiniteData>(queryKeys.messages(groupId));
    const bubble = data?.pages.flat().find((m) => m.id === 'optimistic-id');
    expect(bubble).toBeDefined();
    expect(bubble?._sendState).toBe('sending');
    expect(bubble?.body).toBe('hello optimistic');

    // Resolve the RPC so we don't leak
    act(() => { resolveRpc({ data: 'optimistic-id', error: null }); });
    await waitFor(() => expect(result.current.isPending).toBe(false));
  });

  // Test 3: snapshot is captured for rollback
  it('onMutate captures a snapshot that can be used to rollback on error', async () => {
    const existingMsg = makeMsg('existing-msg');
    const { Wrapper, qc } = makeWrapper();
    seedMessages(qc, groupId, [existingMsg]);

    // Force an error
    mockRpc = jest.fn(async () => ({ data: null, error: { message: 'RPC failed', code: '42501' } })) as never;
    mockSupabase = makeMockSupabase({ rpc: mockRpc });

    const { result } = renderHook(() => useSendMessage(groupId), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync({ id: 'new-msg', body: 'should fail' }).catch(() => {});
    });

    // After rollback, the existing message should still be there (no permanent optimistic residue
    // except the failed bubble itself)
    const data = qc.getQueryData<MessagesInfiniteData>(queryKeys.messages(groupId));
    const allIds = data?.pages.flat().map((m) => m.id) ?? [];
    // The existing message is preserved
    expect(allIds).toContain('existing-msg');
  });

  // Test 4: onSuccess upgrades bubble to _sendState:'sent'
  it("onSuccess upgrades the bubble to _sendState:'sent'", async () => {
    const { Wrapper, qc } = makeWrapper();
    seedMessages(qc, groupId, []);

    mockRpc = jest.fn(async () => ({ data: 'success-msg', error: null }));
    mockSupabase = makeMockSupabase({ rpc: mockRpc });

    const { result } = renderHook(() => useSendMessage(groupId), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync({ id: 'success-msg', body: 'sent message' });
    });

    const data = qc.getQueryData<MessagesInfiniteData>(queryKeys.messages(groupId));
    const bubble = data?.pages.flat().find((m) => m.id === 'success-msg');
    expect(bubble?._sendState).toBe('sent');
  });

  // Test 5: onError rolls back to snapshot then marks bubble _sendState:'failed'
  it("onError rolls back cache to snapshot then marks bubble _sendState:'failed'", async () => {
    const existingMsg = makeMsg('pre-existing');
    const { Wrapper, qc } = makeWrapper();
    seedMessages(qc, groupId, [existingMsg]);

    const rpcError = { message: 'Not a member of this group', code: '42501' };
    mockRpc = jest.fn(async () => ({ data: null, error: rpcError })) as never;
    mockSupabase = makeMockSupabase({ rpc: mockRpc });

    const { result } = renderHook(() => useSendMessage(groupId), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync({ id: 'failing-msg', body: 'will fail' }).catch(() => {});
    });

    const data = qc.getQueryData<MessagesInfiniteData>(queryKeys.messages(groupId));
    const messages = data?.pages.flat() ?? [];
    // Pre-existing message preserved
    expect(messages.some((m) => m.id === 'pre-existing')).toBe(true);
    // Failed bubble present with _sendState:'failed'
    const failedBubble = messages.find((m) => m.id === 'failing-msg');
    expect(failedBubble?._sendState).toBe('failed');
  });

  // Test 6: cancelQueries is called before writing the optimistic update
  it('calls cancelQueries before writing the optimistic update', async () => {
    const { Wrapper, qc, cancelSpy } = makeWrapper();
    seedMessages(qc, groupId, []);

    mockRpc = jest.fn(async () => ({ data: 'msg-6', error: null }));
    mockSupabase = makeMockSupabase({ rpc: mockRpc });

    const { result } = renderHook(() => useSendMessage(groupId), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync({ id: 'msg-6', body: 'cancel test' });
    });

    expect(cancelSpy).toHaveBeenCalledWith({ queryKey: queryKeys.messages(groupId) });
  });

  // Test 7: attachmentIds passed through to RPC
  it('passes attachmentIds through to the RPC as p_attachment_ids', async () => {
    const { Wrapper } = makeWrapper();

    mockRpc = jest.fn(async () => ({ data: 'msg-7', error: null }));
    mockSupabase = makeMockSupabase({ rpc: mockRpc });

    const { result } = renderHook(() => useSendMessage(groupId), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync({
        id: 'msg-7',
        body: 'with attachment',
        attachmentIds: ['att-1', 'att-2'],
      });
    });

    expect(mockRpc).toHaveBeenCalledWith('send_message', {
      p_id: 'msg-7',
      p_group_id: 'group-1',
      p_body: 'with attachment',
      p_attachment_ids: ['att-1', 'att-2'],
    });
  });

  // Test 8: client-generated UUID round-trip — optimistic bubble carries the same id as vars.id
  it('UUID round-trip: optimistic bubble id equals vars.id (CHAT-04)', async () => {
    const { Wrapper, qc } = makeWrapper();
    seedMessages(qc, groupId, []);

    let resolveRpc!: (v: { data: string; error: null }) => void;
    mockRpc = jest.fn(
      () => new Promise<{ data: string; error: null }>((res) => { resolveRpc = res; }),
    );
    mockSupabase = makeMockSupabase({ rpc: mockRpc });

    const { result } = renderHook(() => useSendMessage(groupId), { wrapper: Wrapper });
    const clientUUID = 'client-uuid-abc-123';

    act(() => {
      result.current.mutate({ id: clientUUID, body: 'uuid test' });
    });

    await waitFor(() => expect(result.current.isPending).toBe(true));

    const data = qc.getQueryData<MessagesInfiniteData>(queryKeys.messages(groupId));
    const bubble = data?.pages.flat().find((m) => m.id === clientUUID);
    expect(bubble).toBeDefined();
    expect(bubble?.id).toBe(clientUUID);

    // Resolve so we don't leak
    act(() => { resolveRpc({ data: clientUUID, error: null }); });
    await waitFor(() => expect(result.current.isPending).toBe(false));
  });
});
