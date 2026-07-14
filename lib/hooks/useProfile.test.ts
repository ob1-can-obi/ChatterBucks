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

import { useProfile } from '@/lib/hooks/useProfile';
import { queryKeys } from '@/lib/hooks/queryKeys';

function wrapper({ children }: { children: React.ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return React.createElement(QueryClientProvider, { client: qc }, children);
}

describe('useProfile', () => {
  beforeEach(() => {
    mockSupabase = makeMockSupabase();
  });

  it('uses queryKeys.profile()', () => {
    expect(queryKeys.profile()).toEqual(['chatterbucks', 'profile']);
  });

  it('calls auth.getUser() first, then .from("users").select(...).eq("id", user.id).single()', async () => {
    const profileRow = {
      id: 'test-user',
      display_name: 'Alice',
      avatar_url: null,
      created_at: '2026-07-14T00:00:00Z',
    };
    const getUserMock = jest.fn(async () => ({
      data: { user: { id: 'test-user', email_confirmed_at: null } },
      error: null,
    }));
    const singleMock = jest.fn(async () => ({ data: profileRow, error: null }));
    const eqMock = jest.fn(() => ({ single: singleMock }));
    const selectMock = jest.fn(() => ({ eq: eqMock }));
    const fromMock = jest.fn(() => ({ select: selectMock }));

    mockSupabase = makeMockSupabase({
      from: fromMock as never,
      auth: { ...makeMockSupabase().auth, getUser: getUserMock } as never,
    });

    const { result } = renderHook(() => useProfile(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(getUserMock).toHaveBeenCalled();
    expect(fromMock).toHaveBeenCalledWith('users');
    expect(selectMock).toHaveBeenCalledWith('id, display_name, avatar_url, created_at');
    expect(eqMock).toHaveBeenCalledWith('id', 'test-user');
    expect(singleMock).toHaveBeenCalled();
    expect(result.current.data).toEqual(profileRow);
  });

  it('throws "Not signed in" when auth.getUser returns { user: null }', async () => {
    const getUserMock = jest.fn(async () => ({ data: { user: null }, error: null }));
    mockSupabase = makeMockSupabase({
      auth: { ...makeMockSupabase().auth, getUser: getUserMock } as never,
    });

    const { result } = renderHook(() => useProfile(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect((result.current.error as Error).message).toBe('Not signed in');
  });

  it('surfaces the Supabase error from the users table select verbatim', async () => {
    const getUserMock = jest.fn(async () => ({
      data: { user: { id: 'test-user', email_confirmed_at: null } },
      error: null,
    }));
    const supabaseErr = { message: 'permission denied for table users', code: '42501' };
    const singleMock = jest.fn(async () => ({ data: null, error: supabaseErr }));
    const eqMock = jest.fn(() => ({ single: singleMock }));
    const selectMock = jest.fn(() => ({ eq: eqMock }));
    const fromMock = jest.fn(() => ({ select: selectMock }));
    mockSupabase = makeMockSupabase({
      from: fromMock as never,
      auth: { ...makeMockSupabase().auth, getUser: getUserMock } as never,
    });

    const { result } = renderHook(() => useProfile(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toEqual(supabaseErr);
  });
});
