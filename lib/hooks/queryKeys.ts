/**
 * Central query-key factory. Every hook in lib/hooks/ MUST import from here — never inline
 * `['groups', ...]` arrays. This prevents the "stale-invalidation" bug documented in
 * RESEARCH.md landmines: a query using `['groups', undefined]` won't be invalidated by a
 * mutation calling `invalidateQueries({ queryKey: ['groups'] })` because the keys don't
 * deep-equal.
 *
 * Nesting design: `group(id)` is a strict superset of `groups()` — so invalidating
 * `queryKeys.groups()` transparently invalidates every `queryKeys.group(id)` too via
 * TanStack Query's prefix-match semantics.
 *
 * Invalidation matrix (per plan 01-06 <interfaces>):
 *   - useCreateGroup       → groups()
 *   - useAddPlaceholder    → groups(), groupMembers(vars.groupId)
 *   - useClaimPlaceholder  → groups(), groupMembers(returned)
 *   - useRevokeClaim       → groupMembers(vars.groupId)
 *   - useRotateInviteLink  → group(vars)
 *   - useUpdateProfile     → profile(), partial [chatterbucks, groupMembers]
 *   - useDeletePlaceholder → groups(), groupMembers(vars.groupId)
 *   - useRenamePlaceholder → groupMembers(vars.groupId)
 *   - useSendMessage / useEditMessage / useDeleteMessage → messages(groupId)
 *   - useUploadChatImage → (no cache invalidation; feeds attachmentId to useSendMessage)
 */
export const queryKeys = {
  /** Root prefix for every ChatterBucks query — enables broad "invalidate everything" if ever needed. */
  all: ['chatterbucks'] as const,

  /** Groups list (GRP-06). */
  groups: () => [...queryKeys.all, 'groups'] as const,

  /** Single group detail. Superset of groups() — invalidating groups() invalidates this too. */
  group: (groupId: string) => [...queryKeys.groups(), groupId] as const,

  /** Members list scoped to one group (GRP-05). */
  groupMembers: (groupId: string) => [...queryKeys.all, 'groupMembers', groupId] as const,

  /**
   * Current user's group_members.id for one group (CHAT — isOwn derivation).
   *
   * MUST be scoped by both groupId AND userId. Without the userId segment, a
   * module-scope singleton QueryClient (app/_layout.tsx) that persists across
   * sign-out/sign-in cycles will serve the PREVIOUS user's cached member id to
   * the next user (bug: chat-gray-after-member-join). The userId segment ensures
   * each user gets their own cache entry so cross-user contamination is impossible
   * even within the same browser session.
   */
  currentGroupMember: (groupId: string, userId: string | null | undefined) =>
    [...queryKeys.all, 'currentGroupMember', groupId, userId ?? ''] as const,

  /** Current user's public.users profile row (AUTH-05). */
  profile: () => [...queryKeys.all, 'profile'] as const,

  /** Paginated messages for one group (CHAT-01). Infinite query — key prefix invalidates all pages. */
  messages: (groupId: string) => [...queryKeys.all, 'messages', groupId] as const,

  /** Signed URL cache for a single storage.objects path (Pitfall 10 — chat-images bucket is private). */
  signedImageUrl: (storagePath: string) => [...queryKeys.all, 'signedImageUrl', storagePath] as const,
} as const;
