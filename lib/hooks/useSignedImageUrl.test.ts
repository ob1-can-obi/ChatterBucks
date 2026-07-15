/* eslint-disable import/first -- jest.mock must precede import of the hook under test */
import { renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { makeMockSupabase } from '../../test-utils/mock-supabase';
import { queryKeys } from '@/lib/hooks/queryKeys';

// ---------------------------------------------------------------------------
// Mock infrastructure
// ---------------------------------------------------------------------------
let mockCreateSignedUrl = jest.fn(async () => ({
  data: { signedUrl: 'https://signed.example/test.jpg' },
  error: null,
}));

let mockSupabase = makeMockSupabase({
  storage: {
    from: jest.fn((_bucket: string) => ({
      createSignedUrl: mockCreateSignedUrl,
    })),
  },
});

jest.mock('@/lib/supabase', () => ({
  get supabase() {
    return mockSupabase;
  },
}));

import { useSignedImageUrl } from '@/lib/hooks/useSignedImageUrl';

// ---------------------------------------------------------------------------
// Wrapper factory: fresh QueryClient per test
// ---------------------------------------------------------------------------
function makeWrapper() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const Wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: qc }, children);
  return { Wrapper, qc };
}

describe('useSignedImageUrl', () => {
  beforeEach(() => {
    mockCreateSignedUrl = jest.fn(async () => ({
      data: { signedUrl: 'https://signed.example/test.jpg' },
      error: null,
    }));
    mockSupabase = makeMockSupabase({
      storage: {
        from: jest.fn((_bucket: string) => ({
          createSignedUrl: mockCreateSignedUrl,
        })),
      },
    });
  });

  // Test 1: valid storagePath calls createSignedUrl with correct bucket + TTL
  it('calls supabase.storage.from("chat-images").createSignedUrl(path, 3600) and returns signedUrl', async () => {
    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useSignedImageUrl('chat-images/group-1/msg-1/photo.jpg'), {
      wrapper: Wrapper,
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    const storageMock = mockSupabase.storage as { from: jest.Mock };
    expect(storageMock.from).toHaveBeenCalledWith('chat-images');
    expect(mockCreateSignedUrl).toHaveBeenCalledWith(
      'chat-images/group-1/msg-1/photo.jpg',
      3600,
    );
    expect(result.current.data).toBe('https://signed.example/test.jpg');
  });

  // Test 2: disabled when storagePath is null/undefined/empty
  it('stays disabled (idle) when storagePath is null', async () => {
    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useSignedImageUrl(null), { wrapper: Wrapper });
    await new Promise((r) => setTimeout(r, 20));
    expect(result.current.fetchStatus).toBe('idle');
    expect(mockCreateSignedUrl).not.toHaveBeenCalled();
  });

  it('stays disabled (idle) when storagePath is undefined', async () => {
    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useSignedImageUrl(undefined), { wrapper: Wrapper });
    await new Promise((r) => setTimeout(r, 20));
    expect(result.current.fetchStatus).toBe('idle');
    expect(mockCreateSignedUrl).not.toHaveBeenCalled();
  });

  it('stays disabled (idle) when storagePath is empty string', async () => {
    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useSignedImageUrl(''), { wrapper: Wrapper });
    await new Promise((r) => setTimeout(r, 20));
    expect(result.current.fetchStatus).toBe('idle');
    expect(mockCreateSignedUrl).not.toHaveBeenCalled();
  });

  // Test 3: staleTime is 3300 * 1000 ms (55 min, 5 min before 3600s TTL)
  it('two hooks with the same storagePath share one createSignedUrl call (staleTime cache)', async () => {
    // Source grep: grep -c "3300" lib/hooks/useSignedImageUrl.ts => >= 1
    // Runtime complement: two hooks sharing the same QueryClient + same queryKey
    // should result in exactly one createSignedUrl call (shared cache, staleTime=3300s).
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const sharedWrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(QueryClientProvider, { client: qc }, children);

    const { result: r1 } = renderHook(() => useSignedImageUrl('path/img.jpg'), {
      wrapper: sharedWrapper,
    });
    const { result: r2 } = renderHook(() => useSignedImageUrl('path/img.jpg'), {
      wrapper: sharedWrapper,
    });

    await waitFor(() => expect(r1.current.isSuccess).toBe(true));
    await waitFor(() => expect(r2.current.isSuccess).toBe(true));

    // Both hooks return the same data (shared cache entry)
    expect(r1.current.data).toBe('https://signed.example/test.jpg');
    expect(r2.current.data).toBe('https://signed.example/test.jpg');
    // Only ONE createSignedUrl call for both hooks — shared cache key
    expect(mockCreateSignedUrl).toHaveBeenCalledTimes(1);
  });

  // Test 4: queryKey is queryKeys.signedImageUrl(storagePath)
  it('uses queryKeys.signedImageUrl(storagePath) as the query key', async () => {
    const storagePath = 'chat-images/group-1/msg-2/photo.jpg';
    const { Wrapper, qc } = makeWrapper();

    renderHook(() => useSignedImageUrl(storagePath), { wrapper: Wrapper });
    await waitFor(() => {
      return qc.getQueryData(queryKeys.signedImageUrl(storagePath)) !== undefined;
    });

    const cached = qc.getQueryData(queryKeys.signedImageUrl(storagePath));
    expect(cached).toBe('https://signed.example/test.jpg');
  });

  // Test 5: error from createSignedUrl puts the hook in error state
  it('enters error state when createSignedUrl returns an error', async () => {
    const storageError = { message: 'Object not found', status: 404 };
    mockCreateSignedUrl = jest.fn(async () => ({ data: null, error: storageError })) as never;
    mockSupabase = makeMockSupabase({
      storage: {
        from: jest.fn((_bucket: string) => ({
          createSignedUrl: mockCreateSignedUrl,
        })),
      },
    });

    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useSignedImageUrl('path/missing.jpg'), {
      wrapper: Wrapper,
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toEqual(storageError);
  });
});
