import React, { useEffect } from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { Screen } from '@/components/primitives/Screen';
import { Button } from '@/components/primitives/Button';
import { LinkText } from '@/components/primitives/LinkText';
import { EmptyState } from '@/components/primitives/EmptyState';

import { useJoinPreview } from '@/lib/hooks/useJoinPreview';
import { useJoinGroup } from '@/lib/hooks/useJoinGroup';
import { useAuthStore } from '@/lib/stores/authStore';

/**
 * Public /join/[token] — D-07 invited-user preview + D-12 idempotent silent
 * redirect for already-members.
 *
 * This route sits OUTSIDE the (authenticated) layout group, so it renders
 * without any auth check — unauthenticated visitors see the pre-signup
 * preview, authenticated visitors get the D-12 idempotent accept path.
 *
 * State machine:
 *   loading                       → LoadingState
 *   preview null / is_revoked     → UI-SPEC line 257 error surface
 *   signed OUT + valid preview    → D-07 heading + body + Sign up to join CTA
 *   signed IN  + valid preview    → auto-invokes join_group_via_invite
 *                                   RPC (idempotent per D-12); on success
 *                                   router.replace('/groups/:groupId/chat')
 *
 * Handoff dependency (documented in SUMMARY): the `?joinToken=<token>` query
 * param passed to /sign-up and /sign-in is intended to be consumed by 01-07's
 * auth screens (post-signup effect → call useJoinGroup → redirect). If 01-07
 * shipped without that wiring (verified in this plan: it did NOT), the user
 * needs to open the invite link again after signing up. Filed as a coverage
 * gap for 01-10 E2E to close.
 */
export default function JoinTokenScreen() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const session = useAuthStore((s) => s.session);
  const previewQuery = useJoinPreview(token ?? '');
  const joinMutation = useJoinGroup();

  const preview = previewQuery.data;
  const shouldAutoJoin =
    !!session &&
    !!preview &&
    !preview.is_revoked &&
    !joinMutation.data &&
    !joinMutation.isPending &&
    !joinMutation.isError;

  useEffect(() => {
    if (shouldAutoJoin && token) {
      joinMutation.mutate({ token });
    }
  }, [shouldAutoJoin, token, joinMutation]);

  useEffect(() => {
    if (joinMutation.data?.groupId) {
      router.replace(`/groups/${joinMutation.data.groupId}/chat`);
    }
  }, [joinMutation.data]);

  if (previewQuery.isLoading) {
    return (
      <Screen>
        <View className="flex-1 items-center justify-center p-lg" testID="join-loading">
          <ActivityIndicator color="#007AFF" /> {/* theme.colors.accent */}
          <Text className="text-body text-text-secondary mt-md">Loading invitation…</Text>
        </View>
      </Screen>
    );
  }

  // Error state — invalid or revoked. Use UI-SPEC line 257 copy for both; the
  // user experience is equivalent and the RPC doesn't distinguish "unknown
  // token" from "revoked token" in a way that helps the user.
  if (!preview || preview.is_revoked) {
    return (
      <Screen>
        <EmptyState
          heading="Link unavailable"
          body="This invite link has been revoked. Ask a group member for the current link."
          primaryCTA={{ label: 'Go home', onPress: () => router.replace('/') }}
          testID="join-error"
        />
      </Screen>
    );
  }

  // Signed-in path — the effect above triggers join_group_via_invite; render a
  // brief loading state until the redirect fires.
  if (session) {
    return (
      <Screen>
        <View className="flex-1 items-center justify-center p-lg" testID="join-joining">
          <ActivityIndicator color="#007AFF" />
          <Text className="text-body text-text-secondary mt-md">Joining {preview.group_name}…</Text>
        </View>
      </Screen>
    );
  }

  // Signed-out path — D-07 preview
  return (
    <Screen>
      <View className="flex-1 items-center justify-center px-md" style={{ gap: 24 }}>
        <Text className="text-heading text-text-primary font-semibold text-center">
          {preview.inviter_display_name} invited you to {preview.group_name}
        </Text>
        <Text className="text-body text-text-secondary text-center">
          Join the group to start splitting expenses together.
        </Text>
        <Button
          variant="primary"
          onPress={() => router.push(`/sign-up?joinToken=${encodeURIComponent(token ?? '')}`)}
          testID="join-sign-up-cta"
        >
          <Text className="text-body text-dominant font-semibold">Sign up to join</Text>
        </Button>
        <LinkText
          onPress={() => router.push(`/sign-in?joinToken=${encodeURIComponent(token ?? '')}`)}
          testID="join-sign-in-link"
        >
          Already have an account? Sign in
        </LinkText>
      </View>
    </Screen>
  );
}
