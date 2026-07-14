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

import { useGroup } from '@/lib/hooks/useGroup';
import { queryKeys } from '@/lib/hooks/queryKeys';

function wrapper({ children }: { children: React.ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return React.createElement(QueryClientProvider, { client: qc }, children);
}

describe('useGroup', () => {
  beforeEach(() => {
    mockSupabase = makeMockSupabase();
  });

  it('uses queryKeys.group(id) — verified by factory', () => {
    expect(queryKeys.group('g1')).toEqual(['chatterbucks', 'groups', 'g1']);
  });

  it('calls .from("groups").select(...).eq("id", id).single() and returns the row', async () => {
    const row = {
      id: 'g1',
      name: 'Trip A',
      settlement_currency: 'USD',
      created_by: 'u1',
      created_at: '2026-07-14T00:00:00Z',
      updated_at: '2026-07-14T00:00:00Z',
    };
    const singleMock = jest.fn(async () => ({ data: row, error: null }));
    const eqMock = jest.fn(() => ({ single: singleMock }));
    const selectMock = jest.fn(() => ({ eq: eqMock }));
    const fromMock = jest.fn(() => ({ select: selectMock }));
    mockSupabase = makeMockSupabase({ from: fromMock as never });

    const { result } = renderHook(() => useGroup('g1'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(fromMock).toHaveBeenCalledWith('groups');
    expect(selectMock).toHaveBeenCalledWith(
      'id, name, settlement_currency, created_by, created_at, updated_at',
    );
    expect(eqMock).toHaveBeenCalledWith('id', 'g1');
    expect(singleMock).toHaveBeenCalled();
    expect(result.current.data).toEqual(row);
  });

  it('stays disabled (idle) when groupId is an empty string', async () => {
    const fromMock = jest.fn();
    mockSupabase = makeMockSupabase({ from: fromMock as never });

    const { result } = renderHook(() => useGroup(''), { wrapper });
    // Give React a tick to flush effects; if enabled: false is honored, from is never called.
    await new Promise((r) => setTimeout(r, 10));
    expect(result.current.fetchStatus).toBe('idle');
    expect(fromMock).not.toHaveBeenCalled();
  });

  it('re-throws the Supabase error verbatim', async () => {
    const supabaseErr = { message: 'row not found', code: 'PGRST116' };
    const singleMock = jest.fn(async () => ({ data: null, error: supabaseErr }));
    const eqMock = jest.fn(() => ({ single: singleMock }));
    const selectMock = jest.fn(() => ({ eq: eqMock }));
    const fromMock = jest.fn(() => ({ select: selectMock }));
    mockSupabase = makeMockSupabase({ from: fromMock as never });

    const { result } = renderHook(() => useGroup('g1'), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toEqual(supabaseErr);
  });
});
