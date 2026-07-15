/* eslint-disable import/first -- jest.mock must precede screen import */
import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { render } from '@/test-utils/render';

jest.mock('@/lib/hooks/useClaimPreview', () => ({ useClaimPreview: jest.fn() }));
jest.mock('@/lib/hooks/useClaimPlaceholder', () => ({ useClaimPlaceholder: jest.fn() }));
jest.mock('@/lib/stores/authStore', () => ({ useAuthStore: jest.fn() }));

const routeMock = { token: 'ClaimTokenForBob0123456789ABCDEF' };
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => routeMock,
}));

import ClaimConfirmScreen from '@/app/claim/[token]/confirm';
import { useClaimPreview } from '@/lib/hooks/useClaimPreview';
import { useClaimPlaceholder } from '@/lib/hooks/useClaimPlaceholder';
import { useAuthStore } from '@/lib/stores/authStore';
import { router } from 'expo-router';

const mockedUseClaimPreview = useClaimPreview as jest.MockedFunction<typeof useClaimPreview>;
const mockedUseClaimPlaceholder = useClaimPlaceholder as jest.MockedFunction<typeof useClaimPlaceholder>;
const mockedUseAuthStore = useAuthStore as unknown as jest.Mock;

function makeQueryResult<T>(data: T | null) {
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

function mockAuth(session: object | null) {
  const STATE = { session, user: session ? { id: 'user-me' } : null, verifiedFlag: !!session, hasHydrated: true };
  mockedUseAuthStore.mockImplementation((selector?: (s: typeof STATE) => unknown) =>
    typeof selector === 'function' ? selector(STATE) : STATE,
  );
}

describe('/claim/[token]/confirm — full-screen D-16 confirmation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (router.push as jest.Mock).mockReset();
    (router.replace as jest.Mock).mockReset();
    (router.back as jest.Mock).mockReset();
    mockedUseClaimPlaceholder.mockReturnValue(makeMutation());
  });

  // Test 6: heading + body + primary + secondary + primitive
  it('Test 6: uses ConfirmScreen primitive; heading + body + primary + secondary VERBATIM per UI-SPEC lines 218-221', () => {
    mockAuth({ access_token: 't' });
    mockedUseClaimPreview.mockReturnValue(
      makeQueryResult({ placeholder_display_name: 'Bob', group_name: 'Trip to Japan', is_claimed: false, is_revoked: false }),
    );
    const { getByText } = render(<ClaimConfirmScreen />);
    // D-16 heading (UI-SPEC line 218) verbatim
    expect(getByText("Claim Bob's identity in Trip to Japan?")).toBeTruthy();
    // D-16 body (UI-SPEC line 219) verbatim
    expect(
      getByText(
        "Bob's existing expenses in this group will become yours. This can be undone by any group member, but it changes who owes whom.",
      ),
    ).toBeTruthy();
    // Primary + secondary labels verbatim
    expect(getByText('Yes, claim identity')).toBeTruthy();
    expect(getByText('No, cancel')).toBeTruthy();
  });

  // Test 7: Yes flow — useClaimPlaceholder.mutate then redirect
  it('Test 7: tapping Yes fires useClaimPlaceholder.mutate; on success (groupId string) router.replace to /groups/:id/chat', () => {
    mockAuth({ access_token: 't' });
    // useClaimPlaceholder returns a plain string (group_id) — not { groupId }
    const claimMutate = jest.fn((_vars, opts) => opts.onSuccess?.('group-42'));
    mockedUseClaimPlaceholder.mockReturnValue(makeMutation({ mutate: claimMutate }));
    mockedUseClaimPreview.mockReturnValue(
      makeQueryResult({ placeholder_display_name: 'Bob', group_name: 'Trip to Japan', is_claimed: false, is_revoked: false }),
    );
    const { getByText } = render(<ClaimConfirmScreen />);
    fireEvent.press(getByText('Yes, claim identity'));
    expect(claimMutate).toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith('/groups/group-42/chat');
  });

  // Test 8: No flow / CSRF-safety — router.back(), no mutation on mount
  it('Test 8: mount does NOT fire the mutation (CSRF-safety); tapping No, cancel fires router.back()', () => {
    mockAuth({ access_token: 't' });
    const claimMutate = jest.fn();
    mockedUseClaimPlaceholder.mockReturnValue(makeMutation({ mutate: claimMutate }));
    mockedUseClaimPreview.mockReturnValue(
      makeQueryResult({ placeholder_display_name: 'Bob', group_name: 'Trip to Japan', is_claimed: false, is_revoked: false }),
    );
    const { getByText } = render(<ClaimConfirmScreen />);
    // No mutation fired on mount — CSRF-safety invariant
    expect(claimMutate).not.toHaveBeenCalled();
    fireEvent.press(getByText('No, cancel'));
    expect(router.back).toHaveBeenCalled();
    expect(claimMutate).not.toHaveBeenCalled(); // still not called
  });

  // Test 9: signed-out visitor to /confirm is redirected to /sign-in
  it('Test 9: signed-out visitor is router.replace-d to /sign-in?claimToken=', () => {
    mockAuth(null);
    mockedUseClaimPreview.mockReturnValue(
      makeQueryResult({ placeholder_display_name: 'Bob', group_name: 'Trip to Japan', is_claimed: false, is_revoked: false }),
    );
    render(<ClaimConfirmScreen />);
    expect(router.replace).toHaveBeenCalledWith(
      `/sign-in?claimToken=${encodeURIComponent(routeMock.token)}`,
    );
  });

  // Test 10: race-lost — mutation errors with race message; error toast fires; screen stays visible
  it('Test 10: on race-lost error the screen stays visible and an error toast surfaces', async () => {
    mockAuth({ access_token: 't' });
    const claimMutate = jest.fn((_vars, opts) => {
      opts.onError?.(new Error('Link is invalid or already claimed'));
    });
    mockedUseClaimPlaceholder.mockReturnValue(makeMutation({ mutate: claimMutate }));
    mockedUseClaimPreview.mockReturnValue(
      makeQueryResult({ placeholder_display_name: 'Bob', group_name: 'Trip to Japan', is_claimed: false, is_revoked: false }),
    );
    const { getByText, queryByText } = render(<ClaimConfirmScreen />);
    fireEvent.press(getByText('Yes, claim identity'));
    // Screen still visible (ConfirmScreen unchanged)
    expect(getByText("Claim Bob's identity in Trip to Japan?")).toBeTruthy();
    // Toast fires
    await waitFor(() => {
      expect(queryByText(/has already been claimed/i)).toBeTruthy();
    });
  });
});
