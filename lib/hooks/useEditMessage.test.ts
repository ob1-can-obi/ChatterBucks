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

import { useEditMessage } from '@/lib/hooks/useEditMessage';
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

describe('useEditMessage', () => {
  beforeEach(() => {
    mockSupabase = makeMockSupabase();
  });

  // Test 1: Calls the correct RPC with the right params
  it('calls supabase.rpc("update_message_body", { p_message_id, p_body })', async () => {
    const rpcMock = jest.fn(async () => ({ data: null, error: null }));
    mockSupabase = makeMockSupabase({ rpc: rpcMock as never });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useEditMessage(GROUP_ID), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync({ messageId: MESSAGE_ID, body: 'new body' });
    });

    expect(rpcMock).toHaveBeenCalledWith('update_message_body', {
      p_message_id: MESSAGE_ID,
      p_body: 'new body',
    });
  });

  // Test 2: On success, invalidates messages(groupId)
  it('invalidates queryKeys.messages(groupId) on success', async () => {
    const rpcMock = jest.fn(async () => ({ data: null, error: null }));
    mockSupabase = makeMockSupabase({ rpc: rpcMock as never });
    const { Wrapper, invalidateSpy } = makeWrapper();

    const { result } = renderHook(() => useEditMessage(GROUP_ID), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync({ messageId: MESSAGE_ID, body: 'new body' });
    });

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.messages(GROUP_ID) });
  });

  // Test 3: On RPC error, throws without invalidating
  it('throws on RPC error and does NOT invalidate', async () => {
    const supabaseErr = { message: 'Not the author', code: 'P0001' };
    const rpcMock = jest.fn(async () => ({ data: null, error: supabaseErr }));
    mockSupabase = makeMockSupabase({ rpc: rpcMock as never });
    const { Wrapper, invalidateSpy } = makeWrapper();

    const { result } = renderHook(() => useEditMessage(GROUP_ID), { wrapper: Wrapper });
    await act(async () => {
      await expect(
        result.current.mutateAsync({ messageId: MESSAGE_ID, body: 'new body' }),
      ).rejects.toEqual(supabaseErr);
    });

    expect(invalidateSpy).not.toHaveBeenCalled();
  });

  // Test 4: Source grep — useEditMessage.ts must NEVER call supabase.from('messages').update()
  it('source file does NOT contain supabase.from("messages").update — must use RPC (D-12 audit integrity)', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require('fs');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const path = require('path');
    const source = fs.readFileSync(
      path.resolve(__dirname, './useEditMessage.ts'),
      'utf8',
    );
    // D-12: audit write must be atomic via update_message_body RPC — skipping the RPC
    // would omit the messages_history write and silently break Phase 4 citation resolution
    expect(source).not.toMatch(/supabase\.from\('messages'\)\.update/);
  });
});
