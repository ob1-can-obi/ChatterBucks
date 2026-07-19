import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';

import { Screen } from '@/components/primitives/Screen';
import { Button } from '@/components/primitives/Button';
import { ListRow } from '@/components/primitives/ListRow';
import { Avatar } from '@/components/primitives/Avatar';
import { Modal } from '@/components/primitives/Modal';
import { Toast } from '@/components/primitives/Toast';
import { HelperText } from '@/components/primitives/HelperText';
import { Banner } from '@/components/primitives/Banner';

import { useGroup } from '@/lib/hooks/useGroup';
import { useGroupMembers } from '@/lib/hooks/useGroupMembers';
import { useGroupInvite } from '@/lib/hooks/useGroupInvite';
import { useRotateInviteLink } from '@/lib/hooks/useRotateInviteLink';
import { useRevokeClaim } from '@/lib/hooks/useRevokeClaim';
import { useAuthStore } from '@/lib/stores/authStore';

/**
 * Group settings screen — GRP-02 (invite link management) + D-15 claim recovery.
 *
 * Three sections in order:
 *   1. Invite link — the reusable `${appOrigin()}/join/${token}` URL, Copy link
 *      button (2s Copied ✓ interaction per UI-SPEC line 333), Revoke and rotate
 *      link button (D-10 verbatim modal from UI-SPEC line 203).
 *   2. Members — single ListRow linking back to the Members tab.
 *   3. Claim recovery (D-15) — one row per currently-claimed PLACEHOLDER member
 *      (excluding the current authenticated user) with a Revoke claim button.
 *      Confirmation modal body verbatim per UI-SPEC line 228; post-revoke toast
 *      verbatim per UI-SPEC line 230.
 *
 * D-11 peer model: no client-side role gating. Every authenticated member sees
 * every button; RPC-side membership checks enforce permission (Not-a-member
 * rejections surface via the error banner).
 *
 * Simplification (documented in the plan): the D-15 modal body AND the per-row
 * revoke button label both use the claimant's current display_name in BOTH the
 * {Real name} and {Placeholder name} slots of the UI-SPEC line 227 template
 * (`Revoke {Real name}'s claim on {Placeholder name}`). The original placeholder
 * name is not preserved on the group_members row once claimed (the
 * claim_placeholder RPC only flips user_id + status), and the audit trail in
 * expense_history captures rename history but recovering it would require an
 * extra RPC round-trip. Acceptable in Phase 1 — the template shape still gives
 * users an unambiguous "who am I about to unlink?" cue on a destructive action
 * (much safer than the previous generic "Revoke claim" label).
 *
 * BUG 4 fix: The Claim recovery list previously showed ALL claimed members
 * including the current authenticated user. D-15 recovery is for OTHER claimed
 * placeholder seats only. We filter by status='claimed' AND user_id !== currentUserId
 * so the current user never appears as a revocable entry in their own session.
 *
 * BUG 3 fix: The previous layout passed primary={m.display_name} to ListRow
 * alongside a leadingSlot Avatar and a trailingSlot Revoke button. On narrow
 * screens the long Revoke button text ("Revoke {name}'s claim on {name}") consumed
 * almost all horizontal space, squeezing the flex-1 primary text column to near
 * zero width and causing the display name to wrap one character per line (the
 * "stacked Vivaswanth" visual). Fixed by separating identity (Avatar + name, top
 * row) from the action (Revoke button, second row) in a two-part card layout —
 * no layout competition, name always reads cleanly.
 */

type Member = {
  id: string;
  user_id: string | null;
  display_name: string;
  status: 'placeholder' | 'claimed';
  claimed_at: string | null;
  created_at: string;
};

const NETWORK_ERROR_COPY = "Can't reach ChatterBucks right now. Check your connection and try again.";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View className="pt-lg pb-xl" style={{ gap: 12 }}>
      <Text className="text-heading text-text-primary font-semibold">{title}</Text>
      <View>{children}</View>
    </View>
  );
}

export default function GroupSettings() {
  const { id: groupId } = useLocalSearchParams<{ id: string }>();
  const groupQuery = useGroup(groupId);
  const membersQuery = useGroupMembers(groupId);
  const inviteQuery = useGroupInvite(groupId);
  const rotateMutation = useRotateInviteLink();
  const revokeMutation = useRevokeClaim();
  // BUG 4: get the current auth user so we can exclude them from the Claim
  // recovery list. The current user is a claimed real member — D-15 recovery
  // is for OTHER claimed placeholder seats only.
  const currentUserId = useAuthStore((s) => s.user?.id) ?? null;

  const [copied, setCopied] = useState(false);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [revokeInviteOpen, setRevokeInviteOpen] = useState(false);
  const [memberToRevoke, setMemberToRevoke] = useState<Member | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  // Local override so the displayed token flips immediately after rotation
  // (before TanStack invalidation resolves).
  const [rotatedToken, setRotatedToken] = useState<string | null>(null);
  const [rotatedUrl, setRotatedUrl] = useState<string | null>(null);

  useEffect(() => () => {
    if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
  }, []);

  // groupQuery.data is fetched for future use (e.g., showing group name in section
  // headers) — for Phase 1 the group name is only surfaced via router param.
  void groupQuery;
  const members = (membersQuery.data ?? []) as Member[];
  // BUG 4 fix: filter to claimed members that are NOT the current user.
  // The current authenticated user is a real claimed member and should not
  // appear as a revocable entry in the Claim recovery section.
  const claimedMembers = members.filter(
    (m) => m.status === 'claimed' && m.user_id !== currentUserId,
  );
  const invite = inviteQuery.data;
  const inviteUrl = rotatedUrl ?? invite?.inviteUrl ?? '';

  const handleCopyInvite = useCallback(async () => {
    if (!inviteUrl) return;
    await Clipboard.setStringAsync(inviteUrl);
    setCopied(true);
    if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    copiedTimerRef.current = setTimeout(() => setCopied(false), 2000);
  }, [inviteUrl]);

  const handleConfirmRotate = useCallback(() => {
    rotateMutation.mutate(groupId, {
      onSuccess: (data: { token: string; inviteUrl: string }) => {
        setRotatedToken(data.token);
        setRotatedUrl(data.inviteUrl);
        setRevokeInviteOpen(false);
        setToastMessage('Invite link revoked. A new link is ready to share.');
      },
      onError: () => {
        setRevokeInviteOpen(false);
        setErrorMessage(NETWORK_ERROR_COPY);
      },
    });
  }, [rotateMutation, groupId]);

  const handleConfirmRevokeClaim = useCallback(() => {
    if (!memberToRevoke) return;
    revokeMutation.mutate(
      { memberId: memberToRevoke.id, groupId },
      {
        onSuccess: () => {
          setMemberToRevoke(null);
          // UI-SPEC line 230 verbatim
          setToastMessage('Claim revoked. A new claim link is ready to share.');
        },
        onError: () => {
          setMemberToRevoke(null);
          setErrorMessage(NETWORK_ERROR_COPY);
        },
      },
    );
  }, [revokeMutation, memberToRevoke, groupId]);

  return (
    <Screen title="Settings" showBack>
      {errorMessage ? (
        <View className="pt-md">
          <Banner tone="warning" dismissible onDismiss={() => setErrorMessage(null)} testID="settings-error-banner">
            {errorMessage}
          </Banner>
        </View>
      ) : null}

      {/* Section 1 — Invite link (D-09, D-10) */}
      <Section title="Invite link">
        {invite || rotatedToken ? (
          <>
            <View className="py-sm">
              <Text
                className="text-body text-text-primary"
                testID="settings-invite-url"
                selectable
              >
                {inviteUrl}
              </Text>
              <HelperText>Reusable — anyone with this link can join.</HelperText>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button
                variant="secondary"
                onPress={handleCopyInvite}
                testID="settings-copy-invite"
              >
                <Text className="text-body text-text-primary">
                  {copied ? 'Copied ✓' : 'Copy link'}
                </Text>
              </Button>
              <Button
                variant="text"
                onPress={() => setRevokeInviteOpen(true)}
                testID="settings-revoke-invite"
              >
                <Text className="text-body text-destructive">Revoke and rotate link</Text>
              </Button>
            </View>
          </>
        ) : (
          <HelperText>No active invite link. Contact support if this persists.</HelperText>
        )}
      </Section>

      {/* Section 2 — Members */}
      <Section title="Members">
        <ListRow
          primary="View members"
          onPress={() => router.push(`/groups/${groupId}/members`)}
          testID="settings-members-link"
        />
      </Section>

      {/* Section 3 — Claim recovery (D-15) */}
      <Section title="Claim recovery">
        {claimedMembers.length === 0 ? (
          <HelperText>No claims to review yet.</HelperText>
        ) : (
          <View>
            {claimedMembers.map((m) => (
              /*
               * BUG 3 fix: use a two-part card layout instead of a single ListRow
               * with leadingSlot + primary + trailingSlot all competing for width.
               *
               * The old layout put Avatar (leadingSlot) + display_name (primary,
               * flex-1) + Revoke button (trailingSlot) in one horizontal row.
               * The Revoke button label "Revoke {name}'s claim on {name}" is long
               * enough on medium names to squeeze the flex-1 column to near-zero
               * width, causing the name to wrap one character per line.
               *
               * New layout:
               *   Top row: Avatar circle + display name (full width, never squeezed)
               *   Second row: Revoke button (full width, never truncated)
               *
               * testIDs are preserved for backward compatibility with existing tests.
               */
              <View
                key={m.id}
                testID={`claim-recovery-row-${m.id}`}
                className="bg-dominant border-b border-divider py-sm px-md"
                style={{ gap: 8 }}
              >
                {/* Identity row — Avatar + name, full available width */}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <Avatar name={m.display_name} size="sm" />
                  <Text className="text-body text-text-primary flex-1" numberOfLines={1}>
                    {m.display_name}
                  </Text>
                </View>
                {/* Action row — Revoke button, uncontested width */}
                <Button
                  variant="text"
                  onPress={() => setMemberToRevoke(m)}
                  testID={`revoke-claim-${m.id}`}
                >
                  {/*
                    UI-SPEC line 227 verbatim template: "Revoke {Real name}'s claim on {Placeholder name}".
                    Phase 1 simplification (matches modal body at line 239): both slots use
                    m.display_name — the original placeholder name is not preserved once claimed.
                  */}
                  <Text className="text-body text-destructive">
                    Revoke {m.display_name}&apos;s claim on {m.display_name}
                  </Text>
                </Button>
              </View>
            ))}
          </View>
        )}
      </Section>

      {/* Revoke reusable invite link — Modal (UI-SPEC line 203 verbatim) */}
      <Modal
        visible={revokeInviteOpen}
        title="Revoke and rotate link"
        body="Revoke this invite link? The current link will stop working immediately, and a new link will be created."
        primaryLabel="Revoke"
        primaryTone="destructive"
        destructive
        onConfirm={handleConfirmRotate}
        onCancel={() => setRevokeInviteOpen(false)}
        testID="revoke-invite-modal"
      />

      {/* Revoke claim — Modal (UI-SPEC line 228 verbatim) */}
      <Modal
        visible={memberToRevoke != null}
        title="Unlink and reset"
        body={
          memberToRevoke
            ? `Unlink ${memberToRevoke.display_name} from ${memberToRevoke.display_name}? ${memberToRevoke.display_name}'s expenses will return to unclaimed, and a new claim link will be generated.`
            : ''
        }
        primaryLabel="Unlink and reset"
        primaryTone="destructive"
        destructive
        onConfirm={handleConfirmRevokeClaim}
        onCancel={() => setMemberToRevoke(null)}
        testID="revoke-claim-modal"
      />

      {toastMessage ? (
        <Toast
          message={toastMessage}
          tone="default"
          duration={2500}
          onDismiss={() => setToastMessage(null)}
          testID="settings-toast"
        />
      ) : null}
    </Screen>
  );
}
