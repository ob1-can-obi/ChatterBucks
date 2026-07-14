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

import { useCreateGroup } from '@/lib/hooks/useCreateGroup';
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

describe('useCreateGroup', () => {
  beforeEach(() => {
    mockSupabase = makeMockSupabase();
  });

  it('calls rpc("create_group_with_creator", {p_name, p_settlement_currency}) and returns the new id', async () => {
    const rpcMock = jest.fn(async () => ({ data: 'new-group-id', error: null }));
    mockSupabase = makeMockSupabase({ rpc: rpcMock as never });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useCreateGroup(), { wrapper: Wrapper });
    await act(async () => {
      const id = await result.current.mutateAsync({ name: 'Trip', settlement_currency: 'USD' });
      expect(id).toBe('new-group-id');
    });

    expect(rpcMock).toHaveBeenCalledWith('create_group_with_creator', {
      p_name: 'Trip',
      p_settlement_currency: 'USD',
    });
  });

  it('invalidates queryKeys.groups() on success', async () => {
    const rpcMock = jest.fn(async () => ({ data: 'new-group-id', error: null }));
    mockSupabase = makeMockSupabase({ rpc: rpcMock as never });
    const { Wrapper, invalidateSpy } = makeWrapper();

    const { result } = renderHook(() => useCreateGroup(), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync({ name: 'Trip', settlement_currency: 'USD' });
    });

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.groups() });
  });

  it('surfaces the Supabase error verbatim (does not wrap)', async () => {
    const supabaseErr = {
      message: 'permission denied for function create_group_with_creator',
      code: '42501',
    };
    const rpcMock = jest.fn(async () => ({ data: null, error: supabaseErr }));
    mockSupabase = makeMockSupabase({ rpc: rpcMock as never });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useCreateGroup(), { wrapper: Wrapper });
    await act(async () => {
      await expect(
        result.current.mutateAsync({ name: 'Trip', settlement_currency: 'USD' }),
      ).rejects.toEqual(supabaseErr);
    });
  });

  it('throws when RPC returns null (no group_id)', async () => {
    const rpcMock = jest.fn(async () => ({ data: null, error: null }));
    mockSupabase = makeMockSupabase({ rpc: rpcMock as never });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useCreateGroup(), { wrapper: Wrapper });
    await act(async () => {
      await expect(
        result.current.mutateAsync({ name: 'Trip', settlement_currency: 'USD' }),
      ).rejects.toThrow('create_group_with_creator returned no id');
    });
  });
});
