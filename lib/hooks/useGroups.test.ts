/* eslint-disable import/first --
 * The `let mockSupabase` and `jest.mock` MUST run before importing the hook under
 * test, so subsequent imports resolve `@/lib/supabase` through the mock (getter form
 * lets each test swap the underlying object without re-mocking). Disabling
 * `import/first` here is deliberate.
 */
import { renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { makeMockSupabase } from '../../test-utils/mock-supabase';

// Replace the singleton with a per-test mock. Getter form re-reads on every access.
let mockSupabase = makeMockSupabase();
jest.mock('@/lib/supabase', () => ({
  get supabase() {
    return mockSupabase;
  },
}));

import { useGroups } from '@/lib/hooks/useGroups';
import { queryKeys } from '@/lib/hooks/queryKeys';

function wrapper({ children }: { children: React.ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return React.createElement(QueryClientProvider, { client: qc }, children);
}

describe('useGroups', () => {
  beforeEach(() => {
    mockSupabase = makeMockSupabase();
  });

  it('exports a query key matching queryKeys.groups()', () => {
    expect(queryKeys.groups()).toEqual(['chatterbucks', 'groups']);
  });

  it('calls supabase.from("groups").select(...).order("updated_at", { ascending: false }) and returns rows on success', async () => {
    const rows = [
      {
        id: 'g1',
        name: 'Trip A',
        settlement_currency: 'USD',
        updated_at: '2026-07-14T00:00:00Z',
        group_members: [{ count: 3 }],
      },
    ];
    const orderMock = jest.fn(async () => ({ data: rows, error: null }));
    const selectMock = jest.fn(() => ({ order: orderMock }));
    const fromMock = jest.fn(() => ({ select: selectMock }));
    mockSupabase = makeMockSupabase({ from: fromMock as never });

    const { result } = renderHook(() => useGroups(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(fromMock).toHaveBeenCalledWith('groups');
    expect(selectMock).toHaveBeenCalledWith(
      'id, name, settlement_currency, updated_at, group_members(count)',
    );
    expect(orderMock).toHaveBeenCalledWith('updated_at', { ascending: false });
    expect(result.current.data).toEqual(rows);
  });

  it('re-throws the Supabase error verbatim (no wrapping)', async () => {
    const supabaseErr = { message: 'permission denied for table groups', code: '42501' };
    const orderMock = jest.fn(async () => ({ data: null, error: supabaseErr }));
    const selectMock = jest.fn(() => ({ order: orderMock }));
    const fromMock = jest.fn(() => ({ select: selectMock }));
    mockSupabase = makeMockSupabase({ from: fromMock as never });

    const { result } = renderHook(() => useGroups(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toEqual(supabaseErr);
  });
});
