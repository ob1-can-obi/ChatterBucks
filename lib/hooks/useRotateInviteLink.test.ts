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

jest.mock('@/lib/invites', () => ({
  buildClaimUrl: jest.fn((token: string) => `https://chatterbucks.app/claim/${token}`),
  buildInviteUrl: jest.fn((token: string) => `https://chatterbucks.app/join/${token}`),
}));

import { useRotateInviteLink } from '@/lib/hooks/useRotateInviteLink';
import { queryKeys } from '@/lib/hooks/queryKeys';
import { buildInviteUrl } from '@/lib/invites';

function makeWrapper() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const invalidateSpy = jest.spyOn(qc, 'invalidateQueries');
  const Wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: qc }, children);
  return { Wrapper, qc, invalidateSpy };
}

describe('useRotateInviteLink', () => {
  beforeEach(() => {
    mockSupabase = makeMockSupabase();
    (buildInviteUrl as jest.Mock).mockClear();
  });

  // Plan 02 shipped this RPC as `rotate_group_invite`. Plan 01-06 <interfaces> named it
  // `rotate_invite_link`. Rule 3 deviation: use the shipped name — see SUMMARY.md.
  it('calls rpc("rotate_group_invite", { p_group_id }) and returns {token, inviteUrl}', async () => {
    const rpcMock = jest.fn(async () => ({ data: 'tok-new', error: null }));
    mockSupabase = makeMockSupabase({ rpc: rpcMock as never });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useRotateInviteLink(), { wrapper: Wrapper });
    await act(async () => {
      const res = await result.current.mutateAsync('g1');
      expect(res).toEqual({
        token: 'tok-new',
        inviteUrl: 'https://chatterbucks.app/join/tok-new',
      });
    });

    expect(rpcMock).toHaveBeenCalledWith('rotate_group_invite', { p_group_id: 'g1' });
    expect(buildInviteUrl).toHaveBeenCalledWith('tok-new');
  });

  it('invalidates queryKeys.group(vars) on success', async () => {
    const rpcMock = jest.fn(async () => ({ data: 'tok-new', error: null }));
    mockSupabase = makeMockSupabase({ rpc: rpcMock as never });
    const { Wrapper, invalidateSpy } = makeWrapper();

    const { result } = renderHook(() => useRotateInviteLink(), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync('g1');
    });

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.group('g1') });
  });

  it('throws when RPC returns null (no token)', async () => {
    const rpcMock = jest.fn(async () => ({ data: null, error: null }));
    mockSupabase = makeMockSupabase({ rpc: rpcMock as never });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useRotateInviteLink(), { wrapper: Wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync('g1')).rejects.toThrow('returned no token');
    });
  });

  it('surfaces the Supabase error verbatim', async () => {
    const supabaseErr = { message: 'Not a member of this group', code: 'P0001' };
    const rpcMock = jest.fn(async () => ({ data: null, error: supabaseErr }));
    mockSupabase = makeMockSupabase({ rpc: rpcMock as never });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useRotateInviteLink(), { wrapper: Wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync('g1')).rejects.toEqual(supabaseErr);
    });
  });
});
