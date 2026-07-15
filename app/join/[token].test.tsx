/* eslint-disable import/first -- jest.mock must precede screen import */
import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { render } from '@/test-utils/render';

jest.mock('@/lib/hooks/useJoinPreview', () => ({ useJoinPreview: jest.fn() }));
jest.mock('@/lib/hooks/useJoinGroup', () => ({ useJoinGroup: jest.fn() }));
jest.mock('@/lib/stores/authStore', () => ({ useAuthStore: jest.fn() }));

const routeMock = { token: 'InViteTok0123456789ABCDEFabcdefGH' };
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => routeMock,
}));

import JoinTokenScreen from '@/app/join/[token]';
import { useJoinPreview } from '@/lib/hooks/useJoinPreview';
import { useJoinGroup } from '@/lib/hooks/useJoinGroup';
import { useAuthStore } from '@/lib/stores/authStore';
import { router } from 'expo-router';

const mockedUseJoinPreview = useJoinPreview as jest.MockedFunction<typeof useJoinPreview>;
const mockedUseJoinGroup = useJoinGroup as jest.MockedFunction<typeof useJoinGroup>;
const mockedUseAuthStore = useAuthStore as unknown as jest.Mock;

function makeQueryResult<T>(data: T | null, overrides: Partial<{ isLoading: boolean; isError: boolean }> = {}) {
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
  data: unknown;
}> = {}) {
  return {
    mutate: overrides.mutate ?? jest.fn(),
    mutateAsync: jest.fn(),
    isPending: overrides.isPending ?? false,
    isSuccess: false,
    isError: false,
    data: overrides.data,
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

describe('/join/[token] public invited-user preview (D-07, D-12)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (router.push as jest.Mock).mockReset();
    (router.replace as jest.Mock).mockReset();
    (router.back as jest.Mock).mockReset();
    mockedUseJoinGroup.mockReturnValue(makeMutation());
  });

  // Test 1: public/anon preview + D-07 heading + body verbatim
  it('Test 1: renders heading "Sarah invited you to Trip to Japan" (D-07) and body verbatim without requiring a session', () => {
    mockAuth(null);
    mockedUseJoinPreview.mockReturnValue(
      makeQueryResult({ group_name: 'Trip to Japan', inviter_display_name: 'Sarah', is_revoked: false }),
    );
    const { getByText } = render(<JoinTokenScreen />);
    expect(getByText('Sarah invited you to Trip to Japan')).toBeTruthy();
    // UI-SPEC line 210 verbatim
    expect(getByText('Join the group to start splitting expenses together.')).toBeTruthy();
  });

  // Test 2: signed-out CTA + Sign in link
  it('Test 2: signed-out user sees Sign up to join CTA + Sign in link with joinToken passed through', () => {
    mockAuth(null);
    mockedUseJoinPreview.mockReturnValue(
      makeQueryResult({ group_name: 'Trip to Japan', inviter_display_name: 'Sarah', is_revoked: false }),
    );
    const { getByText } = render(<JoinTokenScreen />);
    fireEvent.press(getByText('Sign up to join'));
    expect(router.push).toHaveBeenCalledWith(
      `/sign-up?joinToken=${encodeURIComponent(routeMock.token)}`,
    );
    fireEvent.press(getByText('Already have an account? Sign in'));
    expect(router.push).toHaveBeenCalledWith(
      `/sign-in?joinToken=${encodeURIComponent(routeMock.token)}`,
    );
  });

  // Test 3: signed-in NOT-yet-member — join_group_via_invite fires and redirects
  it('Test 3: signed-in user auto-invokes join_group_via_invite; on data resolving redirect fires', async () => {
    const joinMutate = jest.fn();
    // Phase A: no data yet — assert mutate is auto-invoked.
    mockedUseJoinGroup.mockReturnValue(makeMutation({ mutate: joinMutate, data: undefined }));
    mockAuth({ access_token: 't' });
    mockedUseJoinPreview.mockReturnValue(
      makeQueryResult({ group_name: 'Trip to Japan', inviter_display_name: 'Sarah', is_revoked: false }),
    );
    const { rerender } = render(<JoinTokenScreen />);
    await waitFor(() => {
      expect(joinMutate).toHaveBeenCalledWith({ token: routeMock.token });
    });
    // Phase B: data resolves — assert redirect fires.
    mockedUseJoinGroup.mockReturnValue(makeMutation({ mutate: joinMutate, data: { groupId: 'group-1' } }));
    rerender(<JoinTokenScreen />);
    await waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith('/groups/group-1/chat');
    });
  });

  // Test 4: D-12 — signed-in already-member idempotent silent redirect
  it('Test 4: signed-in already-member is silently redirected (RPC returns groupId; same code path as Test 3)', async () => {
    const joinMutate = jest.fn();
    // The RPC is idempotent for existing members (D-12) — returns groupId without insert.
    // Result of the mutation is the same shape as a new-member join.
    mockedUseJoinGroup.mockReturnValue(makeMutation({ mutate: joinMutate, data: { groupId: 'existing-group-42' } }));
    mockAuth({ access_token: 't' });
    mockedUseJoinPreview.mockReturnValue(
      makeQueryResult({ group_name: 'Trip to Japan', inviter_display_name: 'Sarah', is_revoked: false }),
    );
    const { queryByText } = render(<JoinTokenScreen />);
    // No CTA appears — we go straight to a loading indicator then redirect
    expect(queryByText('Sign up to join')).toBeNull();
    await waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith('/groups/existing-group-42/chat');
    });
  });

  // Test 5: revoked invite — UI-SPEC line 257 verbatim
  it('Test 5: revoked invite link surfaces UI-SPEC line 257 error copy verbatim', () => {
    mockAuth(null);
    mockedUseJoinPreview.mockReturnValue(
      makeQueryResult({ group_name: 'Trip to Japan', inviter_display_name: 'Sarah', is_revoked: true }),
    );
    const { getByText } = render(<JoinTokenScreen />);
    expect(
      getByText('This invite link has been revoked. Ask a group member for the current link.'),
    ).toBeTruthy();
  });

  // Test 6: invalid/nonexistent token — same error surface
  it('Test 6: unknown token (preview returns null) surfaces the same error copy', () => {
    mockAuth(null);
    mockedUseJoinPreview.mockReturnValue(makeQueryResult(null));
    const { getByText } = render(<JoinTokenScreen />);
    expect(
      getByText('This invite link has been revoked. Ask a group member for the current link.'),
    ).toBeTruthy();
  });

  // Test 10: Pitfall 10 no-DOM
  it('Test 10: no DOM primitives are rendered (route file grepped for <div/<span/<p /window./document.)', () => {
    // Handled via acceptance-criteria grep, but assert here that render succeeds
    mockAuth(null);
    mockedUseJoinPreview.mockReturnValue(makeQueryResult(null));
    expect(() => render(<JoinTokenScreen />)).not.toThrow();
  });
});
