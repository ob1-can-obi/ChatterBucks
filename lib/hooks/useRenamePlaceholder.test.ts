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

import { useRenamePlaceholder } from '@/lib/hooks/useRenamePlaceholder';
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

describe('useRenamePlaceholder', () => {
  beforeEach(() => {
    mockSupabase = makeMockSupabase();
  });

  // Rule 3 deviation from plan: plan expected `.from('group_members').update(...)` —
  // but Plan 02 shipped NO UPDATE policy on group_members (all updates route through
  // SECURITY DEFINER RPCs so the audit trail is preserved). Use rename_placeholder RPC.
  it('calls rpc("rename_placeholder", {p_member_id, p_new_name}) with the trimmed name', async () => {
    const rpcMock = jest.fn(async () => ({ data: null, error: null }));
    mockSupabase = makeMockSupabase({ rpc: rpcMock as never });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useRenamePlaceholder(), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync({
        memberId: 'm1',
        groupId: 'g1',
        displayName: '  New Name  ',
      });
    });

    // placeholderNameSchema.trim() strips whitespace before passing to RPC
    expect(rpcMock).toHaveBeenCalledWith('rename_placeholder', {
      p_member_id: 'm1',
      p_new_name: 'New Name',
    });
  });

  it('rejects an empty string via placeholderNameSchema BEFORE calling Supabase', async () => {
    const rpcMock = jest.fn(async () => ({ data: null, error: null }));
    mockSupabase = makeMockSupabase({ rpc: rpcMock as never });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useRenamePlaceholder(), { wrapper: Wrapper });
    await act(async () => {
      await expect(
        result.current.mutateAsync({ memberId: 'm1', groupId: 'g1', displayName: '   ' }),
      ).rejects.toThrow(/Name is required/);
    });

    // Critical: validation must run BEFORE the network call
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('invalidates queryKeys.groupMembers(vars.groupId) on success', async () => {
    const rpcMock = jest.fn(async () => ({ data: null, error: null }));
    mockSupabase = makeMockSupabase({ rpc: rpcMock as never });
    const { Wrapper, invalidateSpy } = makeWrapper();

    const { result } = renderHook(() => useRenamePlaceholder(), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync({ memberId: 'm1', groupId: 'g1', displayName: 'Bob' });
    });

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.groupMembers('g1') });
  });

  it('surfaces the Supabase error verbatim', async () => {
    const supabaseErr = { message: 'Not a member of this group', code: 'P0001' };
    const rpcMock = jest.fn(async () => ({ data: null, error: supabaseErr }));
    mockSupabase = makeMockSupabase({ rpc: rpcMock as never });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useRenamePlaceholder(), { wrapper: Wrapper });
    await act(async () => {
      await expect(
        result.current.mutateAsync({ memberId: 'm1', groupId: 'g1', displayName: 'Valid' }),
      ).rejects.toEqual(supabaseErr);
    });
  });
});
