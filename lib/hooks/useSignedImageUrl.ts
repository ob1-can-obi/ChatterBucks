import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { queryKeys } from '@/lib/hooks/queryKeys';

/**
 * Signed URL TTL: Supabase default is 3600 seconds (1 hour).
 * We request a 1-hour TTL so image bubbles remain accessible throughout a typical chat session.
 */
const SIGNED_URL_TTL_SECONDS = 3600;

/**
 * Cache staleTime: 3300 seconds (55 minutes) = 5 minutes before the signed URL TTL expires.
 * This prevents rendering a cached URL that is about to become invalid.
 *
 * T-02-03-04 (DoS mitigation): with a shared queryKey per storage_path, N image bubbles
 * rendering the same path share one createSignedUrl call per hour — no Storage rate limit storm.
 *
 * T-02-03-03 (info-disclosure): signed URLs are per-object with a 1-hour TTL; leaking one
 * does not grant access to others; cache is in-memory (QueryClient), not persisted to disk.
 *
 * D-11 / Pitfall 10: chat-images bucket is PRIVATE — public URL access returns a 403.
 * Always use createSignedUrl. Public URL API must NEVER be used for this bucket.
 */
const CACHE_STALE_TIME_MS = 3300 * 1000; // 55 min — refresh 5 min before TTL expires

/**
 * useSignedImageUrl — cached signed URL retrieval for a chat-images bucket object.
 *
 * Designed for MessageBubble (Plan 05): every image bubble calls this hook with its
 * storage_path; TanStack Query deduplicates across all bubbles with the same path.
 */
export function useSignedImageUrl(storagePath: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.signedImageUrl(storagePath ?? ''),
    enabled: Boolean(storagePath),
    staleTime: CACHE_STALE_TIME_MS,
    queryFn: async (): Promise<string | null> => {
      if (!storagePath) return null;
      const { data, error } = await supabase.storage
        .from('chat-images')
        .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS);
      if (error) throw error;
      return data?.signedUrl ?? null;
    },
  });
}
