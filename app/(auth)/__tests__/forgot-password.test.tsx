import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import { render } from '@/test-utils/render';

jest.mock('@/lib/auth', () => ({
  requestPasswordReset: jest.fn(),
}));

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), replace: jest.fn(), push: jest.fn() },
  useLocalSearchParams: () => ({}),
}));

// eslint-disable-next-line import/first
import ForgotPassword from '@/app/(auth)/forgot-password';
// eslint-disable-next-line import/first
import { requestPasswordReset } from '@/lib/auth';

describe('ForgotPassword screen (UI-SPEC lines 120-123)', () => {
  afterEach(() => {
    (requestPasswordReset as jest.Mock).mockReset();
  });

  it('renders UI-SPEC-verbatim title, body, and CTA', () => {
    const { getByText } = render(<ForgotPassword />);
    expect(getByText('Reset your password')).toBeTruthy();
    expect(getByText("We'll email you a link to set a new password.")).toBeTruthy();
    expect(getByText('Send reset link')).toBeTruthy();
  });

  it('shows toast with verbatim success copy on submit (anti-enumeration — same message always)', async () => {
    (requestPasswordReset as jest.Mock).mockResolvedValue(undefined);
    const { getByTestId, findByText } = render(<ForgotPassword />);
    fireEvent.changeText(getByTestId('forgot-password-email'), 'anyone@test.local');
    fireEvent.press(getByTestId('forgot-password-submit'));
    await findByText('Check your email — we sent you a reset link.');
    expect(requestPasswordReset).toHaveBeenCalledWith('anyone@test.local');
  });

  it('blocks submit on invalid email', () => {
    const { getByTestId, getByText } = render(<ForgotPassword />);
    fireEvent.changeText(getByTestId('forgot-password-email'), 'not-an-email');
    fireEvent.press(getByTestId('forgot-password-submit'));
    expect(getByText('Enter a valid email address.')).toBeTruthy();
    expect(requestPasswordReset).not.toHaveBeenCalled();
  });

  it('shows rate-limit copy on 429 response (surfaces distinct from success toast and network fallback)', async () => {
    (requestPasswordReset as jest.Mock).mockRejectedValue({
      status: 429,
      message: 'Too Many Requests',
    });
    const { getByTestId, findByTestId, queryByTestId } = render(<ForgotPassword />);
    fireEvent.changeText(getByTestId('forgot-password-email'), 'anyone@test.local');
    fireEvent.press(getByTestId('forgot-password-submit'));
    const err = await findByTestId('forgot-password-submit-error');
    expect(err).toHaveTextContent('Too many attempts. Try again in a bit.');
    // Anti-enumeration success toast MUST NOT fire on 429 — user needs to know to wait.
    expect(queryByTestId('forgot-password-toast')).toBeNull();
  });
});
