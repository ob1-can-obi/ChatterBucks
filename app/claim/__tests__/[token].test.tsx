/* eslint-disable import/first -- jest.mock must precede screen import */
import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import { render } from '@/test-utils/render';

jest.mock('@/lib/hooks/useClaimPreview', () => ({ useClaimPreview: jest.fn() }));
jest.mock('@/lib/stores/authStore', () => ({ useAuthStore: jest.fn() }));

const routeMock = { token: 'ClaimTokenForBob0123456789ABCDEF' };
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => routeMock,
}));

import ClaimTokenScreen from '@/app/claim/[token]';
import { useClaimPreview } from '@/lib/hooks/useClaimPreview';
import { useAuthStore } from '@/lib/stores/authStore';
import { router } from 'expo-router';

const mockedUseClaimPreview = useClaimPreview as jest.MockedFunction<typeof useClaimPreview>;
const mockedUseAuthStore = useAuthStore as unknown as jest.Mock;

function makeQueryResult<T>(data: T | null, overrides: Partial<{ isLoading: boolean }> = {}) {
  return {
    data,
    isLoading: overrides.isLoading ?? false,
    isError: false,
    error: null,
    refetch: jest.fn(),
  } as never;
}

function mockAuth(session: object | null) {
  const STATE = { session, user: session ? { id: 'user-me' } : null, verifiedFlag: !!session, hasHydrated: true };
  mockedUseAuthStore.mockImplementation((selector?: (s: typeof STATE) => unknown) =>
    typeof selector === 'function' ? selector(STATE) : STATE,
  );
}

describe('/claim/[token] dispatcher (D-13 signed-out sign-up path + D-16 signed-in redirect)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (router.push as jest.Mock).mockReset();
    (router.replace as jest.Mock).mockReset();
    (router.back as jest.Mock).mockReset();
  });

  // Test 2: signed-out — D-13 sign-up path with displayName pre-fill
  it('Test 2: signed-out user sees Sign up as {Name} CTA and navigates to /sign-up?claimToken=&displayName=', () => {
    mockAuth(null);
    mockedUseClaimPreview.mockReturnValue(
      makeQueryResult({ placeholder_display_name: 'Bob', group_name: 'Trip to Japan', is_claimed: false, is_revoked: false }),
    );
    const { getByText, getAllByText } = render(<ClaimTokenScreen />);
    // Heading + body + CTA all reference Bob and Trip to Japan
    expect(getAllByText(/Bob/).length).toBeGreaterThan(0);
    expect(getAllByText(/Trip to Japan/).length).toBeGreaterThan(0);
    // Primary CTA uses placeholder name
    fireEvent.press(getByText('Sign up as Bob'));
    expect(router.push).toHaveBeenCalledWith(
      `/sign-up?claimToken=${encodeURIComponent(routeMock.token)}&displayName=${encodeURIComponent('Bob')}`,
    );
  });

  // Test 3: signed-in dispatch to /confirm
  it('Test 3: signed-in user is router.replace-d to /claim/[token]/confirm on mount', () => {
    mockAuth({ access_token: 't' });
    mockedUseClaimPreview.mockReturnValue(
      makeQueryResult({ placeholder_display_name: 'Bob', group_name: 'Trip to Japan', is_claimed: false, is_revoked: false }),
    );
    render(<ClaimTokenScreen />);
    expect(router.replace).toHaveBeenCalledWith(`/claim/${routeMock.token}/confirm`);
  });

  // Test 4: already-claimed error copy verbatim (UI-SPEC line 255)
  it('Test 4: already-claimed shows UI-SPEC line 255 error copy verbatim; no sign-up CTA', () => {
    mockAuth(null);
    mockedUseClaimPreview.mockReturnValue(
      makeQueryResult({ placeholder_display_name: 'Bob', group_name: 'Trip to Japan', is_claimed: true, is_revoked: false }),
    );
    const { getByText, queryByText } = render(<ClaimTokenScreen />);
    expect(
      getByText(
        'Bob has already been claimed. If this is a mistake, ask any group member to revoke the claim from group settings.',
      ),
    ).toBeTruthy();
    expect(queryByText('Sign up as Bob')).toBeNull();
  });

  // Test 5: revoked-or-invalid — UI-SPEC line 256 verbatim
  it('Test 5: revoked/invalid shows UI-SPEC line 256 error copy verbatim', () => {
    mockAuth(null);
    mockedUseClaimPreview.mockReturnValue(
      makeQueryResult({ placeholder_display_name: 'Bob', group_name: 'Trip to Japan', is_claimed: false, is_revoked: true }),
    );
    const { getByText } = render(<ClaimTokenScreen />);
    expect(
      getByText('This claim link is no longer valid. Ask the person who invited you for a new one.'),
    ).toBeTruthy();
  });

  // Test 12: Pitfall 10 no-DOM sanity check
  it('Test 12: renders without DOM primitives', () => {
    mockAuth(null);
    mockedUseClaimPreview.mockReturnValue(makeQueryResult(null));
    expect(() => render(<ClaimTokenScreen />)).not.toThrow();
  });
});
