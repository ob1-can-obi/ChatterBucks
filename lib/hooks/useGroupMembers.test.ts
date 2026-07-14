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

import { useGroupMembers } from '@/lib/hooks/useGroupMembers';
import { queryKeys } from '@/lib/hooks/queryKeys';

function wrapper({ children }: { children: React.ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return React.createElement(QueryClientProvider, { client: qc }, children);
}

describe('useGroupMembers', () => {
  beforeEach(() => {
    mockSupabase = makeMockSupabase();
  });

  it('uses queryKeys.groupMembers(id)', () => {
    expect(queryKeys.groupMembers('g1')).toEqual(['chatterbucks', 'groupMembers', 'g1']);
  });

  it('calls .from("group_members").select(...).eq("group_id", id).order("display_name", asc)', async () => {
    const rows = [
      {
        id: 'm1',
        user_id: 'u1',
        display_name: 'Alice',
        status: 'claimed',
        claimed_at: '2026-07-14T00:00:00Z',
        created_at: '2026-07-14T00:00:00Z',
      },
    ];
    const orderMock = jest.fn(async () => ({ data: rows, error: null }));
    const eqMock = jest.fn(() => ({ order: orderMock }));
    const selectMock = jest.fn(() => ({ eq: eqMock }));
    const fromMock = jest.fn(() => ({ select: selectMock }));
    mockSupabase = makeMockSupabase({ from: fromMock as never });

    const { result } = renderHook(() => useGroupMembers('g1'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(fromMock).toHaveBeenCalledWith('group_members');
    expect(selectMock).toHaveBeenCalledWith(
      'id, user_id, display_name, status, claimed_at, created_at',
    );
    // Scoped by group_id (NOT id or user_id)
    expect(eqMock).toHaveBeenCalledWith('group_id', 'g1');
    // D-20 alphabetical
    expect(orderMock).toHaveBeenCalledWith('display_name', { ascending: true });
    expect(result.current.data).toEqual(rows);
  });

  it('stays disabled (idle) when groupId is empty', async () => {
    const fromMock = jest.fn();
    mockSupabase = makeMockSupabase({ from: fromMock as never });

    const { result } = renderHook(() => useGroupMembers(''), { wrapper });
    await new Promise((r) => setTimeout(r, 10));
    expect(result.current.fetchStatus).toBe('idle');
    expect(fromMock).not.toHaveBeenCalled();
  });

  it('re-throws the Supabase error verbatim', async () => {
    const supabaseErr = { message: 'permission denied for table group_members', code: '42501' };
    const orderMock = jest.fn(async () => ({ data: null, error: supabaseErr }));
    const eqMock = jest.fn(() => ({ order: orderMock }));
    const selectMock = jest.fn(() => ({ eq: eqMock }));
    const fromMock = jest.fn(() => ({ select: selectMock }));
    mockSupabase = makeMockSupabase({ from: fromMock as never });

    const { result } = renderHook(() => useGroupMembers('g1'), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toEqual(supabaseErr);
  });
});
