import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { router, useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';

import { Screen } from '@/components/primitives/Screen';
import { Button } from '@/components/primitives/Button';
import { TextInput } from '@/components/primitives/TextInput';
import { HelperText } from '@/components/primitives/HelperText';
import { ListRow } from '@/components/primitives/ListRow';
import { Avatar } from '@/components/primitives/Avatar';
import { PillPlaceholder } from '@/components/primitives/PillPlaceholder';
import { Sheet } from '@/components/primitives/Sheet';
import { Modal } from '@/components/primitives/Modal';
import { Toast } from '@/components/primitives/Toast';
import { EmptyState } from '@/components/primitives/EmptyState';
import { Banner } from '@/components/primitives/Banner';

import { useGroup } from '@/lib/hooks/useGroup';
import { useGroupMembers } from '@/lib/hooks/useGroupMembers';
import { useAddPlaceholder } from '@/lib/hooks/useAddPlaceholder';
import { useRenamePlaceholder } from '@/lib/hooks/useRenamePlaceholder';
import { useDeletePlaceholder } from '@/lib/hooks/useDeletePlaceholder';
import { useGroupInvite } from '@/lib/hooks/useGroupInvite';
import { usePlaceholderClaimTokens } from '@/lib/hooks/usePlaceholderClaimTokens';
import { useAuthStore } from '@/lib/stores/authStore';
import { placeholderNameSchema } from '@/lib/validation/group';
import { buildClaimUrl } from '@/lib/invites';
import { share } from '@/lib/share';

/**
 * Members screen — GRP-03, GRP-05, D-14, D-17, D-20.
 *
 * Structure:
 *   - HeaderBar with "+ Add member" trailing action (opens the Add-member Sheet).
 *   - FlashList of all group members, sorted alphabetically case-insensitively
 *     (D-20 flat roster). Placeholder rows display the PillPlaceholder pill.
 *   - Tap-to-reveal accordion (ListRow expandable) on:
 *       * placeholder rows → Copy claim link / Rename / Delete
 *       * own claimed row  → Edit display name (routes to /profile)
 *       * other claimed rows → non-interactive (no expansion, no onPress)
 *
 * Verbatim copy (UI-SPEC / D-14 / D-17):
 *   - D-14 helper text under every Copy-claim-link surface renders the
 *     placeholder's name in both `{Name}` slots — text is verbatim from
 *     UI-SPEC line 193. Appears both in the accordion (Members list) AND
 *     on the post-add confirmation surface inside the Sheet.
 *   - Delete Modal body: `Delete {Name} from {Group}? This cannot be undone.`
 *     verbatim from UI-SPEC line 268 (Destructive modal).
 *
 * Peer-model (D-11): every member sees every affordance; server-side RLS/RPC
 * guards enforce permission. This screen does NOT gate visibility by role.
 *
 * Copy interaction (UI-SPEC line 333): tapping Copy claim link writes the
 * shareable URL to the clipboard, transitions the button label to
 * "Copied ✓" for exactly 2000ms, then reverts. No toast — the label change
 * is the only feedback. Copy group invite link (from the Add-member Sheet)
 * DOES show a Toast per the plan's Test 8 contract.
 *
 * Bridge hooks (Rule 3 blocking fixes; documented in each hook's header):
 *   - useGroupInvite — 01-06 shipped without useGroupInviteLink
 *   - usePlaceholderClaimTokens — useGroupMembers doesn't select tokens
 */

type Member = {
  id: string;
  user_id: string | null;
  display_name: string;
  status: 'placeholder' | 'claimed';
  claimed_at: string | null;
  created_at: string;
};

// UI-SPEC line 258 — generic network error copy (single source of truth).
const NETWORK_ERROR_COPY = "Can't reach ChatterBucks right now. Check your connection and try again.";

function d14HelperText(name: string): string {
  // UI-SPEC line 193 — verbatim, name substitutes both `{Name}` slots.
  return `This link lets ${name} sign up and instantly become "${name}" in this group. Any expenses added for them will already be theirs.`;
}

export default function MembersScreen() {
  const { id: groupId } = useLocalSearchParams<{ id: string }>();
  const groupQuery = useGroup(groupId);
  const membersQuery = useGroupMembers(groupId);
  const inviteQuery = useGroupInvite(groupId);
  const tokensQuery = usePlaceholderClaimTokens(groupId);
  const currentUserId = useAuthStore((s) => s.user?.id) ?? null;

  const addMutation = useAddPlaceholder();
  const renameMutation = useRenamePlaceholder();
  const deleteMutation = useDeletePlaceholder();

  // Accordion state — single-open per D-20
  const [expandedMemberId, setExpandedMemberId] = useState<string | null>(null);
  // Per-row "Copied ✓" state (UI-SPEC line 333 — 2000ms revert)
  const [copiedRowId, setCopiedRowId] = useState<string | null>(null);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Per-row rename inline form
  const [renamingMemberId, setRenamingMemberId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  // Delete modal state
  const [memberToDelete, setMemberToDelete] = useState<Member | null>(null);

  // Sheet state
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [sheetMode, setSheetMode] = useState<'menu' | 'add-form' | 'post-add'>('menu');
  const [addNameDraft, setAddNameDraft] = useState('');
  const [addNameError, setAddNameError] = useState<string | undefined>(undefined);
  const [postAddData, setPostAddData] = useState<{ token: string; displayName: string; claimUrl: string } | null>(null);
  const [postAddCopied, setPostAddCopied] = useState(false);
  const postAddCopiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Ephemeral toast for "Link copied" (invite-link copy — UI-SPEC allows a toast here per Test 8).
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => () => {
    if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    if (postAddCopiedTimerRef.current) clearTimeout(postAddCopiedTimerRef.current);
  }, []);

  const group = groupQuery.data;
  const members: Member[] = useMemo(() => (membersQuery.data ?? []) as Member[], [membersQuery.data]);
  const tokensMap = tokensQuery.data ?? {};

  const sortedMembers = useMemo(
    () =>
      [...members].sort((a, b) =>
        a.display_name.localeCompare(b.display_name, undefined, { sensitivity: 'base' }),
      ),
    [members],
  );

  const closeSheet = useCallback(() => {
    setAddSheetOpen(false);
    setSheetMode('menu');
    setAddNameDraft('');
    setAddNameError(undefined);
    setPostAddData(null);
    setPostAddCopied(false);
  }, []);

  const handleCopyClaim = useCallback(async (memberId: string, token: string) => {
    const url = buildClaimUrl(token);
    await Clipboard.setStringAsync(url);
    setCopiedRowId(memberId);
    if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    copiedTimerRef.current = setTimeout(() => {
      setCopiedRowId(null);
    }, 2000);
  }, []);

  const handleCopyInvite = useCallback(async () => {
    if (!inviteQuery.data) return;
    await Clipboard.setStringAsync(inviteQuery.data.inviteUrl);
    closeSheet();
    setToastMessage('Link copied');
  }, [inviteQuery.data, closeSheet]);

  const handleAddSubmit = useCallback(() => {
    const parsed = placeholderNameSchema.safeParse(addNameDraft);
    if (!parsed.success) {
      setAddNameError(parsed.error.issues[0]?.message ?? 'Name is required.');
      return;
    }
    setAddNameError(undefined);
    addMutation.mutate(
      { groupId, displayName: parsed.data },
      {
        onSuccess: (data: { memberId: string; token: string; claimUrl: string }) => {
          setSheetMode('post-add');
          setPostAddData({
            token: data.token,
            displayName: parsed.data,
            claimUrl: data.claimUrl,
          });
        },
      },
    );
  }, [addNameDraft, addMutation, groupId]);

  const handlePostAddCopy = useCallback(async () => {
    if (!postAddData) return;
    await Clipboard.setStringAsync(postAddData.claimUrl);
    setPostAddCopied(true);
    if (postAddCopiedTimerRef.current) clearTimeout(postAddCopiedTimerRef.current);
    postAddCopiedTimerRef.current = setTimeout(() => setPostAddCopied(false), 2000);
  }, [postAddData]);

  const handlePostAddShare = useCallback(async () => {
    if (!postAddData || !group) return;
    await share({
      title: `Join ${group.name}`,
      message: postAddData.claimUrl,
      url: postAddData.claimUrl,
    });
  }, [postAddData, group]);

  const handleRenameSave = useCallback(
    (member: Member) => {
      renameMutation.mutate(
        { memberId: member.id, groupId, displayName: renameDraft },
        {
          onSuccess: () => {
            setRenamingMemberId(null);
            setRenameDraft('');
          },
        },
      );
    },
    [renameMutation, groupId, renameDraft],
  );

  const handleDeleteConfirm = useCallback(() => {
    if (!memberToDelete) return;
    deleteMutation.mutate(
      { memberId: memberToDelete.id, groupId },
      {
        onSuccess: () => {
          setMemberToDelete(null);
        },
      },
    );
  }, [deleteMutation, groupId, memberToDelete]);

  function renderExpandedContent(member: Member): React.ReactNode {
    // Own claimed row → single Edit display name action
    if (member.status === 'claimed' && member.user_id === currentUserId) {
      return (
        <View style={{ gap: 12 }}>
          <Button
            variant="text"
            onPress={() => router.push('/profile')}
            testID={`edit-display-name-${member.id}`}
          >
            <Text className="text-body text-accent">Edit display name</Text>
          </Button>
        </View>
      );
    }
    // Placeholder rows → Copy claim link (with D-14 helper) + Rename + Delete
    if (member.status !== 'placeholder') return null;
    const token = tokensMap[member.id];

    if (renamingMemberId === member.id) {
      return (
        <View style={{ gap: 12 }}>
          <TextInput
            label="Rename"
            value={renameDraft}
            onChangeText={setRenameDraft}
            testID="rename-input"
            autoCapitalize="words"
          />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button
              variant="primary"
              onPress={() => handleRenameSave(member)}
              loading={renameMutation.isPending}
              testID={`rename-save-${member.id}`}
            >
              <Text className="text-body text-dominant font-semibold">Save</Text>
            </Button>
            <Button
              variant="text"
              onPress={() => {
                setRenamingMemberId(null);
                setRenameDraft('');
              }}
              testID={`rename-cancel-${member.id}`}
            >
              <Text className="text-body text-text-primary">Cancel</Text>
            </Button>
          </View>
        </View>
      );
    }

    return (
      <View style={{ gap: 12 }}>
        <View style={{ gap: 8 }}>
          <Button
            variant="primary"
            onPress={() => token && handleCopyClaim(member.id, token)}
            disabled={!token}
            testID={`copy-claim-${member.id}`}
          >
            <Text className="text-body text-dominant font-semibold">
              {copiedRowId === member.id ? 'Copied ✓' : 'Copy claim link'}
            </Text>
          </Button>
          <HelperText testID={`d14-helper-${member.id}`}>
            {d14HelperText(member.display_name)}
          </HelperText>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button
            variant="secondary"
            onPress={() => {
              setRenameDraft(member.display_name);
              setRenamingMemberId(member.id);
            }}
            testID={`rename-open-${member.id}`}
          >
            <Text className="text-body text-text-primary">Rename</Text>
          </Button>
          <Button
            variant="destructive"
            onPress={() => setMemberToDelete(member)}
            testID={`delete-open-${member.id}`}
          >
            <Text className="text-body text-dominant font-semibold">Delete</Text>
          </Button>
        </View>
      </View>
    );
  }

  function renderMember({ item }: { item: Member }): React.ReactElement {
    const isOwn = item.status === 'claimed' && item.user_id === currentUserId;
    const isPlaceholder = item.status === 'placeholder';
    const expandable = isPlaceholder || isOwn;
    const isExpanded = expandedMemberId === item.id;
    // We manage the accordion single-open at the parent (D-20). The ListRow
    // primitive from 01-05 keeps its own internal expanded state; to keep the
    // "tap another row collapses this one" contract we do NOT use its
    // `expandable` prop and instead render the expanded content ourselves.
    return (
      <View testID={`member-row-container-${item.id}`}>
        <ListRow
          testID={`member-row-${item.id}`}
          primary={item.display_name}
          leadingSlot={<Avatar name={item.display_name} size="md" />}
          trailingSlot={isPlaceholder ? <PillPlaceholder /> : null}
          onPress={
            expandable
              ? () => {
                  setExpandedMemberId((prev) => {
                    if (prev === item.id) {
                      // Collapsing — clear per-row transient state
                      setRenamingMemberId(null);
                      setRenameDraft('');
                      return null;
                    }
                    return item.id;
                  });
                }
              : undefined
          }
        />
        {expandable && isExpanded ? (
          <View className="bg-dominant px-md pb-md">{renderExpandedContent(item)}</View>
        ) : null}
      </View>
    );
  }

  if (membersQuery.isLoading || groupQuery.isLoading) {
    return (
      <Screen title="Members">
        <View className="p-lg">
          <Text className="text-body text-text-secondary">Loading members…</Text>
        </View>
      </Screen>
    );
  }

  const groupName = group?.name ?? 'this group';

  return (
    <Screen
      title="Members"
      noPadding
      rightSlot={
        <Button
          variant="text"
          onPress={() => setAddSheetOpen(true)}
          testID="members-add-button"
        >
          <Text className="text-body text-accent">+ Add member</Text>
        </Button>
      }
    >
      {sortedMembers.length === 0 ? (
        <EmptyState
          heading="No members yet"
          body="Add someone by name or share the invite link."
          primaryCTA={{ label: '+ Add member', onPress: () => setAddSheetOpen(true) }}
        />
      ) : (
        <View style={{ flex: 1 }}>
          <FlashList<Member>
            data={sortedMembers}
            renderItem={renderMember}
            keyExtractor={(m) => m.id}
            testID="members-list"
          />
        </View>
      )}

      {/* Delete confirmation — Modal (UI-SPEC line 268 verbatim body) */}
      <Modal
        visible={memberToDelete != null}
        title="Delete member"
        body={
          memberToDelete
            ? `Delete ${memberToDelete.display_name} from ${groupName}? This cannot be undone.`
            : ''
        }
        primaryLabel="Delete"
        primaryTone="destructive"
        destructive
        onConfirm={handleDeleteConfirm}
        onCancel={() => setMemberToDelete(null)}
        testID="delete-placeholder-modal"
      />

      {/* Add-member Sheet — three modes: menu / add-form / post-add */}
      <Sheet
        visible={addSheetOpen}
        title={sheetMode === 'post-add' ? 'Placeholder added' : `Add to ${groupName}`}
        onDismiss={closeSheet}
        testID="add-member-sheet"
      >
        {sheetMode === 'menu' ? (
          <View style={{ gap: 12 }}>
            <View style={{ gap: 6 }}>
              <Button
                variant="secondary"
                onPress={handleCopyInvite}
                testID="add-member-copy-invite"
              >
                <Text className="text-body text-text-primary">Copy group invite link</Text>
              </Button>
              <HelperText testID="add-member-copy-invite-helper">
                Anyone with this link can join. You can revoke it in group settings.
              </HelperText>
            </View>
            <Button
              variant="secondary"
              onPress={() => setSheetMode('add-form')}
              testID="add-member-add-by-name"
            >
              <Text className="text-body text-text-primary">Add someone by name</Text>
            </Button>
          </View>
        ) : sheetMode === 'add-form' ? (
          <View style={{ gap: 12 }}>
            <TextInput
              label="Name"
              value={addNameDraft}
              onChangeText={(v) => {
                setAddNameDraft(v);
                if (addNameError) setAddNameError(undefined);
              }}
              error={addNameError}
              autoCapitalize="words"
              testID="add-member-name-input"
            />
            {addMutation.isError ? (
              <Banner tone="warning" testID="add-member-error-banner">
                {NETWORK_ERROR_COPY}
              </Banner>
            ) : null}
            <Button
              variant="primary"
              onPress={handleAddSubmit}
              loading={addMutation.isPending}
              testID="add-member-submit"
            >
              <Text className="text-body text-dominant font-semibold">Add to group</Text>
            </Button>
          </View>
        ) : (
          // post-add
          postAddData ? (
            <View style={{ gap: 12 }}>
              <Text className="text-heading text-text-primary" testID="post-add-heading">
                {postAddData.displayName} added to {groupName}
              </Text>
              <View style={{ gap: 6 }}>
                <Button
                  variant="primary"
                  onPress={handlePostAddCopy}
                  testID="post-add-copy-claim"
                >
                  <Text className="text-body text-dominant font-semibold">
                    {postAddCopied ? 'Copied ✓' : 'Copy claim link'}
                  </Text>
                </Button>
                <HelperText testID={`d14-helper-post-add`}>
                  {d14HelperText(postAddData.displayName)}
                </HelperText>
              </View>
              <Button
                variant="secondary"
                onPress={handlePostAddShare}
                testID="post-add-share"
              >
                <Text className="text-body text-text-primary">Share</Text>
              </Button>
              <Button
                variant="text"
                onPress={closeSheet}
                testID="post-add-done"
              >
                <Text className="text-body text-accent">Done</Text>
              </Button>
            </View>
          ) : null
        )}
      </Sheet>

      {toastMessage ? (
        <Toast
          message={toastMessage}
          tone="default"
          duration={2000}
          onDismiss={() => setToastMessage(null)}
          testID="members-toast"
        />
      ) : null}
    </Screen>
  );
}
