import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { render } from '@/test-utils/render';

jest.mock('@/lib/auth', () => ({
  signInWithPassword: jest.fn(),
  signInWithGoogle: jest.fn(),
}));

jest.mock('expo-router', () => ({
  router: { replace: jest.fn(), push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({}),
}));

// eslint-disable-next-line import/first
import SignIn from '@/app/(auth)/sign-in';
// eslint-disable-next-line import/first
import { signInWithPassword, signInWithGoogle } from '@/lib/auth';
// eslint-disable-next-line import/first
import { router } from 'expo-router';

describe('SignIn screen (UI-SPEC lines 117-119)', () => {
  afterEach(() => {
    (signInWithPassword as jest.Mock).mockReset();
    (signInWithGoogle as jest.Mock).mockReset();
    (router.replace as jest.Mock).mockReset();
    (router.push as jest.Mock).mockReset();
  });

  it('renders the exact UI-SPEC title', () => {
    const { getByText } = render(<SignIn />);
    expect(getByText('Welcome back')).toBeTruthy();
  });

  it('has a Forgot password? link that routes to /forgot-password', () => {
    const { getByTestId } = render(<SignIn />);
    const link = getByTestId('sign-in-forgot');
    expect(link).toHaveTextContent('Forgot password?');
    fireEvent.press(link);
    expect(router.push).toHaveBeenCalledWith('/(auth)/forgot-password');
  });

  it('calls signInWithPassword on valid submit', async () => {
    (signInWithPassword as jest.Mock).mockResolvedValue({ user: { id: 'u1' } });
    const { getByTestId } = render(<SignIn />);
    fireEvent.changeText(getByTestId('sign-in-email'), 'a@b.co');
    fireEvent.changeText(getByTestId('sign-in-password'), 'anypw');
    fireEvent.press(getByTestId('sign-in-submit'));
    await waitFor(() => expect(signInWithPassword).toHaveBeenCalledWith('a@b.co', 'anypw'));
  });

  it('shows UI-SPEC line 249 copy on wrong-credentials error', async () => {
    (signInWithPassword as jest.Mock).mockRejectedValue({
      status: 400,
      message: 'Invalid login credentials',
    });
    const { getByTestId, findByTestId } = render(<SignIn />);
    fireEvent.changeText(getByTestId('sign-in-email'), 'a@b.co');
    fireEvent.changeText(getByTestId('sign-in-password'), 'wrong');
    fireEvent.press(getByTestId('sign-in-submit'));
    const err = await findByTestId('sign-in-submit-error');
    expect(err).toHaveTextContent(
      "Email or password doesn't match. Try again, or reset your password.",
    );
  });

  it('renders "Or continue with Google" symmetric with sign-up (D-03)', () => {
    const { getByTestId } = render(<SignIn />);
    expect(getByTestId('sign-in-google')).toHaveTextContent('Or continue with Google');
  });

  it('shows rate-limit copy on 429 response (rate-limit precedence over invalid-credentials)', async () => {
    (signInWithPassword as jest.Mock).mockRejectedValue({
      status: 429,
      message: 'Too Many Requests',
    });
    const { getByTestId, findByTestId } = render(<SignIn />);
    fireEvent.changeText(getByTestId('sign-in-email'), 'a@b.co');
    fireEvent.changeText(getByTestId('sign-in-password'), 'anypw');
    fireEvent.press(getByTestId('sign-in-submit'));
    const err = await findByTestId('sign-in-submit-error');
    expect(err).toHaveTextContent('Too many attempts. Try again in a bit.');
  });
});
