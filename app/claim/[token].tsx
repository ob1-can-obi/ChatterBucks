import React, { useEffect } from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { Screen } from '@/components/primitives/Screen';
import { Button } from '@/components/primitives/Button';
import { LinkText } from '@/components/primitives/LinkText';
import { EmptyState } from '@/components/primitives/EmptyState';

import { useClaimPreview } from '@/lib/hooks/useClaimPreview';
import { useAuthStore } from '@/lib/stores/authStore';

/**
 * Public /claim/[token] — D-13 signed-out sign-up path + D-16 signed-in
 * redirect to /confirm.
 *
 * Dispatch matrix:
 *   loading                     → LoadingState
 *   preview null / is_revoked   → UI-SPEC line 256 error surface
 *   is_claimed = true           → UI-SPEC line 255 error surface (Bob has been claimed…)
 *   signed IN + valid preview   → router.replace to /claim/[token]/confirm
 *   signed OUT + valid preview  → D-13 preview + Sign up as {Name} CTA that
 *                                 navigates to /sign-up?claimToken=&displayName=
 *                                 so the sign-up form pre-fills the display_name
 *
 * Cross-plan handoff (documented in SUMMARY): /sign-up must read `claimToken`
 * + `displayName` query params, and after successful signup invoke
 * useClaimPlaceholder({ token }) and redirect. 01-07 shipped without that
 * wiring — coverage gap filed for 01-10 E2E to close.
 */
export default function ClaimTokenScreen() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const session = useAuthStore((s) => s.session);
  const previewQuery = useClaimPreview(token ?? '');
  const preview = previewQuery.data;

  // Signed-in dispatch (D-16): defer to /confirm — CRITICAL: use replace so the
  // /claim/[token] screen isn't left in the back stack behind /confirm.
  useEffect(() => {
    if (session && preview && !preview.is_claimed && !preview.is_revoked && token) {
      router.replace(`/claim/${token}/confirm`);
    }
  }, [session, preview, token]);

  if (previewQuery.isLoading) {
    return (
      <Screen>
        <View className="flex-1 items-center justify-center p-lg" testID="claim-loading">
          <ActivityIndicator color="#007AFF" /> {/* theme.colors.accent */}
          <Text className="text-body text-text-secondary mt-md">Loading claim link…</Text>
        </View>
      </Screen>
    );
  }

  // Error states before any signed-in redirect logic.
  if (!preview || preview.is_revoked) {
    return (
      <Screen>
        <EmptyState
          heading="Link unavailable"
          body="This claim link is no longer valid. Ask the person who invited you for a new one."
          primaryCTA={{ label: 'Go home', onPress: () => router.replace('/') }}
          testID="claim-revoked-error"
        />
      </Screen>
    );
  }

  if (preview.is_claimed) {
    return (
      <Screen>
        <EmptyState
          heading="Already claimed"
          body={`${preview.placeholder_display_name} has already been claimed. If this is a mistake, ask any group member to revoke the claim from group settings.`}
          primaryCTA={{ label: 'Go home', onPress: () => router.replace('/') }}
          testID="claim-already-claimed-error"
        />
      </Screen>
    );
  }

  // Signed-in path — the effect above router.replace-s to /confirm. Render a
  // loading indicator while the transition happens.
  if (session) {
    return (
      <Screen>
        <View className="flex-1 items-center justify-center p-lg" testID="claim-redirecting">
          <ActivityIndicator color="#007AFF" />
          <Text className="text-body text-text-secondary mt-md">Loading…</Text>
        </View>
      </Screen>
    );
  }

  // Signed-out path — D-13 preview + Sign up with displayName pre-fill
  return (
    <Screen>
      <View className="flex-1 items-center justify-center px-md" style={{ gap: 24 }}>
        <Text className="text-heading text-text-primary font-semibold text-center" testID="claim-heading">
          {preview.placeholder_display_name}&apos;s spot in {preview.group_name} is waiting.
        </Text>
        <Text className="text-body text-text-secondary text-center">
          Sign up to claim {preview.placeholder_display_name}&apos;s identity in this group. Any expenses added for them will already be yours.
        </Text>
        <Button
          variant="primary"
          onPress={() =>
            router.push(
              `/sign-up?claimToken=${encodeURIComponent(token ?? '')}&displayName=${encodeURIComponent(preview.placeholder_display_name)}`,
            )
          }
          testID="claim-sign-up-cta"
        >
          <Text className="text-body text-dominant font-semibold">
            Sign up as {preview.placeholder_display_name}
          </Text>
        </Button>
        <LinkText
          onPress={() => router.push(`/sign-in?claimToken=${encodeURIComponent(token ?? '')}`)}
          testID="claim-sign-in-link"
        >
          Already have an account? Sign in
        </LinkText>
      </View>
    </Screen>
  );
}
