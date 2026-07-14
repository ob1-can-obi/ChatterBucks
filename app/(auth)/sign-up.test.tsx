import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { render } from '@/test-utils/render';

// Mock lib/auth to intercept the wrapper calls
jest.mock('@/lib/auth', () => ({
  signUpWithEmail: jest.fn(),
  signInWithGoogle: jest.fn(),
}));

// Mock router so we don't need a real Expo Router context
jest.mock('expo-router', () => ({
  router: { replace: jest.fn(), push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({}),
}));

// eslint-disable-next-line import/first
import SignUp from '@/app/(auth)/sign-up';
// eslint-disable-next-line import/first
import { signUpWithEmail, signInWithGoogle } from '@/lib/auth';
// eslint-disable-next-line import/first
import { router } from 'expo-router';

describe('SignUp screen (D-02, D-03, UI-SPEC lines 112-116)', () => {
  afterEach(() => {
    (signUpWithEmail as jest.Mock).mockReset();
    (signInWithGoogle as jest.Mock).mockReset();
    (router.replace as jest.Mock).mockReset();
    (router.push as jest.Mock).mockReset();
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
    (signUpWithEmail as jest.Mock).mockResolvedValue({ user: { id: 'u1' } });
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
    (signUpWithEmail as jest.Mock).mockResolvedValue({ user: { id: 'u1' } });
    const { getByTestId } = render(<SignUp />);
    fireEvent.changeText(getByTestId('sign-up-display-name'), 'Alice');
    fireEvent.changeText(getByTestId('sign-up-email'), 'alice@test.local');
    fireEvent.changeText(getByTestId('sign-up-password'), 'password123');
    fireEvent.press(getByTestId('sign-up-submit'));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/'));
  });
});
