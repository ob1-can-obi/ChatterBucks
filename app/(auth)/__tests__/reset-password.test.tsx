import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { render } from '@/test-utils/render';

// Mock supabase — control getSession return value per test
jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: jest.fn(),
    },
  },
}));

jest.mock('@/lib/auth', () => ({
  updatePassword: jest.fn(),
}));

jest.mock('expo-router', () => ({
  router: { replace: jest.fn(), push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({}),
}));

// eslint-disable-next-line import/first
import ResetPassword from '@/app/(auth)/reset-password';
// eslint-disable-next-line import/first
import { supabase } from '@/lib/supabase';
// eslint-disable-next-line import/first
import { updatePassword } from '@/lib/auth';
// eslint-disable-next-line import/first
import { router } from 'expo-router';

describe('ResetPassword screen (D-06, Pitfall 7, UI-SPEC lines 124-126 + 251)', () => {
  afterEach(() => {
    (supabase.auth.getSession as jest.Mock).mockReset();
    (updatePassword as jest.Mock).mockReset();
    (router.replace as jest.Mock).mockReset();
  });

  it('renders expired-link state with verbatim UI-SPEC line 251 copy when no session', async () => {
    (supabase.auth.getSession as jest.Mock).mockResolvedValue({ data: { session: null } });
    const { findByTestId, getByText } = render(<ResetPassword />);
    await findByTestId('reset-password-expired');
    expect(getByText('This reset link has expired. Request a new one.')).toBeTruthy();
    expect(getByText('Request new link')).toBeTruthy();
  });

  it('renders new-password form when session exists', async () => {
    (supabase.auth.getSession as jest.Mock).mockResolvedValue({
      data: { session: { access_token: 'x', user: { id: 'u1' } } },
    });
    const { findByTestId, getByText } = render(<ResetPassword />);
    await findByTestId('reset-password-submit');
    expect(getByText('Save password')).toBeTruthy();
  });

  it('calls updatePassword and silently redirects to / on success (D-06, no toast per UI-SPEC line 339)', async () => {
    (supabase.auth.getSession as jest.Mock).mockResolvedValue({
      data: { session: { access_token: 'x', user: { id: 'u1' } } },
    });
    (updatePassword as jest.Mock).mockResolvedValue(undefined);
    const { findByTestId } = render(<ResetPassword />);
    const input = await findByTestId('reset-password-input');
    fireEvent.changeText(input, 'newpassword123');
    fireEvent.press(await findByTestId('reset-password-submit'));
    await waitFor(() => expect(updatePassword).toHaveBeenCalledWith('newpassword123'));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/'));
  });

  it('blocks submit on password shorter than 8 chars', async () => {
    (supabase.auth.getSession as jest.Mock).mockResolvedValue({
      data: { session: { access_token: 'x', user: { id: 'u1' } } },
    });
    const { findByTestId, findByText } = render(<ResetPassword />);
    const input = await findByTestId('reset-password-input');
    fireEvent.changeText(input, 'short');
    fireEvent.press(await findByTestId('reset-password-submit'));
    await findByText('Password needs at least 8 characters.');
    expect(updatePassword).not.toHaveBeenCalled();
  });

  it('shows rate-limit copy on 429 response', async () => {
    (supabase.auth.getSession as jest.Mock).mockResolvedValue({
      data: { session: { access_token: 'x', user: { id: 'u1' } } },
    });
    (updatePassword as jest.Mock).mockRejectedValue({
      status: 429,
      message: 'Too Many Requests',
    });
    const { findByTestId } = render(<ResetPassword />);
    const input = await findByTestId('reset-password-input');
    fireEvent.changeText(input, 'newpassword123');
    fireEvent.press(await findByTestId('reset-password-submit'));
    const err = await findByTestId('reset-password-submit-error');
    expect(err).toHaveTextContent('Too many attempts. Try again in a bit.');
  });
});
