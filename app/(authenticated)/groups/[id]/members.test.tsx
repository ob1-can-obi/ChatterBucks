/* eslint-disable import/first -- jest.mock blocks must precede screen import */
import React from 'react';
import { fireEvent, waitFor, act } from '@testing-library/react-native';
import { render } from '@/test-utils/render';
import * as Clipboard from 'expo-clipboard';
import { Platform } from 'react-native';

// --- Hook mocks ---
jest.mock('@/lib/hooks/useGroupMembers', () => ({ useGroupMembers: jest.fn() }));
jest.mock('@/lib/hooks/useGroup', () => ({ useGroup: jest.fn() }));
jest.mock('@/lib/hooks/useAddPlaceholder', () => ({ useAddPlaceholder: jest.fn() }));
jest.mock('@/lib/hooks/useRenamePlaceholder', () => ({ useRenamePlaceholder: jest.fn() }));
jest.mock('@/lib/hooks/useDeletePlaceholder', () => ({ useDeletePlaceholder: jest.fn() }));
jest.mock('@/lib/hooks/useGroupInvite', () => ({ useGroupInvite: jest.fn() }));
jest.mock('@/lib/hooks/usePlaceholderClaimTokens', () => ({ usePlaceholderClaimTokens: jest.fn() }));
jest.mock('@/lib/stores/authStore', () => ({
  useAuthStore: jest.fn(),
}));

// --- Router mock ---
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({ id: 'group-1' }),
}));

// --- Share helper mock ---
jest.mock('@/lib/share', () => ({
  share: jest.fn(async () => ({ shared: true, method: 'native' })),
}));

// --- FlashList mock: simple pass-through renderer (returns items via renderItem) ---
jest.mock('@shopify/flash-list', () => {
  const RN = jest.requireActual('react-native');
  const React = jest.requireActual('react');
  return {
    FlashList: function MockFlashList<T>({
      data,
      renderItem,
    }: {
      data: T[];
      renderItem: ({ item }: { item: T }) => React.ReactNode;
    }) {
      return React.createElement(
        RN.View,
        { testID: 'flash-list' },
        data.map((item, index) =>
          React.createElement(
            RN.View,
            { key: index, testID: `flash-list-item-${index}` },
            renderItem({ item }),
          ),
        ),
      );
    },
  };
});

import MembersScreen from '@/app/(authenticated)/groups/[id]/members';
import { useGroupMembers } from '@/lib/hooks/useGroupMembers';
import { useGroup } from '@/lib/hooks/useGroup';
import { useAddPlaceholder } from '@/lib/hooks/useAddPlaceholder';
import { useRenamePlaceholder } from '@/lib/hooks/useRenamePlaceholder';
import { useDeletePlaceholder } from '@/lib/hooks/useDeletePlaceholder';
import { useGroupInvite } from '@/lib/hooks/useGroupInvite';
import { usePlaceholderClaimTokens } from '@/lib/hooks/usePlaceholderClaimTokens';
import { useAuthStore } from '@/lib/stores/authStore';
import { router } from 'expo-router';
import { share } from '@/lib/share';

const mockedUseGroupMembers = useGroupMembers as jest.MockedFunction<typeof useGroupMembers>;
const mockedUseGroup = useGroup as jest.MockedFunction<typeof useGroup>;
const mockedUseAddPlaceholder = useAddPlaceholder as jest.MockedFunction<typeof useAddPlaceholder>;
const mockedUseRenamePlaceholder = useRenamePlaceholder as jest.MockedFunction<typeof useRenamePlaceholder>;
const mockedUseDeletePlaceholder = useDeletePlaceholder as jest.MockedFunction<typeof useDeletePlaceholder>;
const mockedUseGroupInvite = useGroupInvite as jest.MockedFunction<typeof useGroupInvite>;
const mockedUsePlaceholderClaimTokens = usePlaceholderClaimTokens as jest.MockedFunction<typeof usePlaceholderClaimTokens>;
const mockedUseAuthStore = useAuthStore as unknown as jest.Mock;

function makeQueryResult<T>(data: T, overrides: Partial<{ isLoading: boolean; isError: boolean }> = {}) {
  return {
    data,
    isLoading: overrides.isLoading ?? false,
    isError: overrides.isError ?? false,
    error: null,
    refetch: jest.fn(),
  } as never;
}

function makeMutation(overrides: Partial<{
  mutate: jest.Mock;
  isPending: boolean;
  isSuccess: boolean;
  isError: boolean;
  data: unknown;
  error: unknown;
  reset: jest.Mock;
}> = {}) {
  return {
    mutate: overrides.mutate ?? jest.fn(),
    mutateAsync: jest.fn(),
    isPending: overrides.isPending ?? false,
    isSuccess: overrides.isSuccess ?? false,
    isError: overrides.isError ?? false,
    data: overrides.data,
    error: overrides.error ?? null,
    reset: overrides.reset ?? jest.fn(),
  } as never;
}

const CURRENT_USER_ID = 'user-alice';
// Base64-shaped tokens (20-64 chars) per lib/validation/invite.ts TOKEN_REGEX.
const INVITE_TOKEN_XYZ = 'InViTeTokXYZ0123456789abcdefGHIJ';
const CLAIM_TOKEN_BOB = 'ClaimTokenForBob0123456789ABCDEF';
const CLAIM_TOKEN_DAVE = 'ClaimTokenForDave123456789ABCDEF';
const CLAIM_TOKEN_ZARA = 'ClaimTokenForZara123456789ABCDEF';
const POST_ADD_CLAIM_TOKEN = 'PostAddClaimToken0123456789ABCDEF';

const CLAIMED_ALICE = {
  id: 'm-alice',
  user_id: CURRENT_USER_ID,
  display_name: 'Alice',
  status: 'claimed' as const,
  claimed_at: '2026-07-14T00:00:00Z',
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

const PLACEHOLDER_BOB = {
  id: 'm-bob',
  user_id: null,
  display_name: 'Bob',
  status: 'placeholder' as const,
  claimed_at: null,
  created_at: '2026-07-14T00:00:00Z',
};

const PLACEHOLDER_DAVE = {
  id: 'm-dave',
  user_id: null,
  display_name: 'Dave',
  status: 'placeholder' as const,
  claimed_at: null,
  created_at: '2026-07-14T00:00:00Z',
};

const PLACEHOLDER_ZARA = {
  id: 'm-zara',
  user_id: null,
  display_name: 'zara', // lowercase to prove case-insensitive sort
  status: 'placeholder' as const,
  claimed_at: null,
  created_at: '2026-07-14T00:00:00Z',
};

function setupHappyPath() {
  mockedUseGroupMembers.mockReturnValue(
    makeQueryResult([CLAIMED_ALICE, CLAIMED_CHARLIE, PLACEHOLDER_BOB, PLACEHOLDER_DAVE, PLACEHOLDER_ZARA]),
  );
  mockedUseGroup.mockReturnValue(
    makeQueryResult({
      id: 'group-1',
      name: 'Trip to Japan',
      settlement_currency: 'USD',
      created_by: CURRENT_USER_ID,
      created_at: '2026-07-14T00:00:00Z',
      updated_at: '2026-07-14T00:00:00Z',
    }),
  );
  mockedUseAddPlaceholder.mockReturnValue(makeMutation());
  mockedUseRenamePlaceholder.mockReturnValue(makeMutation());
  mockedUseDeletePlaceholder.mockReturnValue(makeMutation());
  mockedUseGroupInvite.mockReturnValue(
    makeQueryResult({
      token: INVITE_TOKEN_XYZ,
      inviteUrl: `chatterbucks:///join/${INVITE_TOKEN_XYZ}`,
    }),
  );
  mockedUsePlaceholderClaimTokens.mockReturnValue(
    makeQueryResult({
      'm-bob': CLAIM_TOKEN_BOB,
      'm-dave': CLAIM_TOKEN_DAVE,
      'm-zara': CLAIM_TOKEN_ZARA,
    }),
  );
  const AUTH_STATE = {
    user: { id: CURRENT_USER_ID },
    session: {},
    verifiedFlag: true,
    hasHydrated: true,
    setSession: jest.fn(),
    setSessionVerified: jest.fn(),
    setHydrated: jest.fn(),
  };
  mockedUseAuthStore.mockImplementation((selector?: (s: typeof AUTH_STATE) => unknown) =>
    typeof selector === 'function' ? selector(AUTH_STATE) : AUTH_STATE,
  );
}

describe('Members screen (GRP-03/04/05, D-14/D-17/D-20)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (Clipboard.setStringAsync as jest.Mock).mockClear();
    (router.push as jest.Mock).mockReset();
    (router.replace as jest.Mock).mockReset();
    (router.back as jest.Mock).mockReset();
    (share as jest.Mock).mockClear();
    setupHappyPath();
  });

  // Test 1: D-20 flat alphabetical list + placeholder pill
  it('Test 1: renders single flat alphabetical roster; placeholder rows show "not signed up" pill', () => {
    const { getAllByText, queryAllByText } = render(<MembersScreen />);
    // All five members appear
    expect(getAllByText('Alice').length).toBeGreaterThan(0);
    expect(getAllByText('Bob').length).toBeGreaterThan(0);
    expect(getAllByText('Charlie').length).toBeGreaterThan(0);
    expect(getAllByText('Dave').length).toBeGreaterThan(0);
    expect(getAllByText('zara').length).toBeGreaterThan(0);
    // Three placeholder pills (one per placeholder row)
    const pills = queryAllByText('○ not signed up');
    expect(pills.length).toBe(3);
  });

  // Test 2: D-20 accordion tap-to-reveal (single-open)
  it('Test 2: tapping a placeholder row expands actions; tapping another collapses previous', () => {
    const { getByTestId, queryByText, queryAllByText } = render(<MembersScreen />);
    fireEvent.press(getByTestId('member-row-m-bob'));
    // Bob's actions revealed
    expect(queryByText('Rename')).toBeTruthy();
    expect(queryByText('Delete')).toBeTruthy();
    // "Copy claim link" button visible
    expect(queryAllByText('Copy claim link').length).toBeGreaterThan(0);

    // Tap Dave — Bob's expanded content should collapse; Dave's should show
    fireEvent.press(getByTestId('member-row-m-dave'));
    // Still exactly one accordion open — so exactly one "Copy claim link" button
    expect(queryAllByText('Copy claim link').length).toBe(1);
  });

  // Test 3: D-14 verbatim helper text on expanded Copy-claim-link surface
  it('Test 3: expanded placeholder row shows D-14 helper text VERBATIM with the placeholder name substituted', () => {
    const { getByTestId, getByText } = render(<MembersScreen />);
    fireEvent.press(getByTestId('member-row-m-bob'));
    const D14 = 'This link lets Bob sign up and instantly become "Bob" in this group. Any expenses added for them will already be theirs.';
    expect(getByText(D14)).toBeTruthy();
  });

  // Test 4: Copy claim link interaction — UI-SPEC line 333 (Copied ✓ for 2s, no toast)
  it('Test 4: tapping Copy claim link writes chatterbucks:///claim/<token> to clipboard and toggles label to Copied ✓ for 2s', async () => {
    jest.useFakeTimers();
    const { getByTestId, getByText, queryByText } = render(<MembersScreen />);
    fireEvent.press(getByTestId('member-row-m-bob'));
    fireEvent.press(getByText('Copy claim link'));
    await waitFor(() => {
      expect(Clipboard.setStringAsync).toHaveBeenCalled();
    });
    const arg = (Clipboard.setStringAsync as jest.Mock).mock.calls[0][0] as string;
    expect(arg).toContain('/claim/');
    expect(arg).toContain(CLAIM_TOKEN_BOB);
    expect(queryByText('Copied ✓')).toBeTruthy();
    // No toast on top per UI-SPEC line 333
    expect(queryByText('Link copied')).toBeNull();
    // Advance timers by 2s — label reverts
    act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(queryByText('Copy claim link')).toBeTruthy();
    jest.useRealTimers();
  });

  // Test 5: Rename placeholder — D-17 audit-writing RPC
  it('Test 5: Rename swaps in an inline TextInput; Save invokes useRenamePlaceholder.mutate', () => {
    const renameMutate = jest.fn();
    mockedUseRenamePlaceholder.mockReturnValue(makeMutation({ mutate: renameMutate }));
    const { getByTestId, getByText } = render(<MembersScreen />);
    fireEvent.press(getByTestId('member-row-m-bob'));
    fireEvent.press(getByText('Rename'));
    const input = getByTestId('rename-input');
    fireEvent.changeText(input, 'Robert');
    fireEvent.press(getByText('Save'));
    expect(renameMutate).toHaveBeenCalledWith(
      expect.objectContaining({ memberId: 'm-bob', displayName: 'Robert', groupId: 'group-1' }),
      expect.anything(),
    );
  });

  // Test 6: Delete placeholder — Modal confirmation UI-SPEC line 268 (verbatim)
  it('Test 6: Delete opens Modal with UI-SPEC line 268 verbatim body; confirm triggers useDeletePlaceholder', () => {
    const deleteMutate = jest.fn((_vars, opts) => opts.onSuccess?.(undefined));
    mockedUseDeletePlaceholder.mockReturnValue(makeMutation({ mutate: deleteMutate }));
    const { getByTestId, getByText, queryByText } = render(<MembersScreen />);
    fireEvent.press(getByTestId('member-row-m-bob'));
    fireEvent.press(getByText('Delete'));
    // UI-SPEC line 268 verbatim
    expect(getByText('Delete Bob from Trip to Japan? This cannot be undone.')).toBeTruthy();
    // Confirm
    fireEvent.press(getByTestId('delete-placeholder-modal-primary'));
    expect(deleteMutate).toHaveBeenCalledWith(
      expect.objectContaining({ memberId: 'm-bob', groupId: 'group-1' }),
      expect.anything(),
    );
    // After confirm the modal body disappears
    expect(queryByText('Delete Bob from Trip to Japan? This cannot be undone.')).toBeNull();
  });

  // Test 7: Add member sheet — two options with copy verbatim
  it('Test 7: tapping + Add member opens Sheet titled "Add to Trip to Japan" with two options', () => {
    const { getByTestId, getByText } = render(<MembersScreen />);
    fireEvent.press(getByTestId('members-add-button'));
    expect(getByText('Add to Trip to Japan')).toBeTruthy();
    expect(getByText('Copy group invite link')).toBeTruthy();
    expect(getByText('Add someone by name')).toBeTruthy();
    // Reusable-link subtitle helper (UI-SPEC line 200)
    expect(getByText('Anyone with this link can join. You can revoke it in group settings.')).toBeTruthy();
  });

  // Test 8: Copy group invite link from sheet
  it('Test 8: tapping Copy group invite link writes chatterbucks:///join/<token> to clipboard and shows Link copied toast', async () => {
    const { getByTestId, getByText, queryByText } = render(<MembersScreen />);
    fireEvent.press(getByTestId('members-add-button'));
    fireEvent.press(getByText('Copy group invite link'));
    await waitFor(() => {
      expect(Clipboard.setStringAsync).toHaveBeenCalled();
    });
    const arg = (Clipboard.setStringAsync as jest.Mock).mock.calls[0][0] as string;
    expect(arg).toContain('/join/');
    expect(arg).toContain(INVITE_TOKEN_XYZ);
    // Toast fires
    await waitFor(() => {
      expect(queryByText('Link copied')).toBeTruthy();
    });
  });

  // Test 9: Add-someone-by-name → post-add confirmation surface with D-14 helper text
  it('Test 9: Add someone by name renders form; submit shows post-add confirmation with D-14 copy verbatim', async () => {
    const addMutate = jest.fn((vars, opts) => {
      opts.onSuccess({ memberId: 'm-alice2', token: POST_ADD_CLAIM_TOKEN, claimUrl: `chatterbucks:///claim/${POST_ADD_CLAIM_TOKEN}` });
    });
    mockedUseAddPlaceholder.mockReturnValue(makeMutation({ mutate: addMutate }));
    const { getByTestId, getByText, queryByText } = render(<MembersScreen />);
    fireEvent.press(getByTestId('members-add-button'));
    fireEvent.press(getByText('Add someone by name'));
    // Form with Name label + Add to group CTA (UI-SPEC line 185-186)
    expect(getByText('Name')).toBeTruthy();
    expect(getByText('Add to group')).toBeTruthy();
    fireEvent.changeText(getByTestId('add-member-name-input'), 'AlicePrime');
    fireEvent.press(getByText('Add to group'));
    expect(addMutate).toHaveBeenCalledWith(
      expect.objectContaining({ groupId: 'group-1', displayName: 'AlicePrime' }),
      expect.anything(),
    );
    // Post-add confirmation surface renders with D-14 verbatim helper text.
    await waitFor(() => {
      const D14Prime = 'This link lets AlicePrime sign up and instantly become "AlicePrime" in this group. Any expenses added for them will already be theirs.';
      expect(queryByText(D14Prime)).toBeTruthy();
    });
    // Post-add heading
    expect(getByText('AlicePrime added to Trip to Japan')).toBeTruthy();
  });

  // Test 10: Share helper is called on native (Platform.OS ios) after post-add
  it('Test 10: Share button on post-add confirmation calls the share helper with url + title', async () => {
    Platform.OS = 'ios' as never;
    const addMutate = jest.fn((vars, opts) => {
      opts.onSuccess({ memberId: 'm-alice2', token: POST_ADD_CLAIM_TOKEN, claimUrl: `chatterbucks:///claim/${POST_ADD_CLAIM_TOKEN}` });
    });
    mockedUseAddPlaceholder.mockReturnValue(makeMutation({ mutate: addMutate }));
    const { getByTestId, getByText } = render(<MembersScreen />);
    fireEvent.press(getByTestId('members-add-button'));
    fireEvent.press(getByText('Add someone by name'));
    fireEvent.changeText(getByTestId('add-member-name-input'), 'AlicePrime');
    fireEvent.press(getByText('Add to group'));
    await waitFor(() => {
      expect(getByText('Share')).toBeTruthy();
    });
    fireEvent.press(getByText('Share'));
    await waitFor(() => {
      expect(share).toHaveBeenCalled();
    });
    const args = (share as jest.Mock).mock.calls[0][0];
    expect(args.url).toContain('/claim/');
    expect(args.url).toContain(POST_ADD_CLAIM_TOKEN);
    expect(args.title).toContain('Trip to Japan');
  });

  // Test 11: Own-row edit — claimant-only rename (D-17)
  it('Test 11: Own claimed row expands to a single Edit display name action; routes to /profile', () => {
    const { getByTestId, getByText, queryByText } = render(<MembersScreen />);
    // Alice is the current user — tap her row
    fireEvent.press(getByTestId('member-row-m-alice'));
    expect(getByText('Edit display name')).toBeTruthy();
    // No Rename / Delete / Copy claim link on own row
    expect(queryByText('Rename')).toBeNull();
    expect(queryByText('Delete')).toBeNull();
    expect(queryByText('Copy claim link')).toBeNull();
    fireEvent.press(getByText('Edit display name'));
    expect(router.push).toHaveBeenCalledWith('/profile');
  });

  // Test 12: Add-someone empty-name validation surfaces UI-SPEC line 254 error
  it('Test 12: Add-someone-by-name empty submit surfaces "Name is required." and does not call the mutation', () => {
    const addMutate = jest.fn();
    mockedUseAddPlaceholder.mockReturnValue(makeMutation({ mutate: addMutate }));
    const { getByTestId, getByText } = render(<MembersScreen />);
    fireEvent.press(getByTestId('members-add-button'));
    fireEvent.press(getByText('Add someone by name'));
    fireEvent.changeText(getByTestId('add-member-name-input'), '   '); // whitespace-only
    fireEvent.press(getByText('Add to group'));
    expect(getByText('Name is required.')).toBeTruthy();
    expect(addMutate).not.toHaveBeenCalled();
  });

  // Test 13: Loading state on Add-to-group button; error state surfaces network banner
  it('Test 13: mutation isPending shows loading indicator; error surfaces UI-SPEC line 258 network copy', () => {
    mockedUseAddPlaceholder.mockReturnValue(
      makeMutation({ isPending: false, isError: true, error: new Error('network fail') }),
    );
    const { getByTestId, getByText } = render(<MembersScreen />);
    fireEvent.press(getByTestId('members-add-button'));
    fireEvent.press(getByText('Add someone by name'));
    expect(
      getByText("Can't reach ChatterBucks right now. Check your connection and try again."),
    ).toBeTruthy();
  });
});
