import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { Screen } from '@/components/primitives/Screen';
import { ConfirmScreen } from '@/components/primitives/ConfirmScreen';
import { Toast } from '@/components/primitives/Toast';

import { useClaimPreview } from '@/lib/hooks/useClaimPreview';
import { useClaimPlaceholder } from '@/lib/hooks/useClaimPlaceholder';
import { useAuthStore } from '@/lib/stores/authStore';

/**
 * Full-screen destructive-claim confirmation — D-16.
 *
 * CRITICAL: This route uses the ConfirmScreen primitive (full-screen, no
 * backdrop, no overlay), NOT an overlay-style modal. UI-SPEC line 265 mandates
 * this because a stray tap on an overlay backdrop could ambiguously dismiss
 * or trigger a destructive-to-history operation (inheriting someone else's
 * ledger). The ConfirmScreen has only two exits: the explicit primary and
 * secondary CTAs.
 *
 * CSRF-safety invariant (T-01-09-09): the claim RPC is NEVER auto-fired on
 * mount. It runs only when the user explicitly taps `Yes, claim identity`.
 * The route can be reached via a URL (bookmarked, shared) but landing on it
 * has no side effect on its own.
 *
 * Signed-out safety (Test 9 / T-01-09-06): a signed-out visitor cannot claim
 * anything — an effect redirects to /sign-in with the claimToken preserved
 * for post-signup handoff.
 *
 * Race-lost handling (Test 10): if two clients race to claim the same
 * placeholder, only one succeeds (first-come-first-claim, RPC-side guard per
 * Pitfall 5). The RPC returns NULL for the loser; the hook rejects with
 * "Link is invalid or already claimed" — we surface that as a Toast and
 * leave the ConfirmScreen visible so the user can dismiss via No, cancel.
 */
export default function ClaimConfirmScreen() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const session = useAuthStore((s) => s.session);
  const previewQuery = useClaimPreview(token ?? '');
  const claimMutation = useClaimPlaceholder();

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Signed-out safety — redirect to /sign-in preserving claimToken
  useEffect(() => {
    if (!session && token) {
      router.replace(`/sign-in?claimToken=${encodeURIComponent(token)}`);
    }
  }, [session, token]);

  const preview = previewQuery.data;

  const handleYes = useCallback(() => {
    if (!token || claimMutation.isPending) return;
    // useClaimPlaceholder from Plan 01-06 takes the token directly (not { token })
    // and returns the group_id string (not { groupId }).
    claimMutation.mutate(token, {
      onSuccess: (groupId: string) => {
        if (groupId) {
          router.replace(`/groups/${groupId}/chat`);
        }
      },
      onError: (err: unknown) => {
        const msg = (err instanceof Error ? err.message : '').toLowerCase();
        if (msg.includes('already claimed') || msg.includes('invalid')) {
          // Race-lost — UI-SPEC line 255 verbatim substituting placeholder name
          const name = preview?.placeholder_display_name ?? 'This placeholder';
          setToastMessage(
            `${name} has already been claimed. If this is a mistake, ask any group member to revoke the claim from group settings.`,
          );
        } else {
          setToastMessage(
            "Can't reach ChatterBucks right now. Check your connection and try again.",
          );
        }
      },
    });
  }, [claimMutation, token, preview]);

  const handleNo = useCallback(() => {
    router.back();
  }, []);

  // While preview loads OR while the signed-out redirect is in flight,
  // show a plain loading state (do NOT render ConfirmScreen yet — it would
  // flash the D-16 heading for a signed-out user).
  if (previewQuery.isLoading || !preview || !session) {
    return (
      <Screen>
        <View className="flex-1 items-center justify-center p-lg" testID="claim-confirm-loading">
          <ActivityIndicator color="#007AFF" /> {/* theme.colors.accent */}
          <Text className="text-body text-text-secondary mt-md">Loading…</Text>
        </View>
      </Screen>
    );
  }

  return (
    <>
      <ConfirmScreen
        heading={`Claim ${preview.placeholder_display_name}'s identity in ${preview.group_name}?`}
        body={`${preview.placeholder_display_name}'s existing expenses in this group will become yours. This can be undone by any group member, but it changes who owes whom.`}
        primaryLabel="Yes, claim identity"
        secondaryLabel="No, cancel"
        onPrimary={handleYes}
        onSecondary={handleNo}
        testID="claim-confirm-screen"
      />
      {toastMessage ? (
        <Toast
          message={toastMessage}
          tone="destructive"
          duration={4000}
          onDismiss={() => setToastMessage(null)}
          testID="claim-confirm-toast"
        />
      ) : null}
    </>
  );
}
