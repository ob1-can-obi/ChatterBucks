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

import { useRevokeClaim } from '@/lib/hooks/useRevokeClaim';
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

describe('useRevokeClaim', () => {
  beforeEach(() => {
    mockSupabase = makeMockSupabase();
    mockUserId = 'user-alice';
  });

  // Plan 02 shipped this RPC as `revoke_placeholder_claim` (returns TEXT: new token).
  // Plan 01-06 <interfaces> named it `revoke_claim` (returns void). Rule 3 deviation:
  // use the shipped name/signature — see SUMMARY.md.
  it('calls rpc("revoke_placeholder_claim", { p_member_id }) — deviates from plan name per Plan 02', async () => {
    const rpcMock = jest.fn(async () => ({ data: 'new-token-abc', error: null }));
    mockSupabase = makeMockSupabase({ rpc: rpcMock as never });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useRevokeClaim(), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync({ memberId: 'm1', groupId: 'g1' });
    });

    expect(rpcMock).toHaveBeenCalledWith('revoke_placeholder_claim', { p_member_id: 'm1' });
  });

  it('invalidates queryKeys.groupMembers(vars.groupId) on success', async () => {
    const rpcMock = jest.fn(async () => ({ data: 'new-token', error: null }));
    mockSupabase = makeMockSupabase({ rpc: rpcMock as never });
    const { Wrapper, invalidateSpy } = makeWrapper();

    const { result } = renderHook(() => useRevokeClaim(), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync({ memberId: 'm1', groupId: 'g1' });
    });

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.groupMembers('g1') });
  });

  it('surfaces the Supabase error verbatim', async () => {
    const supabaseErr = { message: 'Not a member of this group', code: 'P0001' };
    const rpcMock = jest.fn(async () => ({ data: null, error: supabaseErr }));
    mockSupabase = makeMockSupabase({ rpc: rpcMock as never });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useRevokeClaim(), { wrapper: Wrapper });
    await act(async () => {
      await expect(
        result.current.mutateAsync({ memberId: 'm1', groupId: 'g1' }),
      ).rejects.toEqual(supabaseErr);
    });
  });

  it('invalidates queryKeys.currentGroupMember(groupId, userId) on success (P2-01 fix)', async () => {
    const rpcMock = jest.fn(async () => ({ data: 'new-token', error: null }));
    mockSupabase = makeMockSupabase({ rpc: rpcMock as never });
    const { Wrapper, invalidateSpy } = makeWrapper();

    const { result } = renderHook(() => useRevokeClaim(), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync({ memberId: 'm1', groupId: 'g1' });
    });

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: queryKeys.currentGroupMember('g1', 'user-alice'),
    });
  });
});
