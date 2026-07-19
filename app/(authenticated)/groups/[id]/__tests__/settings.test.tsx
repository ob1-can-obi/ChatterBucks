/* eslint-disable import/first -- jest.mock blocks must precede screen import */
import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { render } from '@/test-utils/render';
import * as Clipboard from 'expo-clipboard';

jest.mock('@/lib/hooks/useGroup', () => ({ useGroup: jest.fn() }));
jest.mock('@/lib/hooks/useGroupMembers', () => ({ useGroupMembers: jest.fn() }));
jest.mock('@/lib/hooks/useGroupInvite', () => ({ useGroupInvite: jest.fn() }));
jest.mock('@/lib/hooks/useRotateInviteLink', () => ({ useRotateInviteLink: jest.fn() }));
jest.mock('@/lib/hooks/useRevokeClaim', () => ({ useRevokeClaim: jest.fn() }));
jest.mock('@/lib/stores/authStore', () => ({
  useAuthStore: jest.fn(),
}));

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: () => ({ id: 'group-1' }),
}));

import GroupSettings from '@/app/(authenticated)/groups/[id]/settings';
import { useGroup } from '@/lib/hooks/useGroup';
import { useGroupMembers } from '@/lib/hooks/useGroupMembers';
import { useGroupInvite } from '@/lib/hooks/useGroupInvite';
import { useRotateInviteLink } from '@/lib/hooks/useRotateInviteLink';
import { useRevokeClaim } from '@/lib/hooks/useRevokeClaim';
import { useAuthStore } from '@/lib/stores/authStore';
import { router } from 'expo-router';

const mockedUseGroup = useGroup as jest.MockedFunction<typeof useGroup>;
const mockedUseGroupMembers = useGroupMembers as jest.MockedFunction<typeof useGroupMembers>;
const mockedUseGroupInvite = useGroupInvite as jest.MockedFunction<typeof useGroupInvite>;
const mockedUseRotateInviteLink = useRotateInviteLink as jest.MockedFunction<typeof useRotateInviteLink>;
const mockedUseRevokeClaim = useRevokeClaim as jest.MockedFunction<typeof useRevokeClaim>;
const mockedUseAuthStore = useAuthStore as unknown as jest.Mock;

const INVITE_TOKEN = 'InViteTok0123456789ABCDEFabcdefGH';
const ROTATED_TOKEN = 'RotatedTok0123456789ABCDEFabcdEFG';

function makeQueryResult<T>(data: T) {
  return { data, isLoading: false, isError: false, error: null, refetch: jest.fn() } as never;
}

function makeMutation(overrides: Partial<{
  mutate: jest.Mock;
  isPending: boolean;
}> = {}) {
  return {
    mutate: overrides.mutate ?? jest.fn(),
    mutateAsync: jest.fn(),
    isPending: overrides.isPending ?? false,
    isSuccess: false,
    isError: false,
    data: undefined,
    error: null,
    reset: jest.fn(),
  } as never;
}

// Current auth user — NOT Alice or Charlie (so both appear in Claim recovery in happy path)
const CURRENT_USER_ID = 'user-current';

const CLAIMED_ALICE = {
  id: 'm-alice',
  user_id: 'user-alice',
  display_name: 'Alice',
  status: 'claimed' as const,
  claimed_at: '2026-07-14T00:00:00Z',
  created_at: '2026-07-14T00:00:00Z',
};
const PLACEHOLDER_BOB = {
  id: 'm-bob',
  user_id: null,
  display_name: 'Bob',
  status: 'placeholder' as const,
  claimed_at: null,
  created_at: '2026-07-14T00:00:00Z',
};
const CLAIMED_CHARLIE = {
  id: 'm-charlie',
  user_id: 'user-charlie',
  display_name: 'Charlie',
  status: 'claimed' as const,
  claimed_at: '2026-07-14T00:00:00Z',
  created_at: '2026-07-14T00:00:00Z',
};

function setupHappy() {
  mockedUseGroup.mockReturnValue(
    makeQueryResult({
      id: 'group-1',
      name: 'Trip to Japan',
      settlement_currency: 'USD',
      created_by: 'user-alice',
      created_at: '2026-07-14T00:00:00Z',
      updated_at: '2026-07-14T00:00:00Z',
    }),
  );
  mockedUseGroupMembers.mockReturnValue(makeQueryResult([CLAIMED_ALICE, PLACEHOLDER_BOB, CLAIMED_CHARLIE]));
  mockedUseGroupInvite.mockReturnValue(
    makeQueryResult({ token: INVITE_TOKEN, inviteUrl: `chatterbucks:///join/${INVITE_TOKEN}` }),
  );
  mockedUseRotateInviteLink.mockReturnValue(makeMutation());
  mockedUseRevokeClaim.mockReturnValue(makeMutation());
  // BUG 4: current user is a separate user — neither Alice nor Charlie —
  // so both appear in the Claim recovery list (existing tests remain valid).
  mockedUseAuthStore.mockImplementation((selector: (s: { user: { id: string } | null }) => unknown) =>
    selector({ user: { id: CURRENT_USER_ID } }),
  );
}

describe('Group settings screen (GRP-02, D-10, D-11, D-15, D-17)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (Clipboard.setStringAsync as jest.Mock).mockClear();
    (router.push as jest.Mock).mockReset();
    setupHappy();
  });

  // Test 1: three sections in order
  it('Test 1: renders three sections in order — Invite link, Members, Claim recovery', () => {
    const { getByText } = render(<GroupSettings />);
    expect(getByText('Invite link')).toBeTruthy();
    expect(getByText('Members')).toBeTruthy();
    expect(getByText('Claim recovery')).toBeTruthy();
  });

  // Test 2: Invite link section
  it('Test 2: Invite link section shows URL, Copy link button, and Revoke and rotate link button', () => {
    const { getByText, getByTestId } = render(<GroupSettings />);
    expect(getByText(`chatterbucks:///join/${INVITE_TOKEN}`)).toBeTruthy();
    expect(getByTestId('settings-copy-invite')).toBeTruthy();
    expect(getByText('Copy link')).toBeTruthy();
    expect(getByText('Revoke and rotate link')).toBeTruthy();
  });

  // Test 3: Revoke reusable link — UI-SPEC line 203 modal + rotation
  it('Test 3: tapping Revoke and rotate link opens Modal with UI-SPEC line 203 verbatim body; confirm rotates and shows toast', async () => {
    const rotateMutate = jest.fn((_vars, opts) => {
      opts.onSuccess({ token: ROTATED_TOKEN, inviteUrl: `chatterbucks:///join/${ROTATED_TOKEN}` });
    });
    mockedUseRotateInviteLink.mockReturnValue(makeMutation({ mutate: rotateMutate }));
    const { getByText, getByTestId, queryByText } = render(<GroupSettings />);
    fireEvent.press(getByText('Revoke and rotate link'));
    // UI-SPEC line 203 verbatim
    expect(
      getByText(
        'Revoke this invite link? The current link will stop working immediately, and a new link will be created.',
      ),
    ).toBeTruthy();
    expect(getByText('Revoke')).toBeTruthy();
    fireEvent.press(getByTestId('revoke-invite-modal-primary'));
    expect(rotateMutate).toHaveBeenCalled();
    // Toast fires
    await waitFor(() => {
      expect(queryByText('Invite link revoked. A new link is ready to share.')).toBeTruthy();
    });
  });

  // Test 4: Claim recovery lists claimed members
  it('Test 4: Claim recovery lists all claimed members (excluding current user) with a per-row Revoke button (UI-SPEC line 227 template)', () => {
    const { getByTestId, queryByText } = render(<GroupSettings />);
    // Both claimed members appear in the recovery list; each has a Revoke button
    expect(queryByText('No claims to review yet.')).toBeNull();
    // Per-row buttons carry stable testIDs (`revoke-claim-{memberId}`) — assert both present
    expect(getByTestId('revoke-claim-m-alice')).toBeTruthy();
    expect(getByTestId('revoke-claim-m-charlie')).toBeTruthy();
  });

  // Test 4b (NEW — Divergence V): per-row button label renders the UI-SPEC line 227 template
  it('Test 4b: per-row Revoke button label renders the UI-SPEC line 227 template with claimant name substituted', () => {
    const { getByTestId } = render(<GroupSettings />);
    // Phase 1 simplification (matches modal body): both slots use m.display_name
    // → for Alice the button reads "Revoke Alice's claim on Alice"
    // → for Charlie the button reads "Revoke Charlie's claim on Charlie"
    expect(getByTestId('revoke-claim-m-alice')).toHaveTextContent(
      "Revoke Alice's claim on Alice",
    );
    expect(getByTestId('revoke-claim-m-charlie')).toHaveTextContent(
      "Revoke Charlie's claim on Charlie",
    );
  });

  // Test 5: Revoke claim — UI-SPEC line 228 verbatim modal + line 230 toast
  it('Test 5: tapping Revoke button opens Modal with UI-SPEC line 228 verbatim body; confirm triggers useRevokeClaim + fires UI-SPEC line 230 toast', async () => {
    const revokeMutate = jest.fn((_vars, opts) => opts.onSuccess?.(undefined));
    mockedUseRevokeClaim.mockReturnValue(makeMutation({ mutate: revokeMutate }));
    const { getByTestId, getAllByText, getByText, queryByText } = render(<GroupSettings />);
    // Tap Alice's per-row Revoke button (testID-scoped — no ambiguity with modal primary label)
    fireEvent.press(getByTestId('revoke-claim-m-alice'));
    // The modal body substitutes Alice for both {Real name} and {Placeholder name}
    // (Phase 1 simplification — the original placeholder name isn't preserved once claimed)
    expect(
      getByText(
        "Unlink Alice from Alice? Alice's expenses will return to unclaimed, and a new claim link will be generated.",
      ),
    ).toBeTruthy();
    // "Unlink and reset" appears as both the Modal title AND the primary button label — use getAllByText
    expect(getAllByText('Unlink and reset').length).toBeGreaterThanOrEqual(1);
    fireEvent.press(getByTestId('revoke-claim-modal-primary'));
    expect(revokeMutate).toHaveBeenCalledWith(
      expect.objectContaining({ memberId: 'm-alice', groupId: 'group-1' }),
      expect.anything(),
    );
    // UI-SPEC line 230 toast verbatim
    await waitFor(() => {
      expect(queryByText('Claim revoked. A new claim link is ready to share.')).toBeTruthy();
    });
  });

  // Test 6: post-revoke roster refresh (implicit via useRevokeClaim invalidation — assert the mutation was called)
  it('Test 6: revoke calls useRevokeClaim mutation which is expected to invalidate group-members cache', () => {
    const revokeMutate = jest.fn();
    mockedUseRevokeClaim.mockReturnValue(makeMutation({ mutate: revokeMutate }));
    const { getByTestId } = render(<GroupSettings />);
    fireEvent.press(getByTestId('revoke-claim-m-alice'));
    fireEvent.press(getByTestId('revoke-claim-modal-primary'));
    expect(revokeMutate).toHaveBeenCalledWith(
      expect.objectContaining({ memberId: 'm-alice', groupId: 'group-1' }),
      expect.anything(),
    );
  });

  // Test 7: error handling
  it('Test 7: RPC rejection surfaces the error banner with UI-SPEC line 258 network copy', () => {
    const revokeMutate = jest.fn((_vars, opts) => {
      opts.onError?.(new Error('Not a member of this group'));
    });
    mockedUseRevokeClaim.mockReturnValue(makeMutation({ mutate: revokeMutate }));
    const { getByTestId, getByText } = render(<GroupSettings />);
    fireEvent.press(getByTestId('revoke-claim-m-alice'));
    fireEvent.press(getByTestId('revoke-claim-modal-primary'));
    expect(
      getByText("Can't reach ChatterBucks right now. Check your connection and try again."),
    ).toBeTruthy();
  });

  // Test 8: RLS trust — no client-side role gating (D-11)
  it('Test 8: does NOT gate button visibility by client-side role check — any authenticated member sees all buttons', () => {
    const { getByText, getByTestId } = render(<GroupSettings />);
    // Every claimed member (other than current user) has a Revoke button regardless of who the caller is —
    // there is no `currentUserId === member.user_id ? null : <RevokeClaim/>` conditional.
    // Assert via testIDs (labels now differ per-row per UI-SPEC line 227 template).
    expect(getByTestId('revoke-claim-m-alice')).toBeTruthy();
    expect(getByTestId('revoke-claim-m-charlie')).toBeTruthy();
    // Rotate link button visible unconditionally
    expect(getByText('Revoke and rotate link')).toBeTruthy();
  });

  // BUG 4 regression: current authenticated user must NOT appear in Claim recovery list
  it('BUG 4 regression: current user is excluded from Claim recovery list (status=claimed but user_id === currentUserId)', () => {
    // Simulate a roster where the current user IS one of the claimed members
    const CURRENT_MEMBER = {
      id: 'm-current',
      user_id: CURRENT_USER_ID,
      display_name: 'Jishnu',
      status: 'claimed' as const,
      claimed_at: '2026-07-14T00:00:00Z',
      created_at: '2026-07-14T00:00:00Z',
    };
    mockedUseGroupMembers.mockReturnValue(
      makeQueryResult([CLAIMED_ALICE, CURRENT_MEMBER, CLAIMED_CHARLIE]),
    );
    const { queryByTestId } = render(<GroupSettings />);
    // Alice and Charlie appear — current user does NOT
    expect(queryByTestId('revoke-claim-m-alice')).toBeTruthy();
    expect(queryByTestId('revoke-claim-m-charlie')).toBeTruthy();
    expect(queryByTestId('revoke-claim-m-current')).toBeNull();
  });

  // BUG 4 regression: when current user is the ONLY claimed member, section shows empty-state copy
  it('BUG 4 regression: shows "No claims to review yet." when current user is the only claimed member', () => {
    const CURRENT_MEMBER = {
      id: 'm-current',
      user_id: CURRENT_USER_ID,
      display_name: 'Jishnu',
      status: 'claimed' as const,
      claimed_at: '2026-07-14T00:00:00Z',
      created_at: '2026-07-14T00:00:00Z',
    };
    mockedUseGroupMembers.mockReturnValue(
      makeQueryResult([CURRENT_MEMBER]),
    );
    const { getByText } = render(<GroupSettings />);
    expect(getByText('No claims to review yet.')).toBeTruthy();
  });

  // BUG 3 regression: Claim recovery row Avatar must render the initial "V", not the full name stacked
  it('BUG 3 regression: Claim recovery row Avatar shows the first-character initial "V" for a single-word display_name "Vivaswanth"', () => {
    // Use a long single-word name that previously caused character-by-character stacking
    // when the display_name was passed as ListRow primary= and the trailingSlot button
    // consumed all horizontal space, squeezing the flex-1 column to near-zero width.
    const LONG_NAME_MEMBER = {
      id: 'm-vivaswanth',
      user_id: 'user-vivaswanth',
      display_name: 'Vivaswanth',
      status: 'claimed' as const,
      claimed_at: '2026-07-14T00:00:00Z',
      created_at: '2026-07-14T00:00:00Z',
    };
    mockedUseGroupMembers.mockReturnValue(makeQueryResult([LONG_NAME_MEMBER]));
    const { getByText, getByTestId } = render(<GroupSettings />);

    // Row container must exist
    expect(getByTestId('claim-recovery-row-m-vivaswanth')).toBeTruthy();

    // The Avatar must render the single-character initial "V"
    // (Avatar.initialsFor("Vivaswanth") = "V" for a single-word name)
    expect(getByText('V')).toBeTruthy();

    // The display name must appear as readable text in the identity row
    expect(getByText('Vivaswanth')).toBeTruthy();

    // The Revoke button must carry the UI-SPEC line 227 template label
    expect(getByTestId('revoke-claim-m-vivaswanth')).toHaveTextContent(
      "Revoke Vivaswanth's claim on Vivaswanth",
    );
  });

  // BUG 3 regression: the Claim recovery row must render Avatar (image role) for the member
  it('BUG 3 regression: Claim recovery row renders an Avatar element with accessibilityLabel "Avatar for Vivaswanth"', () => {
    const LONG_NAME_MEMBER = {
      id: 'm-vivaswanth',
      user_id: 'user-vivaswanth',
      display_name: 'Vivaswanth',
      status: 'claimed' as const,
      claimed_at: '2026-07-14T00:00:00Z',
      created_at: '2026-07-14T00:00:00Z',
    };
    mockedUseGroupMembers.mockReturnValue(makeQueryResult([LONG_NAME_MEMBER]));
    const { getByLabelText } = render(<GroupSettings />);

    // Avatar sets accessibilityLabel="Avatar for {name}" — this confirms the Avatar
    // component is rendered (not a raw Text node of the display_name).
    const avatar = getByLabelText('Avatar for Vivaswanth');
    expect(avatar).toBeTruthy();
  });
});
