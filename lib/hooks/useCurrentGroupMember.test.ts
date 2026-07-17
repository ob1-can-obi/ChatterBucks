/* eslint-disable import/first -- jest.mock must precede import of the hook under test */
import { renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { makeMockSupabase } from '../../test-utils/mock-supabase';

let mockSupabase = makeMockSupabase();
jest.mock('@/lib/supabase', () => ({
  get supabase() {
    return mockSupabase;
  },
}));

import { useCurrentGroupMember } from '@/lib/hooks/useCurrentGroupMember';
import { queryKeys } from '@/lib/hooks/queryKeys';

function wrapper({ children }: { children: React.ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return React.createElement(QueryClientProvider, { client: qc }, children);
}

/**
 * useCurrentGroupMember contract tests — locks in the fix for bug
 * #currentmemberid-derivation. Whenever this hook resolves, chat.tsx uses its
 * value directly for isOwn checks; nothing else derives currentMemberId. So the
 * shape of the query below IS the contract downstream depends on.
 */
describe('useCurrentGroupMember', () => {
  beforeEach(() => {
    mockSupabase = makeMockSupabase();
  });

  it('uses queryKeys.currentGroupMember(id)', () => {
    expect(queryKeys.currentGroupMember('g1')).toEqual([
      'chatterbucks',
      'currentGroupMember',
      'g1',
    ]);
  });

  it('queries group_members scoped to (group_id, user_id, status="claimed") LIMIT 1 and returns the id', async () => {
    const maybeSingleMock = jest.fn(async () => ({ data: { id: 'gm-42' }, error: null }));
    const limitMock = jest.fn(() => ({ maybeSingle: maybeSingleMock }));
    const eqStatus = jest.fn(() => ({ limit: limitMock }));
    const eqUser = jest.fn(() => ({ eq: eqStatus }));
    const eqGroup = jest.fn(() => ({ eq: eqUser }));
    const selectMock = jest.fn(() => ({ eq: eqGroup }));
    const fromMock = jest.fn(() => ({ select: selectMock }));

    const getUserMock = jest.fn(async () => ({
      data: { user: { id: 'user-alice', email_confirmed_at: null } },
      error: null,
    }));
    mockSupabase = makeMockSupabase({
      from: fromMock as never,
      auth: { getUser: getUserMock } as never,
    });

    const { result } = renderHook(() => useCurrentGroupMember('g1'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(fromMock).toHaveBeenCalledWith('group_members');
    expect(selectMock).toHaveBeenCalledWith('id');
    expect(eqGroup).toHaveBeenCalledWith('group_id', 'g1');
    expect(eqUser).toHaveBeenCalledWith('user_id', 'user-alice');
    expect(eqStatus).toHaveBeenCalledWith('status', 'claimed');
    expect(limitMock).toHaveBeenCalledWith(1);
    expect(maybeSingleMock).toHaveBeenCalled();
    expect(result.current.data).toBe('gm-42');
  });

  it('returns null when the current user has no claimed row in this group', async () => {
    const maybeSingleMock = jest.fn(async () => ({ data: null, error: null }));
    const limitMock = jest.fn(() => ({ maybeSingle: maybeSingleMock }));
    const eqStatus = jest.fn(() => ({ limit: limitMock }));
    const eqUser = jest.fn(() => ({ eq: eqStatus }));
    const eqGroup = jest.fn(() => ({ eq: eqUser }));
    const selectMock = jest.fn(() => ({ eq: eqGroup }));
    const fromMock = jest.fn(() => ({ select: selectMock }));
    mockSupabase = makeMockSupabase({ from: fromMock as never });

    const { result } = renderHook(() => useCurrentGroupMember('g1'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });

  it('returns null (without querying the DB) when auth.getUser returns no user', async () => {
    const fromMock = jest.fn();
    const getUserMock = jest.fn(async () => ({ data: { user: null }, error: null }));
    mockSupabase = makeMockSupabase({
      from: fromMock as never,
      auth: { getUser: getUserMock } as never,
    });

    const { result } = renderHook(() => useCurrentGroupMember('g1'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(fromMock).not.toHaveBeenCalled();
    expect(result.current.data).toBeNull();
  });

  it('stays disabled (idle) when groupId is empty — prevents ["...","currentGroupMember",""] cache pollution', async () => {
    const fromMock = jest.fn();
    mockSupabase = makeMockSupabase({ from: fromMock as never });

    const { result } = renderHook(() => useCurrentGroupMember(''), { wrapper });
    await new Promise((r) => setTimeout(r, 10));
    expect(result.current.fetchStatus).toBe('idle');
    expect(fromMock).not.toHaveBeenCalled();
  });

  it('re-throws the Supabase error verbatim', async () => {
    const supabaseErr = { message: 'permission denied for table group_members', code: '42501' };
    const maybeSingleMock = jest.fn(async () => ({ data: null, error: supabaseErr }));
    const limitMock = jest.fn(() => ({ maybeSingle: maybeSingleMock }));
    const eqStatus = jest.fn(() => ({ limit: limitMock }));
    const eqUser = jest.fn(() => ({ eq: eqStatus }));
    const eqGroup = jest.fn(() => ({ eq: eqUser }));
    const selectMock = jest.fn(() => ({ eq: eqGroup }));
    const fromMock = jest.fn(() => ({ select: selectMock }));
    mockSupabase = makeMockSupabase({ from: fromMock as never });

    const { result } = renderHook(() => useCurrentGroupMember('g1'), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toEqual(supabaseErr);
  });
});
