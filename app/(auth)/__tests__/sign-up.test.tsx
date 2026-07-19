/* eslint-disable import/first -- jest.mock blocks must precede screen import */
import React from 'react';
import { fireEvent, waitFor, act } from '@testing-library/react-native';
import { render } from '@/test-utils/render';

// Mock lib/auth to intercept the wrapper calls
jest.mock('@/lib/auth', () => ({
  signUpWithEmail: jest.fn(),
  signInWithGoogle: jest.fn(),
}));

// Mock router so we don't need a real Expo Router context. `useLocalSearchParams`
// is a jest.fn so per-test overrides can inject `claimToken`/`displayName` params
// exercised by the D-13 sign-up-from-claim-link handoff (Divergence IV).
const mockUseLocalSearchParams = jest.fn(() => ({}) as Record<string, string>);
jest.mock('expo-router', () => ({
  router: { replace: jest.fn(), push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => mockUseLocalSearchParams(),
}));

// Mock the useClaimPlaceholder mutation hook — Divergence IV wires this after
// successful sign-up when a claimToken query param is present.
jest.mock('@/lib/hooks/useClaimPlaceholder', () => ({
  useClaimPlaceholder: jest.fn(),
}));

// Mock authStore so tests can drive session-transition behavior.
jest.mock('@/lib/stores/authStore', () => ({
  useAuthStore: jest.fn(),
}));

import SignUp from '@/app/(auth)/sign-up';
import { signUpWithEmail, signInWithGoogle } from '@/lib/auth';
import { router } from 'expo-router';
import { useClaimPlaceholder } from '@/lib/hooks/useClaimPlaceholder';
import { useAuthStore } from '@/lib/stores/authStore';

const mockedUseClaimPlaceholder = useClaimPlaceholder as jest.MockedFunction<typeof useClaimPlaceholder>;
const mockedUseAuthStore = useAuthStore as unknown as jest.Mock;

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

describe('SignUp screen (D-02, D-03, UI-SPEC lines 112-116)', () => {
  beforeEach(() => {
    mockUseLocalSearchParams.mockReturnValue({});
    // Default: session null (post-sign-up hook doesn't yet see a session)
    mockedUseAuthStore.mockImplementation((selector: (s: { session: unknown }) => unknown) =>
      selector({ session: null }),
    );
    mockedUseClaimPlaceholder.mockReturnValue(makeMutation());
  });

  afterEach(() => {
    (signUpWithEmail as jest.Mock).mockReset();
    (signInWithGoogle as jest.Mock).mockReset();
    (router.replace as jest.Mock).mockReset();
    (router.push as jest.Mock).mockReset();
    mockUseLocalSearchParams.mockReset();
    mockedUseClaimPlaceholder.mockReset();
    mockedUseAuthStore.mockReset();
  });

  it('renders the exact UI-SPEC title', () => {
    const { getByText } = render(<SignUp />);
    expect(getByText('Create your account')).toBeTruthy();
  });

  it('renders all three fields with UI-SPEC-verbatim labels in D-02 order', () => {
    const { getByText } = render(<SignUp />);
    expect(getByText('Display name')).toBeTruthy();
    expect(getByText('Email')).toBeTruthy();
    expect(getByText('Password')).toBeTruthy();
  });

  it('renders primary CTA "Sign up" and secondary "Or continue with Google" (D-03)', () => {
    const { getByTestId } = render(<SignUp />);
    const submit = getByTestId('sign-up-submit');
    const google = getByTestId('sign-up-google');
    expect(submit).toBeTruthy();
    expect(google).toBeTruthy();
    // UI-SPEC line 116 verbatim
    expect(google).toHaveTextContent('Or continue with Google');
    expect(submit).toHaveTextContent('Sign up');
  });

  it('blocks submit and shows field error on missing display_name', async () => {
    const { getByTestId, findByText } = render(<SignUp />);
    fireEvent.changeText(getByTestId('sign-up-email'), 'a@b.co');
    fireEvent.changeText(getByTestId('sign-up-password'), 'password123');
    fireEvent.press(getByTestId('sign-up-submit'));
    await findByText('Display name is required.');
    expect(signUpWithEmail).not.toHaveBeenCalled();
  });

  it('calls signUpWithEmail(email, password, displayName) on valid submit', async () => {
    (signUpWithEmail as jest.Mock).mockResolvedValue({ user: { id: 'u1' }, session: { access_token: 'stub' } });
    const { getByTestId } = render(<SignUp />);
    fireEvent.changeText(getByTestId('sign-up-display-name'), 'Alice');
    fireEvent.changeText(getByTestId('sign-up-email'), 'alice@test.local');
    fireEvent.changeText(getByTestId('sign-up-password'), 'password123');
    fireEvent.press(getByTestId('sign-up-submit'));
    await waitFor(() =>
      expect(signUpWithEmail).toHaveBeenCalledWith('alice@test.local', 'password123', 'Alice'),
    );
  });

  it('shows UI-SPEC line 247 copy on already-registered error', async () => {
    (signUpWithEmail as jest.Mock).mockRejectedValue({
      status: 422,
      message: 'User already registered',
    });
    const { getByTestId, findByTestId } = render(<SignUp />);
    fireEvent.changeText(getByTestId('sign-up-display-name'), 'Alice');
    fireEvent.changeText(getByTestId('sign-up-email'), 'alice@test.local');
    fireEvent.changeText(getByTestId('sign-up-password'), 'password123');
    fireEvent.press(getByTestId('sign-up-submit'));
    const err = await findByTestId('sign-up-submit-error');
    expect(err).toHaveTextContent('That email is already registered. Sign in instead?');
  });

  it('calls signInWithGoogle when Google button pressed', async () => {
    (signInWithGoogle as jest.Mock).mockResolvedValue({ url: 'https://accounts.google.com/...' });
    const { getByTestId } = render(<SignUp />);
    fireEvent.press(getByTestId('sign-up-google'));
    await waitFor(() => expect(signInWithGoogle).toHaveBeenCalled());
  });

  it('redirects to / on successful signup (D-01 post-signup landing)', async () => {
    (signUpWithEmail as jest.Mock).mockResolvedValue({ user: { id: 'u1' }, session: { access_token: 'stub' } });
    const { getByTestId } = render(<SignUp />);
    fireEvent.changeText(getByTestId('sign-up-display-name'), 'Alice');
    fireEvent.changeText(getByTestId('sign-up-email'), 'alice@test.local');
    fireEvent.changeText(getByTestId('sign-up-password'), 'password123');
    fireEvent.press(getByTestId('sign-up-submit'));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/'));
  });

  it('routes to sign-in with a Toast when Supabase returns session=null (email confirmation required)', async () => {
    (signUpWithEmail as jest.Mock).mockResolvedValue({ user: { id: 'u1' }, session: null });
    const { getByTestId, findByText } = render(<SignUp />);
    fireEvent.changeText(getByTestId('sign-up-display-name'), 'Alice');
    fireEvent.changeText(getByTestId('sign-up-email'), 'alice@test.local');
    fireEvent.changeText(getByTestId('sign-up-password'), 'password123');
    fireEvent.press(getByTestId('sign-up-submit'));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/(auth)/sign-in'));
    expect(router.replace).not.toHaveBeenCalledWith('/');
    // Toast surfaces the canonical UI-SPEC-styled copy so the user knows what to do next.
    await findByText('Check your email — we sent you a confirmation link, then sign in.');
  });

  // ============================================================================
  // Divergence IV — Sign-up query-param handoff for claim-signup flow (D-13)
  // /claim/[token] routes signed-out users here with claimToken + displayName;
  // after successful signup the auto-claim mutation must fire and route to the
  // claimed group. Failed claims fall through to / with a toast.
  // ============================================================================

  it('pre-fills displayName from query param (D-07 visionary user callout)', () => {
    mockUseLocalSearchParams.mockReturnValue({
      claimToken: 'claimTok0123456789ABCDEFabcdefGH',
      displayName: 'Bob',
    });
    const { getByTestId } = render(<SignUp />);
    // testID="sign-up-display-name" is on the TextInput primitive's outer View wrapper;
    // the inner RNTextInput carries the actual `value` prop under its own child testID.
    const wrapper = getByTestId('sign-up-display-name');
    // Traverse to the RNTextInput inside — it's the only descendant with a `value` prop.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const findValue = (node: any): string | undefined => {
      if (node == null) return undefined;
      if (node.props && typeof node.props.value === 'string') return node.props.value;
      const kids = node.children ?? node.props?.children;
      const arr = Array.isArray(kids) ? kids : kids ? [kids] : [];
      for (const c of arr) {
        const v = findValue(c);
        if (v !== undefined) return v;
      }
      return undefined;
    };
    expect(findValue(wrapper)).toBe('Bob');
  });

  it('auto-invokes useClaimPlaceholder after successful sign-up when claimToken is present', async () => {
    const claimMutate = jest.fn();
    mockedUseClaimPlaceholder.mockReturnValue(makeMutation({ mutate: claimMutate }));
    mockUseLocalSearchParams.mockReturnValue({
      claimToken: 'claimTok0123456789ABCDEFabcdefGH',
      displayName: 'Bob',
    });
    // Session flips from null → present after sign-up; drive that via a
    // sequential mock that returns null on first read and a session on later
    // reads (simulating the auth-state listener firing post-signup).
    let session: { user: { id: string } } | null = null;
    mockedUseAuthStore.mockImplementation((selector: (s: { session: unknown }) => unknown) =>
      selector({ session }),
    );
    (signUpWithEmail as jest.Mock).mockImplementation(async () => {
      session = { user: { id: 'u1' } };
      return { user: { id: 'u1' }, session: { access_token: 'stub' } };
    });

    const { getByTestId, rerender } = render(<SignUp />);
    fireEvent.changeText(getByTestId('sign-up-email'), 'bob@test.local');
    fireEvent.changeText(getByTestId('sign-up-password'), 'password123');
    await act(async () => {
      fireEvent.press(getByTestId('sign-up-submit'));
    });
    // Force re-render so the session-transition effect sees the new session value.
    rerender(<SignUp />);
    await waitFor(() => {
      expect(claimMutate).toHaveBeenCalledWith(
        'claimTok0123456789ABCDEFabcdefGH',
        expect.anything(),
      );
    });
  });

  it('navigates to /groups/{id}/chat on successful auto-claim', async () => {
    // Mock: mutate() calls opts.onSuccess with the returned group_id
    const claimMutate = jest.fn((_token: string, opts: { onSuccess: (groupId: string) => void }) => {
      opts.onSuccess('g-42');
    });
    mockedUseClaimPlaceholder.mockReturnValue(makeMutation({ mutate: claimMutate }));
    mockUseLocalSearchParams.mockReturnValue({
      claimToken: 'claimTok0123456789ABCDEFabcdefGH',
      displayName: 'Bob',
    });
    let session: { user: { id: string } } | null = null;
    mockedUseAuthStore.mockImplementation((selector: (s: { session: unknown }) => unknown) =>
      selector({ session }),
    );
    (signUpWithEmail as jest.Mock).mockImplementation(async () => {
      session = { user: { id: 'u1' } };
      return { user: { id: 'u1' }, session: { access_token: 'stub' } };
    });

    const { getByTestId, rerender } = render(<SignUp />);
    fireEvent.changeText(getByTestId('sign-up-email'), 'bob@test.local');
    fireEvent.changeText(getByTestId('sign-up-password'), 'password123');
    await act(async () => {
      fireEvent.press(getByTestId('sign-up-submit'));
    });
    rerender(<SignUp />);
    await waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith('/groups/g-42/chat');
    });
    // MUST NOT have also navigated to '/' — auto-claim replaces the D-01 landing.
    expect(router.replace).not.toHaveBeenCalledWith('/');
  });

  it('shows toast and navigates to / on failed auto-claim (D-15 wrong-hands scenario)', async () => {
    const claimMutate = jest.fn(
      (
        _token: string,
        opts: { onError: (err: Error) => void },
      ) => {
        opts.onError(new Error('Link is invalid or already claimed'));
      },
    );
    mockedUseClaimPlaceholder.mockReturnValue(makeMutation({ mutate: claimMutate }));
    mockUseLocalSearchParams.mockReturnValue({
      claimToken: 'claimTok0123456789ABCDEFabcdefGH',
      displayName: 'Bob',
    });
    let session: { user: { id: string } } | null = null;
    mockedUseAuthStore.mockImplementation((selector: (s: { session: unknown }) => unknown) =>
      selector({ session }),
    );
    (signUpWithEmail as jest.Mock).mockImplementation(async () => {
      session = { user: { id: 'u1' } };
      return { user: { id: 'u1' }, session: { access_token: 'stub' } };
    });

    const { getByTestId, rerender, findByTestId } = render(<SignUp />);
    fireEvent.changeText(getByTestId('sign-up-email'), 'bob@test.local');
    fireEvent.changeText(getByTestId('sign-up-password'), 'password123');
    await act(async () => {
      fireEvent.press(getByTestId('sign-up-submit'));
    });
    rerender(<SignUp />);
    // Toast surfaces the error message verbatim
    const toast = await findByTestId('sign-up-claim-toast');
    expect(toast).toHaveTextContent('Link is invalid or already claimed');
    // And falls through to / so the user isn't stranded
    await waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith('/');
    });
  });

  it('does NOT invoke useClaimPlaceholder if claimToken query param is missing (normal sign-up path)', async () => {
    const claimMutate = jest.fn();
    mockedUseClaimPlaceholder.mockReturnValue(makeMutation({ mutate: claimMutate }));
    // No claimToken in query params — plain sign-up flow
    mockUseLocalSearchParams.mockReturnValue({});
    let session: { user: { id: string } } | null = null;
    mockedUseAuthStore.mockImplementation((selector: (s: { session: unknown }) => unknown) =>
      selector({ session }),
    );
    (signUpWithEmail as jest.Mock).mockImplementation(async () => {
      session = { user: { id: 'u1' } };
      return { user: { id: 'u1' }, session: { access_token: 'stub' } };
    });

    const { getByTestId, rerender } = render(<SignUp />);
    fireEvent.changeText(getByTestId('sign-up-display-name'), 'Alice');
    fireEvent.changeText(getByTestId('sign-up-email'), 'alice@test.local');
    fireEvent.changeText(getByTestId('sign-up-password'), 'password123');
    await act(async () => {
      fireEvent.press(getByTestId('sign-up-submit'));
    });
    rerender(<SignUp />);
    // Normal D-01 landing
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/'));
    // Auto-claim MUST NOT fire
    expect(claimMutate).not.toHaveBeenCalled();
  });

  it('shows info toast + redirects to sign-in with claimToken when session=null and claimToken present (P1-02)', async () => {
    (signUpWithEmail as jest.Mock).mockResolvedValue({ user: { id: 'u1' }, session: null });
    mockUseLocalSearchParams.mockReturnValue({ claimToken: 'test-token' });
    const { getByTestId, findByText } = render(<SignUp />);
    fireEvent.changeText(getByTestId('sign-up-display-name'), 'Alice');
    fireEvent.changeText(getByTestId('sign-up-email'), 'alice@test.local');
    fireEvent.changeText(getByTestId('sign-up-password'), 'password123');
    fireEvent.press(getByTestId('sign-up-submit'));
    // Toast must appear with the existing verbatim copy.
    await findByText('Check your email — we sent you a confirmation link, then sign in.');
    // Redirect must use the params-object form with pathname + claimToken param.
    await waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith(
        expect.objectContaining({
          pathname: '/(auth)/sign-in',
          params: expect.objectContaining({ claimToken: 'test-token' }),
        }),
      );
    });
  });

  it('shows rate-limit copy on 429 response (rate-limit precedence over already-registered)', async () => {
    (signUpWithEmail as jest.Mock).mockRejectedValue({
      status: 429,
      message: 'Too Many Requests',
    });
    const { getByTestId, findByTestId } = render(<SignUp />);
    fireEvent.changeText(getByTestId('sign-up-display-name'), 'Alice');
    fireEvent.changeText(getByTestId('sign-up-email'), 'alice@test.local');
    fireEvent.changeText(getByTestId('sign-up-password'), 'password123');
    fireEvent.press(getByTestId('sign-up-submit'));
    const err = await findByTestId('sign-up-submit-error');
    expect(err).toHaveTextContent('Too many attempts. Try again in a bit.');
  });
});
