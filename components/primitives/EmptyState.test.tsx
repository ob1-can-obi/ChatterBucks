import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import { render, screen } from '@/test-utils/render';
import { EmptyState } from './EmptyState';

describe('EmptyState', () => {
  it('renders heading + body', () => {
    render(
      <EmptyState
        heading="No groups yet"
        body="Create your first group to start splitting expenses with friends."
      />,
    );
    expect(screen.getByText('No groups yet')).toBeVisible();
    expect(
      screen.getByText('Create your first group to start splitting expenses with friends.'),
    ).toBeVisible();
  });

  it('renders primaryCTA and fires onPress', () => {
    const onPress = jest.fn();
    render(
      <EmptyState heading="H" body="B" primaryCTA={{ label: 'Create a group', onPress }} />,
    );
    fireEvent.press(screen.getByText('Create a group'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('renders secondaryLink and fires onPress', () => {
    const onPress = jest.fn();
    render(
      <EmptyState
        heading="H"
        body="B"
        primaryCTA={{ label: 'A', onPress: jest.fn() }}
        secondaryLink={{ label: 'Add someone by name', onPress }}
      />,
    );
    fireEvent.press(screen.getByText('Add someone by name'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('heading uses text-display size class (UI-SPEC.md line 63)', () => {
    render(<EmptyState heading="H" body="B" />);
    expect(String(screen.getByText('H').props.className ?? '')).toMatch(/text-display/);
  });
});
