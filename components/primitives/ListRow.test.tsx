import React from 'react';
import { Text, View } from 'react-native';
import { fireEvent } from '@testing-library/react-native';
import { render, screen } from '@/test-utils/render';
import { ListRow } from './ListRow';

describe('ListRow', () => {
  it('renders primary and secondary text', () => {
    render(<ListRow primary="Trip to Japan" secondary="4 members" />);
    expect(screen.getByText('Trip to Japan')).toBeVisible();
    expect(screen.getByText('4 members')).toBeVisible();
  });

  it('renders leading and trailing slots', () => {
    render(
      <ListRow
        primary="P"
        leadingSlot={<View testID="lead" />}
        trailingSlot={<View testID="trail" />}
      />,
    );
    expect(screen.getByTestId('lead')).toBeVisible();
    expect(screen.getByTestId('trail')).toBeVisible();
  });

  it('fires onPress and does NOT render expandedContent when expandable=false', () => {
    const onPress = jest.fn();
    render(
      <ListRow
        primary="P"
        onPress={onPress}
        expandable={false}
        expandedContent={<Text testID="actions">actions</Text>}
        testID="row"
      />,
    );
    fireEvent.press(screen.getByTestId('row'));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('actions')).toBeNull();
  });

  it('D-20 accordion: expandable row toggles expandedContent on repeated taps', () => {
    render(
      <ListRow
        primary="Bob (placeholder)"
        expandable
        expandedContent={<Text testID="actions">Copy Rename Delete</Text>}
        testID="row"
      />,
    );
    // Initially collapsed
    expect(screen.queryByTestId('actions')).toBeNull();
    // First tap → expanded
    fireEvent.press(screen.getByTestId('row'));
    expect(screen.queryByTestId('actions')).not.toBeNull();
    // Second tap → collapsed again
    fireEvent.press(screen.getByTestId('row'));
    expect(screen.queryByTestId('actions')).toBeNull();
  });

  it('interactive row has min-h-row class (56px per UI-SPEC.md line 50)', () => {
    render(<ListRow primary="P" onPress={jest.fn()} testID="row" />);
    expect(String(screen.getByTestId('row').props.className ?? '')).toMatch(/min-h-row/);
  });
});
