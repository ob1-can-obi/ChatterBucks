/* eslint-disable import/first -- jest.mock must precede import of the hook under test */
import { renderHook, act } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import * as ImageManipulator from 'expo-image-manipulator';
import { SaveFormat } from 'expo-image-manipulator';
import { makeMockSupabase } from '../../test-utils/mock-supabase';

let mockSupabase = makeMockSupabase();
jest.mock('@/lib/supabase', () => ({
  get supabase() {
    return mockSupabase;
  },
}));

// Mock fetch + blob for the upload path
const mockBlob = { size: 512 * 1024 } as Blob; // 512 KB — well under 10 MB limit
const mockFetch = jest.fn(async () => ({
  blob: async () => mockBlob,
}));
global.fetch = mockFetch as unknown as typeof fetch;

import { useUploadChatImage } from '@/lib/hooks/useUploadChatImage';

function makeWrapper() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const Wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: qc }, children);
  return { Wrapper };
}

const VARS = {
  uri: 'file://photo.heic',
  groupId: 'group-abc',
  messageId: 'msg-uuid-123',
};

describe('useUploadChatImage', () => {
  beforeEach(() => {
    mockSupabase = makeMockSupabase();
    mockFetch.mockClear();
    (ImageManipulator.manipulateAsync as jest.Mock).mockClear();
  });

  // Test 1: manipulateAsync called with exact 4 arguments (D-11)
  it('calls ImageManipulator.manipulateAsync with resize {width: 2576}, compress 0.85, SaveFormat.JPEG', async () => {
    const uploadMock = jest.fn(async () => ({ data: { path: `${VARS.groupId}/${VARS.messageId}/photo.jpg` }, error: null }));
    const storageMock = { from: jest.fn((_b: string) => ({ upload: uploadMock, createSignedUrl: jest.fn() })) };
    const fromMock = jest.fn((_table: string) => ({
      insert: jest.fn(() => ({
        select: jest.fn(() => ({
          single: jest.fn(async () => ({ data: { id: 'att-1' }, error: null })),
        })),
      })),
    }));
    mockSupabase = makeMockSupabase({ storage: storageMock, from: fromMock });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUploadChatImage(), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync(VARS);
    });

    expect(ImageManipulator.manipulateAsync).toHaveBeenCalledWith(
      VARS.uri,
      [{ resize: { width: 2576 } }],
      { compress: 0.85, format: SaveFormat.JPEG },
    );
  });

  // Test 2: Compression runs UNCONDITIONALLY — no extension check (Pitfall 6)
  it('calls manipulateAsync even for a non-HEIC URI (no extension guard — Pitfall 6)', async () => {
    const uploadMock = jest.fn(async () => ({ data: { path: 'some-path' }, error: null }));
    const storageMock = { from: jest.fn(() => ({ upload: uploadMock, createSignedUrl: jest.fn() })) };
    const fromMock = jest.fn((_table: string) => ({
      insert: jest.fn(() => ({
        select: jest.fn(() => ({
          single: jest.fn(async () => ({ data: { id: 'att-1' }, error: null })),
        })),
      })),
    }));
    mockSupabase = makeMockSupabase({ storage: storageMock, from: fromMock });
    const { Wrapper } = makeWrapper();

    const jpegVars = { ...VARS, uri: 'file://already.jpg' };
    const { result } = renderHook(() => useUploadChatImage(), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync(jpegVars);
    });

    // Must be called regardless of the input extension
    expect(ImageManipulator.manipulateAsync).toHaveBeenCalledTimes(1);
  });

  // Test 3: Upload path is exactly {groupId}/{messageId}/photo.jpg (Pitfall 10 — RLS extracts groupId from foldername)
  it('uploads to path "{groupId}/{messageId}/photo.jpg" (no extra prefix — RLS foldername[1] = groupId)', async () => {
    let capturedPath: string | undefined;
    const uploadMock = jest.fn(async (path: string) => {
      capturedPath = path;
      return { data: { path }, error: null };
    });
    const storageMock = { from: jest.fn(() => ({ upload: uploadMock, createSignedUrl: jest.fn() })) };
    const fromMock = jest.fn((_table: string) => ({
      insert: jest.fn(() => ({
        select: jest.fn(() => ({
          single: jest.fn(async () => ({ data: { id: 'att-1' }, error: null })),
        })),
      })),
    }));
    mockSupabase = makeMockSupabase({ storage: storageMock, from: fromMock });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUploadChatImage(), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync(VARS);
    });

    expect(capturedPath).toBe(`${VARS.groupId}/${VARS.messageId}/photo.jpg`);
  });

  // Test 4: Upload calls supabase.storage.from('chat-images').upload with correct options
  it('uploads to the "chat-images" bucket with contentType: "image/jpeg", upsert: false', async () => {
    let capturedBucket: string | undefined;
    let capturedOptions: unknown;
    const uploadMock = jest.fn(async (_path: string, _blob: unknown, opts: unknown) => {
      capturedOptions = opts;
      return { data: { path: 'ok' }, error: null };
    });
    const storageMock = {
      from: jest.fn((bucket: string) => {
        capturedBucket = bucket;
        return { upload: uploadMock, createSignedUrl: jest.fn() };
      }),
    };
    const fromMock = jest.fn((_table: string) => ({
      insert: jest.fn(() => ({
        select: jest.fn(() => ({
          single: jest.fn(async () => ({ data: { id: 'att-1' }, error: null })),
        })),
      })),
    }));
    mockSupabase = makeMockSupabase({ storage: storageMock, from: fromMock });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUploadChatImage(), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync(VARS);
    });

    expect(capturedBucket).toBe('chat-images');
    expect(capturedOptions).toEqual({ contentType: 'image/jpeg', upsert: false });
  });

  // Test 5: On successful upload, inserts an attachments row with correct fields
  it('inserts attachments row with { storage_path, kind: "image", message_id: null } and returns attachmentId', async () => {
    const uploadMock = jest.fn(async () => ({ data: { path: 'ok' }, error: null }));
    const insertMock = jest.fn(() => ({
      select: jest.fn(() => ({
        single: jest.fn(async () => ({ data: { id: 'att-xyz' }, error: null })),
      })),
    }));
    const fromMock = jest.fn((_table: string) => ({
      insert: insertMock,
    }));
    const storageMock = { from: jest.fn(() => ({ upload: uploadMock, createSignedUrl: jest.fn() })) };
    mockSupabase = makeMockSupabase({ storage: storageMock, from: fromMock });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUploadChatImage(), { wrapper: Wrapper });
    let returnValue: { storagePath: string; attachmentId: string } | undefined;
    await act(async () => {
      returnValue = await result.current.mutateAsync(VARS);
    });

    expect(insertMock).toHaveBeenCalledWith({
      storage_path: `${VARS.groupId}/${VARS.messageId}/photo.jpg`,
      kind: 'image',
      message_id: null,
    });
    expect(returnValue?.attachmentId).toBe('att-xyz');
  });

  // Test 6: Returns { storagePath, attachmentId } with correct shape
  it('returns { storagePath: "{groupId}/{messageId}/photo.jpg", attachmentId } on success', async () => {
    const uploadMock = jest.fn(async () => ({ data: { path: 'ok' }, error: null }));
    const fromMock = jest.fn((_table: string) => ({
      insert: jest.fn(() => ({
        select: jest.fn(() => ({
          single: jest.fn(async () => ({ data: { id: 'attachment-id-42' }, error: null })),
        })),
      })),
    }));
    const storageMock = { from: jest.fn(() => ({ upload: uploadMock, createSignedUrl: jest.fn() })) };
    mockSupabase = makeMockSupabase({ storage: storageMock, from: fromMock });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUploadChatImage(), { wrapper: Wrapper });
    let returnValue: { storagePath: string; attachmentId: string } | undefined;
    await act(async () => {
      returnValue = await result.current.mutateAsync(VARS);
    });

    expect(returnValue).toEqual({
      storagePath: `${VARS.groupId}/${VARS.messageId}/photo.jpg`,
      attachmentId: 'attachment-id-42',
    });
  });

  // Test 7: On upload error, throws without creating an attachments row (orphan-prevention)
  it('throws on upload error and does NOT call attachments insert (orphan-prevention)', async () => {
    const uploadError = { message: 'Storage quota exceeded', status: 413 };
    const uploadMock = jest.fn(async () => ({ data: null, error: uploadError }));
    const insertMock = jest.fn();
    const fromMock = jest.fn((_table: string) => ({
      insert: insertMock,
    }));
    const storageMock = { from: jest.fn(() => ({ upload: uploadMock, createSignedUrl: jest.fn() })) };
    mockSupabase = makeMockSupabase({ storage: storageMock, from: fromMock });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUploadChatImage(), { wrapper: Wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync(VARS)).rejects.toEqual(uploadError);
    });

    // CRITICAL: attachments row must NOT be created if upload failed (no orphaned blobs)
    expect(insertMock).not.toHaveBeenCalled();
  });

  // Test 8: On attachments insert error, throws
  it('throws on attachments insert error (accepted: blob already uploaded — Phase 8+ purge sweep)', async () => {
    const uploadMock = jest.fn(async () => ({ data: { path: 'ok' }, error: null }));
    const insertError = { message: 'RLS violation', code: '42501' };
    const fromMock = jest.fn((_table: string) => ({
      insert: jest.fn(() => ({
        select: jest.fn(() => ({
          single: jest.fn(async () => ({ data: null, error: insertError })),
        })),
      })),
    }));
    const storageMock = { from: jest.fn(() => ({ upload: uploadMock, createSignedUrl: jest.fn() })) };
    mockSupabase = makeMockSupabase({ storage: storageMock, from: fromMock });
    const { Wrapper } = makeWrapper();

    const { result } = renderHook(() => useUploadChatImage(), { wrapper: Wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync(VARS)).rejects.toEqual(insertError);
    });
  });

  // Source grep: no HEIC extension check (Pitfall 6 — never guard on URI extension)
  it('source file does NOT contain an extension-based HEIC guard (Pitfall 6 — unconditional compression)', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require('fs');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const path = require('path');
    const source = fs.readFileSync(
      path.resolve(__dirname, './useUploadChatImage.ts'),
      'utf8',
    );
    // Any of these patterns would indicate a conditional HEIC guard — forbidden
    expect(source).not.toMatch(/endsWith\('\.heic'\)/);
    expect(source).not.toMatch(/toLowerCase\(\).*heic/);
    expect(source).not.toMatch(/\.heic/i.source === '(?:i)' ? /\.heic/i : /endsWith.*heic/i);
  });
});
