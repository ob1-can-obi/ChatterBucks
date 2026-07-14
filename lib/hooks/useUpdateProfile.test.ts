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

import { useUpdateProfile } from '@/lib/hooks/useUpdateProfile';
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

describe('useUpdateProfile', () => {
  beforeEach(() => {
    mockSupabase = makeMockSupabase();
  });

  it('calls auth.getUser() then .from("users").update(patch).eq("id", user.id)', async () => {
    const getUserMock = jest.fn(async () => ({
      data: { user: { id: 'test-user', email_confirmed_at: '2026-07-14T00:00:00Z' } },
      error: null,
    }));
    const eqMock = jest.fn(async () => ({ data: null, error: null }));
    const updateMock = jest.fn(() => ({ eq: eqMock }));
    const fromMock = jest.fn(() => ({ update: updateMock }));

    mockSupabase = makeMockSupabase({
      from: fromMock as never,
      auth: { ...makeMockSupabase().auth, getUser: getUserMock } as never,
    });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUpdateProfile(), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync({ display_name: 'New Name', avatar_url: null });
    });

    expect(getUserMock).toHaveBeenCalled();
    expect(fromMock).toHaveBeenCalledWith('users');
    expect(updateMock).toHaveBeenCalledWith({ display_name: 'New Name', avatar_url: null });
    expect(eqMock).toHaveBeenCalledWith('id', 'test-user');
  });

  it('invalidates BOTH queryKeys.profile() AND the broad [chatterbucks, groupMembers] prefix', async () => {
    const getUserMock = jest.fn(async () => ({
      data: { user: { id: 'test-user', email_confirmed_at: '2026-07-14T00:00:00Z' } },
      error: null,
    }));
    const eqMock = jest.fn(async () => ({ data: null, error: null }));
    const updateMock = jest.fn(() => ({ eq: eqMock }));
    const fromMock = jest.fn(() => ({ update: updateMock }));

    mockSupabase = makeMockSupabase({
      from: fromMock as never,
      auth: { ...makeMockSupabase().auth, getUser: getUserMock } as never,
    });
    const { Wrapper, invalidateSpy } = makeWrapper();

    const { result } = renderHook(() => useUpdateProfile(), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync({ display_name: 'New' });
    });

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.profile() });
    // Narrower option chosen — partial match on [chatterbucks, groupMembers] catches every
    // specific [chatterbucks, groupMembers, <groupId>] without also invalidating unrelated caches
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: [...queryKeys.all, 'groupMembers'],
    });
  });

  it('throws "Not signed in" when auth.getUser returns { user: null }', async () => {
    const getUserMock = jest.fn(async () => ({ data: { user: null }, error: null }));
    mockSupabase = makeMockSupabase({
      auth: { ...makeMockSupabase().auth, getUser: getUserMock } as never,
    });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUpdateProfile(), { wrapper: Wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync({ display_name: 'x' })).rejects.toThrow(
        'Not signed in',
      );
    });
  });

  it('surfaces the Supabase update error verbatim', async () => {
    const getUserMock = jest.fn(async () => ({
      data: { user: { id: 'test-user', email_confirmed_at: '2026-07-14T00:00:00Z' } },
      error: null,
    }));
    const supabaseErr = { message: 'permission denied for table users', code: '42501' };
    const eqMock = jest.fn(async () => ({ data: null, error: supabaseErr }));
    const updateMock = jest.fn(() => ({ eq: eqMock }));
    const fromMock = jest.fn(() => ({ update: updateMock }));

    mockSupabase = makeMockSupabase({
      from: fromMock as never,
      auth: { ...makeMockSupabase().auth, getUser: getUserMock } as never,
    });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUpdateProfile(), { wrapper: Wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync({ display_name: 'x' })).rejects.toEqual(
        supabaseErr,
      );
    });
  });
});
