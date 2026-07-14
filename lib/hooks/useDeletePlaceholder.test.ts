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

import { useDeletePlaceholder } from '@/lib/hooks/useDeletePlaceholder';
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

describe('useDeletePlaceholder', () => {
  beforeEach(() => {
    mockSupabase = makeMockSupabase();
  });

  // Rule 3 deviation from plan: plan expected `.from('group_members').delete().eq('id', ...)` —
  // but Plan 02 shipped NO DELETE policy on group_members (audit trail via delete_placeholder
  // RPC only). Use the RPC — preserves D-17 audit + writes expense_history row.
  it('calls rpc("delete_placeholder", { p_member_id }) — deviates from plan per RLS constraint', async () => {
    const rpcMock = jest.fn(async () => ({ data: null, error: null }));
    mockSupabase = makeMockSupabase({ rpc: rpcMock as never });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useDeletePlaceholder(), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync({ memberId: 'm1', groupId: 'g1' });
    });

    expect(rpcMock).toHaveBeenCalledWith('delete_placeholder', { p_member_id: 'm1' });
  });

  it('invalidates BOTH queryKeys.groupMembers(vars.groupId) AND queryKeys.groups()', async () => {
    const rpcMock = jest.fn(async () => ({ data: null, error: null }));
    mockSupabase = makeMockSupabase({ rpc: rpcMock as never });
    const { Wrapper, invalidateSpy } = makeWrapper();

    const { result } = renderHook(() => useDeletePlaceholder(), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync({ memberId: 'm1', groupId: 'g1' });
    });

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.groupMembers('g1') });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.groups() });
  });

  it('surfaces the Supabase error verbatim', async () => {
    const supabaseErr = { message: 'Placeholder not found or already claimed', code: 'P0001' };
    const rpcMock = jest.fn(async () => ({ data: null, error: supabaseErr }));
    mockSupabase = makeMockSupabase({ rpc: rpcMock as never });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useDeletePlaceholder(), { wrapper: Wrapper });
    await act(async () => {
      await expect(
        result.current.mutateAsync({ memberId: 'm1', groupId: 'g1' }),
      ).rejects.toEqual(supabaseErr);
    });
  });
});
