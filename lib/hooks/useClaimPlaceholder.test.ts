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

let mockUserId: string | null = 'user-alice';
jest.mock('@/lib/stores/authStore', () => ({
  useAuthStore: (selector: (s: { user: { id: string } | null }) => unknown) =>
    selector(mockUserId ? { user: { id: mockUserId } } : { user: null }),
}));

import { useClaimPlaceholder } from '@/lib/hooks/useClaimPlaceholder';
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

describe('useClaimPlaceholder', () => {
  beforeEach(() => {
    mockSupabase = makeMockSupabase();
    mockUserId = 'user-alice';
  });

  it('calls rpc("claim_placeholder", { p_token }) and returns the group_id on success', async () => {
    const rpcMock = jest.fn(async () => ({ data: 'g-42', error: null }));
    mockSupabase = makeMockSupabase({ rpc: rpcMock as never });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useClaimPlaceholder(), { wrapper: Wrapper });
    await act(async () => {
      const groupId = await result.current.mutateAsync('tok-xyz');
      expect(groupId).toBe('g-42');
    });

    expect(rpcMock).toHaveBeenCalledWith('claim_placeholder', { p_token: 'tok-xyz' });
  });

  it('throws "Link is invalid or already claimed" when RPC returns null (Pitfall 5 race loser)', async () => {
    const rpcMock = jest.fn(async () => ({ data: null, error: null }));
    mockSupabase = makeMockSupabase({ rpc: rpcMock as never });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useClaimPlaceholder(), { wrapper: Wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync('tok-xyz')).rejects.toThrow(
        'Link is invalid or already claimed',
      );
    });
  });

  it('invalidates BOTH queryKeys.groups() AND queryKeys.groupMembers(returnedGroupId)', async () => {
    const rpcMock = jest.fn(async () => ({ data: 'g-42', error: null }));
    mockSupabase = makeMockSupabase({ rpc: rpcMock as never });
    const { Wrapper, invalidateSpy } = makeWrapper();

    const { result } = renderHook(() => useClaimPlaceholder(), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync('tok-xyz');
    });

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.groups() });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.groupMembers('g-42') });
  });

  it('surfaces the Supabase error verbatim', async () => {
    const supabaseErr = { message: 'Not signed in', code: 'PGRST301' };
    const rpcMock = jest.fn(async () => ({ data: null, error: supabaseErr }));
    mockSupabase = makeMockSupabase({ rpc: rpcMock as never });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useClaimPlaceholder(), { wrapper: Wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync('tok-xyz')).rejects.toEqual(supabaseErr);
    });
  });

  it('invalidates queryKeys.currentGroupMember(groupId, userId) on success (P1-03 fix)', async () => {
    const rpcMock = jest.fn(async () => ({ data: 'g-42', error: null }));
    mockSupabase = makeMockSupabase({ rpc: rpcMock as never });
    const { Wrapper, invalidateSpy } = makeWrapper();

    const { result } = renderHook(() => useClaimPlaceholder(), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync('tok-xyz');
    });

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: queryKeys.currentGroupMember('g-42', 'user-alice'),
    });
  });
});
