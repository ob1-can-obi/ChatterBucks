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

import { useJoinGroup } from '@/lib/hooks/useJoinGroup';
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

describe('useJoinGroup', () => {
  beforeEach(() => {
    mockSupabase = makeMockSupabase();
  });

  it('calls join_group_via_invite RPC and returns { groupId }', async () => {
    const rpc = jest.fn(async () => ({ data: 'group-1', error: null }));
    mockSupabase = makeMockSupabase({ rpc: rpc as never });
    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useJoinGroup(), { wrapper: Wrapper });
    await act(async () => {
      const res = await result.current.mutateAsync({ token: 'tok-abc' });
      expect(res).toEqual({ groupId: 'group-1' });
    });
    expect(rpc).toHaveBeenCalledWith('join_group_via_invite', { p_token: 'tok-abc' });
  });

  it('returns null when RPC returns null (invalid/revoked token)', async () => {
    const rpc = jest.fn(async () => ({ data: null, error: null }));
    mockSupabase = makeMockSupabase({ rpc: rpc as never });
    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useJoinGroup(), { wrapper: Wrapper });
    await act(async () => {
      const res = await result.current.mutateAsync({ token: 'tok-x' });
      expect(res).toBeNull();
    });
  });

  it('propagates supabase.rpc errors', async () => {
    const rpc = jest.fn(async () => ({ data: null, error: { message: 'boom' } }));
    mockSupabase = makeMockSupabase({ rpc: rpc as never });
    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useJoinGroup(), { wrapper: Wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync({ token: 'tok-x' })).rejects.toEqual({ message: 'boom' });
    });
  });

  it('invalidates queryKeys.groups() and queryKeys.groupMembers(groupId) on success', async () => {
    const rpc = jest.fn(async () => ({ data: 'group-1', error: null }));
    mockSupabase = makeMockSupabase({ rpc: rpc as never });
    const { Wrapper, invalidateSpy } = makeWrapper();
    const { result } = renderHook(() => useJoinGroup(), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync({ token: 'tok-abc' });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.groups() });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.groupMembers('group-1') });
  });
});
