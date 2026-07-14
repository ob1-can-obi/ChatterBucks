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

// Mock buildClaimUrl so we can assert on the returned URL without needing token validation
jest.mock('@/lib/invites', () => ({
  buildClaimUrl: jest.fn((token: string) => `https://chatterbucks.app/claim/${token}`),
  buildInviteUrl: jest.fn((token: string) => `https://chatterbucks.app/join/${token}`),
}));

import { useAddPlaceholder } from '@/lib/hooks/useAddPlaceholder';
import { queryKeys } from '@/lib/hooks/queryKeys';
import { buildClaimUrl } from '@/lib/invites';

function makeWrapper() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const invalidateSpy = jest.spyOn(qc, 'invalidateQueries');
  const Wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: qc }, children);
  return { Wrapper, qc, invalidateSpy };
}

/**
 * Build a mock supabase whose `.from(table)` returns:
 *  - table === 'group_members': the insert chain returning { id: memberId }
 *  - table === 'member_claim_links': the select chain returning { token }
 */
function makeInsertAndSelectFrom(memberId: string, token: string) {
  const insertSingle = jest.fn(async () => ({ data: { id: memberId }, error: null }));
  const insertSelect = jest.fn(() => ({ single: insertSingle }));
  const insert = jest.fn(() => ({ select: insertSelect }));

  const linkSingle = jest.fn(async () => ({ data: { token }, error: null }));
  const linkIs2 = jest.fn(() => ({ single: linkSingle }));
  const linkIs1 = jest.fn(() => ({ is: linkIs2 }));
  const linkEq = jest.fn(() => ({ is: linkIs1 }));
  const linkSelect = jest.fn(() => ({ eq: linkEq }));

  const from = jest.fn((table: string) => {
    if (table === 'group_members') return { insert };
    if (table === 'member_claim_links') return { select: linkSelect };
    throw new Error(`Unexpected table: ${table}`);
  });

  return {
    from,
    insert,
    insertSelect,
    insertSingle,
    linkSelect,
    linkEq,
    linkIs1,
    linkIs2,
    linkSingle,
  };
}

describe('useAddPlaceholder', () => {
  beforeEach(() => {
    mockSupabase = makeMockSupabase();
    (buildClaimUrl as jest.Mock).mockClear();
  });

  it('inserts a placeholder row and reads back the trigger-generated claim link token', async () => {
    const mocks = makeInsertAndSelectFrom('member-1', 'tok-abc');
    mockSupabase = makeMockSupabase({ from: mocks.from as never });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useAddPlaceholder(), { wrapper: Wrapper });
    await act(async () => {
      const res = await result.current.mutateAsync({ groupId: 'g1', displayName: 'Sarah' });
      expect(res).toEqual({
        memberId: 'member-1',
        token: 'tok-abc',
        claimUrl: 'https://chatterbucks.app/claim/tok-abc',
      });
    });

    // Verify the INSERT payload matches D-13 shape + RLS constraint (placeholder + user_id null)
    expect(mocks.insert).toHaveBeenCalledWith({
      group_id: 'g1',
      display_name: 'Sarah',
      status: 'placeholder',
      user_id: null,
    });
    // Verify the token read scopes on group_member_id, revoked_at IS NULL, claimed_at IS NULL
    expect(mocks.linkSelect).toHaveBeenCalledWith('token');
    expect(mocks.linkEq).toHaveBeenCalledWith('group_member_id', 'member-1');
    expect(mocks.linkIs1).toHaveBeenCalledWith('revoked_at', null);
    expect(mocks.linkIs2).toHaveBeenCalledWith('claimed_at', null);
    // Verify buildClaimUrl was called with the returned token
    expect(buildClaimUrl).toHaveBeenCalledWith('tok-abc');
  });

  it('invalidates BOTH queryKeys.groupMembers(vars.groupId) AND queryKeys.groups() on success', async () => {
    const mocks = makeInsertAndSelectFrom('member-1', 'tok-abc');
    mockSupabase = makeMockSupabase({ from: mocks.from as never });
    const { Wrapper, invalidateSpy } = makeWrapper();

    const { result } = renderHook(() => useAddPlaceholder(), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync({ groupId: 'g1', displayName: 'Sarah' });
    });

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.groupMembers('g1') });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.groups() });
  });

  it('surfaces the INSERT error verbatim', async () => {
    const supabaseErr = { message: 'permission denied for table group_members', code: '42501' };
    const insertSingle = jest.fn(async () => ({ data: null, error: supabaseErr }));
    const insertSelect = jest.fn(() => ({ single: insertSingle }));
    const insert = jest.fn(() => ({ select: insertSelect }));
    const from = jest.fn(() => ({ insert }));
    mockSupabase = makeMockSupabase({ from: from as never });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useAddPlaceholder(), { wrapper: Wrapper });
    await act(async () => {
      await expect(
        result.current.mutateAsync({ groupId: 'g1', displayName: 'Sarah' }),
      ).rejects.toEqual(supabaseErr);
    });
  });

  it('throws a legible error when the trigger did not generate a claim link', async () => {
    const insertSingle = jest.fn(async () => ({ data: { id: 'member-1' }, error: null }));
    const insertSelect = jest.fn(() => ({ single: insertSingle }));
    const insert = jest.fn(() => ({ select: insertSelect }));
    const linkSingle = jest.fn(async () => ({ data: null, error: null }));
    const linkIs2 = jest.fn(() => ({ single: linkSingle }));
    const linkIs1 = jest.fn(() => ({ is: linkIs2 }));
    const linkEq = jest.fn(() => ({ is: linkIs1 }));
    const linkSelect = jest.fn(() => ({ eq: linkEq }));
    const from = jest.fn((table: string) => {
      if (table === 'group_members') return { insert };
      return { select: linkSelect };
    });
    mockSupabase = makeMockSupabase({ from: from as never });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useAddPlaceholder(), { wrapper: Wrapper });
    await act(async () => {
      await expect(
        result.current.mutateAsync({ groupId: 'g1', displayName: 'Sarah' }),
      ).rejects.toThrow('Claim link not generated');
    });
  });
});
