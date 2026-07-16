/* eslint-disable import/first -- jest.mock must precede import of the hook under test */
import { renderHook, act } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { makeMockSupabase } from '../../test-utils/mock-supabase';

let mockSupabase = makeMockSupabase();
jest.mock('@/lib/supabase', () => ({
  get supabase() {
    return mockSupabase;
  },
}));

import { useDeleteMessage } from '@/lib/hooks/useDeleteMessage';
import { queryKeys } from '@/lib/hooks/queryKeys';

function makeWrapper() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const invalidateSpy = jest.spyOn(qc, 'invalidateQueries');
  const Wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: qc }, children);
  return { Wrapper, qc, invalidateSpy };
}

const GROUP_ID = 'group-abc';
const MESSAGE_ID = 'msg-1';

describe('useDeleteMessage', () => {
  beforeEach(() => {
    mockSupabase = makeMockSupabase();
  });

  // Test 1: Calls the correct RPC with p_message_id
  it('calls supabase.rpc("delete_message", { p_message_id }) — NOT a hard delete', async () => {
    const rpcMock = jest.fn(async () => ({ data: null, error: null }));
    mockSupabase = makeMockSupabase({ rpc: rpcMock as never });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useDeleteMessage(GROUP_ID), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync({ messageId: MESSAGE_ID });
    });

    expect(rpcMock).toHaveBeenCalledWith('delete_message', {
      p_message_id: MESSAGE_ID,
    });
  });

  // Test 2: On success, invalidates messages(groupId)
  it('invalidates queryKeys.messages(groupId) on success', async () => {
    const rpcMock = jest.fn(async () => ({ data: null, error: null }));
    mockSupabase = makeMockSupabase({ rpc: rpcMock as never });
    const { Wrapper, invalidateSpy } = makeWrapper();

    const { result } = renderHook(() => useDeleteMessage(GROUP_ID), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync({ messageId: MESSAGE_ID });
    });

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.messages(GROUP_ID) });
  });

  // Test 3: On error, throws
  it('surfaces the Supabase error verbatim on RPC failure', async () => {
    const supabaseErr = { message: 'Not the author', code: 'P0001' };
    const rpcMock = jest.fn(async () => ({ data: null, error: supabaseErr }));
    mockSupabase = makeMockSupabase({ rpc: rpcMock as never });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useDeleteMessage(GROUP_ID), { wrapper: Wrapper });
    await act(async () => {
      await expect(
        result.current.mutateAsync({ messageId: MESSAGE_ID }),
      ).rejects.toEqual(supabaseErr);
    });
  });

  // Test 4: Source grep — NEVER calls supabase.from('messages').delete() (Pitfall 4 / D-13)
  it('source file does NOT contain supabase.from("messages").delete — hard-delete forbidden by ON DELETE RESTRICT', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require('fs');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const path = require('path');
    const source = fs.readFileSync(
      path.resolve(__dirname, './useDeleteMessage.ts'),
      'utf8',
    );
    // Pitfall 4: expense_citations.message_id has ON DELETE RESTRICT — a hard DELETE
    // on messages will throw a FK violation once Phase 4 writes its first citation.
    // The delete_message RPC performs UPDATE deleted_at = now() (soft-delete only).
    expect(source).not.toMatch(/supabase\.from\('messages'\)\.delete/);
  });

  // Test 5: Source grep — no direct .from('messages') access at all
  it('source file does NOT contain supabase.from("messages") — all access via RPC', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require('fs');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const path = require('path');
    const source = fs.readFileSync(
      path.resolve(__dirname, './useDeleteMessage.ts'),
      'utf8',
    );
    expect(source).not.toMatch(/supabase\.from\('messages'\)/);
  });

  // Test 6 (plan Test 5): Source file explains WHY RPC is used (ON DELETE RESTRICT / soft-delete)
  it('source file includes a comment explaining the ON DELETE RESTRICT or soft-delete rationale', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require('fs');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const path = require('path');
    const source = fs.readFileSync(
      path.resolve(__dirname, './useDeleteMessage.ts'),
      'utf8',
    );
    // Must contain at least one of these trust-model explanation phrases
    const hasExplanation =
      /ON DELETE RESTRICT/i.test(source) ||
      /hard-delete/i.test(source) ||
      /soft-delete/i.test(source) ||
      /Phase 4/i.test(source);
    expect(hasExplanation).toBe(true);
  });
});
