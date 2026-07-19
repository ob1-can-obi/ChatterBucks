import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { queryKeys } from '@/lib/hooks/queryKeys';
import { useAuthStore } from '@/lib/stores/authStore';

/**
 * Returns the CURRENT user's group_members.id for a given groupId, or null if the
 * current user is not (yet) a claimed member of the group.
 *
 * Fixes the chicken-and-egg bug at chat.tsx where the old code derived the current
 * member id by scanning message history — which returns null on a fresh group with
 * no messages, causing every optimistic message to be tagged with member_id=null and
 * subsequently rendered as an "other-member" bubble (left-aligned, other style).
 *
 * We fetch this once at mount, cache aggressively (staleTime 5 min), and return a
 * stable string | null that isOwn checks can rely on regardless of message history.
 *
 * Why NOT extend useGroupMembers:
 *   - useGroupMembers is scoped to "all members of a group" (peer visibility, D-11) and
 *     is used by settings.tsx / members.tsx for lists. Deriving currentMemberId from that
 *     hook would either force chat.tsx to depend on the entire members-list payload
 *     (wasteful) or add a client-side .find() that duplicates the same fragility we're
 *     replacing. A dedicated hook with its own query key expresses intent + caches
 *     independently.
 *
 * RLS scoping: SELECT on group_members is scoped to groups the current auth.uid()
 * belongs to (Plan 02 migration), so filtering by (group_id, user_id, status='claimed')
 * server-side returns the single row or nothing — no client-side filtering required.
 *
 * queryKey is scoped by BOTH groupId AND userId (bug fix: chat-gray-after-member-join).
 * The QueryClient is a module-scope singleton in app/_layout.tsx. Without the userId
 * segment, switching users in the same browser session (sign out A, sign in B, sign out B,
 * sign in A) would leave B's cached member id in A's cache entry — causing all of A's own
 * messages to render as "other" because msg.member_id (A's) !== currentMemberId (B's stale
 * cached value). Including userId in the key gives each user an isolated cache slot.
 */
export function useCurrentGroupMember(groupId: string) {
  // Read userId from the auth store (synchronous, no extra network call).
  // The store is populated by initAuthStateListener in app/_layout.tsx before any
  // screen renders. Using the store here rather than supabase.auth.getUser() inside
  // the queryKey factory avoids an async dependency at key-construction time.
  const userId = useAuthStore((s) => s.user?.id ?? null);

  return useQuery<string | null>({
    queryKey: queryKeys.currentGroupMember(groupId, userId),
    // Disable the query when either groupId or userId is not yet available —
    // prevents a ['...','currentGroupMember','',''] cache entry from being written
    // before auth has hydrated (which would shadow the real entry once auth resolves).
    enabled: Boolean(groupId) && Boolean(userId),
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      // userId is guaranteed non-null here because enabled=false when userId is falsy,
      // but we guard defensively to satisfy TypeScript and avoid silent null writes.
      if (!userId) return null;

      const { data, error } = await supabase
        .from('group_members')
        .select('id')
        .eq('group_id', groupId)
        .eq('user_id', userId)
        .eq('status', 'claimed')
        .limit(1)
        .maybeSingle();

      if (error) throw error;
      return data?.id ?? null;
    },
  });
}
