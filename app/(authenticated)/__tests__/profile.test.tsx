import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { render } from '@/test-utils/render';

// Mock the profile hooks — the profile screen composes them; testing the composition
// in isolation from the network + query cache is the point.
jest.mock('@/lib/hooks/useProfile', () => ({
  useProfile: jest.fn(() => ({
    data: { id: 'u1', display_name: 'Alice', avatar_url: null },
    isPending: false,
  })),
}));
jest.mock('@/lib/hooks/useUpdateProfile', () => ({
  useUpdateProfile: jest.fn(() => ({
    mutateAsync: jest.fn().mockResolvedValue({}),
    isPending: false,
  })),
}));

jest.mock('@/lib/auth', () => ({
  signOut: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('@/lib/supabase', () => ({
  supabase: {
    storage: {
      from: jest.fn(() => ({
        upload: jest.fn().mockResolvedValue({ error: null }),
        getPublicUrl: jest.fn(() => ({ data: { publicUrl: 'https://cdn/x.jpg' } })),
      })),
    },
  },
}));

jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: jest.fn(),
}));

// eslint-disable-next-line import/first
import Profile from '@/app/(authenticated)/profile';
// eslint-disable-next-line import/first
import { useUpdateProfile } from '@/lib/hooks/useUpdateProfile';
// eslint-disable-next-line import/first
import { signOut } from '@/lib/auth';

describe('Profile screen (AUTH-05, UI-SPEC lines 232-241)', () => {
  it('renders UI-SPEC-verbatim title, labels, and CTAs', () => {
    const { getByText } = render(<Profile />);
    expect(getByText('Profile')).toBeTruthy();
    expect(getByText('Display name')).toBeTruthy();
    expect(getByText('Change avatar')).toBeTruthy();
    expect(getByText('Save changes')).toBeTruthy();
    expect(getByText('Sign out')).toBeTruthy();
  });

  it('pre-fills display_name from useProfile()', async () => {
    const { findByDisplayValue } = render(<Profile />);
    await findByDisplayValue('Alice');
  });

  it('calls useUpdateProfile().mutateAsync with new display_name on Save', async () => {
    const mutateAsync = jest.fn().mockResolvedValue({});
    (useUpdateProfile as jest.Mock).mockReturnValue({ mutateAsync, isPending: false });
    const { getByDisplayValue, getByTestId, findByDisplayValue } = render(<Profile />);
    // Wait for the profile-derived initial value to hydrate the input.
    await findByDisplayValue('Alice');
    // Change the input value via the RNTextInput inside our custom TextInput primitive.
    fireEvent.changeText(getByDisplayValue('Alice'), 'Alice B.');
    fireEvent.press(getByTestId('profile-save'));
    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({ display_name: 'Alice B.' }),
    );
  });

  it('opens sign-out confirmation modal with UI-SPEC-verbatim title', async () => {
    const { getByTestId, findByText } = render(<Profile />);
    fireEvent.press(getByTestId('profile-sign-out'));
    await findByText('Sign out of ChatterBucks?');
  });

  it('calls signOut on modal confirm', async () => {
    const { getByTestId } = render(<Profile />);
    fireEvent.press(getByTestId('profile-sign-out'));
    const confirmButton = await waitFor(() =>
      getByTestId('profile-sign-out-modal-primary'),
    );
    fireEvent.press(confirmButton);
    await waitFor(() => expect(signOut).toHaveBeenCalled());
  });
});
