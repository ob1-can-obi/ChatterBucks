import React from 'react';
import { render } from '@/test-utils/render';
import { useAuthStore } from '@/lib/stores/authStore';
import { useUIStore } from '@/lib/stores/uiStore';

// Mock supabase — layout calls supabase.auth.resend when "Resend link" tapped
jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      resend: jest.fn().mockResolvedValue({ error: null }),
    },
  },
}));

// Mock expo-router — layout uses Redirect + Slot
jest.mock('expo-router', () => ({
  Redirect: ({ href }: { href: string }) => {
    const React = jest.requireActual('react');
    const { View } = jest.requireActual('react-native');
    return React.createElement(View, { testID: `redirect-${href}` });
  },
  Slot: () => {
    const React = jest.requireActual('react');
    const { View } = jest.requireActual('react-native');
    return React.createElement(View, { testID: 'slot' });
  },
}));

// eslint-disable-next-line import/first
import AuthenticatedLayout from '@/app/(authenticated)/_layout';

describe('AuthenticatedLayout (D-04 verify banner, auth guard)', () => {
  beforeEach(() => {
    useAuthStore.setState({
      session: null,
      user: null,
      verifiedFlag: false,
      hasHydrated: false,
    });
    useUIStore.setState({ verifyBannerDismissed: false });
  });

  it('renders nothing pre-hydration (no flash)', () => {
    const { getByTestId } = render(<AuthenticatedLayout />);
    expect(getByTestId('authenticated-hydrating')).toBeTruthy();
  });

  it('redirects to /sign-in when hydrated but no session', () => {
    useAuthStore.setState({ hasHydrated: true, session: null, user: null });
    const { getByTestId } = render(<AuthenticatedLayout />);
    expect(getByTestId('redirect-/(auth)/sign-in')).toBeTruthy();
  });

  it('shows D-04 verify banner with verbatim UI-SPEC line 127 copy when unverified', async () => {
    useAuthStore.setState({
      session: {
        access_token: 'x',
        user: { id: 'u1', email: 'a@b.co', email_confirmed_at: null },
      } as never,
      user: { id: 'u1', email: 'a@b.co', email_confirmed_at: null } as never,
      hasHydrated: true,
    });
    const { findByTestId, findByText } = render(<AuthenticatedLayout />);
    await findByTestId('verify-email-banner');
    await findByText(/Verify your email to keep your account signed in.*Resend link/);
  });

  it('does NOT show verify banner when email is confirmed', () => {
    useAuthStore.setState({
      session: {
        access_token: 'x',
        user: {
          id: 'u1',
          email: 'a@b.co',
          email_confirmed_at: '2026-07-14T00:00:00Z',
        },
      } as never,
      user: {
        id: 'u1',
        email: 'a@b.co',
        email_confirmed_at: '2026-07-14T00:00:00Z',
      } as never,
      hasHydrated: true,
    });
    const { queryByTestId } = render(<AuthenticatedLayout />);
    expect(queryByTestId('verify-email-banner')).toBeNull();
  });

  it('does NOT show verify banner when previously dismissed this session', () => {
    useAuthStore.setState({
      session: {
        access_token: 'x',
        user: { id: 'u1', email: 'a@b.co', email_confirmed_at: null },
      } as never,
      user: { id: 'u1', email: 'a@b.co', email_confirmed_at: null } as never,
      hasHydrated: true,
    });
    useUIStore.setState({ verifyBannerDismissed: true });
    const { queryByTestId } = render(<AuthenticatedLayout />);
    expect(queryByTestId('verify-email-banner')).toBeNull();
  });
});
