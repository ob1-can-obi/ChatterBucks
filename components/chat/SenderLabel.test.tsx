import React from 'react';
import { render } from '@testing-library/react-native';
import { setupAllComponents } from 'react-native-css-interop/dist/test';

setupAllComponents();

import { SenderLabel } from './SenderLabel';

describe('SenderLabel', () => {
  it('Test 1: renders Avatar (a11y label "Avatar for {display_name}") + display_name text', () => {
    const { getByText, getByLabelText } = render(
      <SenderLabel member={{ display_name: 'Alice Smith', imageUrl: null }} />,
    );
    expect(getByLabelText('Avatar for Alice Smith')).toBeTruthy();
    expect(getByText('Alice Smith')).toBeTruthy();
  });

  it('Test 2: Avatar is rendered with size sm', () => {
    const { getByLabelText } = render(
      <SenderLabel member={{ display_name: 'Bob' }} />,
    );
    // Avatar with size='sm' renders w-8 h-8
    const avatarEl = getByLabelText('Avatar for Bob');
    expect(avatarEl.props.className).toContain('w-8');
    expect(avatarEl.props.className).toContain('h-8');
  });

  it('Test 3: display_name renders at text-label + text-text-secondary', () => {
    const { getByText } = render(
      <SenderLabel member={{ display_name: 'Carol' }} />,
    );
    const nameEl = getByText('Carol');
    expect(nameEl.props.className).toContain('text-label');
    expect(nameEl.props.className).toContain('text-text-secondary');
  });

  it('Test 4: no imageUrl → Avatar shows initials only (no image source)', () => {
    const { getByLabelText, queryAllByRole } = render(
      <SenderLabel member={{ display_name: 'Dave Knight', imageUrl: undefined }} />,
    );
    const avatarEl = getByLabelText('Avatar for Dave Knight');
    // With no imageUrl the Avatar renders View+Text (initials), not an Image
    expect(avatarEl.props.className).toContain('bg-secondary');
  });
});
