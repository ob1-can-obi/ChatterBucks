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

import { useJoinPreview } from '@/lib/hooks/useJoinPreview';

function makeWrapper() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const Wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: qc }, children);
  return { Wrapper };
}

describe('useJoinPreview', () => {
  beforeEach(() => {
    mockSupabase = makeMockSupabase();
  });

  it('calls supabase.rpc("get_group_invite_preview", { p_token }) and returns the first row', async () => {
    const rpc = jest.fn(async () => ({
      data: [{ group_name: 'Trip to Japan', inviter_display_name: 'Sarah', is_revoked: false }],
      error: null,
    }));
    mockSupabase = makeMockSupabase({ rpc: rpc as never });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useJoinPreview('tok-abc'), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(rpc).toHaveBeenCalledWith('get_group_invite_preview', { p_token: 'tok-abc' });
    expect(result.current.data).toEqual({
      group_name: 'Trip to Japan',
      inviter_display_name: 'Sarah',
      is_revoked: false,
    });
  });

  it('returns null for unknown token (empty rows)', async () => {
    const rpc = jest.fn(async () => ({ data: [], error: null }));
    mockSupabase = makeMockSupabase({ rpc: rpc as never });
    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useJoinPreview('tok-none'), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });

  it('propagates supabase.rpc errors', async () => {
    const rpc = jest.fn(async () => ({ data: null, error: { message: 'boom' } }));
    mockSupabase = makeMockSupabase({ rpc: rpc as never });
    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useJoinPreview('tok-x'), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toEqual({ message: 'boom' });
  });

  it('is disabled (does not fire) when token is empty', async () => {
    const rpc = jest.fn(async () => ({ data: [], error: null }));
    mockSupabase = makeMockSupabase({ rpc: rpc as never });
    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useJoinPreview(''), { wrapper: Wrapper });
    // enabled: false → the query stays idle, not loading
    expect(result.current.fetchStatus).toBe('idle');
    expect(rpc).not.toHaveBeenCalled();
  });
});
