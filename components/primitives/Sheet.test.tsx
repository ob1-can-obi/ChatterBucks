import React from 'react';
import { Text } from 'react-native';
import { fireEvent } from '@testing-library/react-native';
import { render, screen } from '@/test-utils/render';
import { Sheet } from './Sheet';

describe('Sheet (bottom-anchored panel)', () => {
  it('renders nothing when visible=false', () => {
    render(
      <Sheet visible={false} title="Invite" onDismiss={jest.fn()}>
        <Text>content</Text>
      </Sheet>,
    );
    expect(screen.queryByText('Invite')).toBeNull();
  });

  it('renders title + children when visible=true', () => {
    render(
      <Sheet visible title="Invite to Trip to Japan" onDismiss={jest.fn()}>
        <Text>Copy link</Text>
      </Sheet>,
    );
    expect(screen.getByText('Invite to Trip to Japan')).toBeVisible();
    expect(screen.getByText('Copy link')).toBeVisible();
  });

  it('tapping backdrop fires onDismiss (Sheet is non-destructive)', () => {
    const onDismiss = jest.fn();
    render(
      <Sheet visible title="T" onDismiss={onDismiss} testID="sheet">
        <Text>c</Text>
      </Sheet>,
    );
    fireEvent.press(screen.getByTestId('sheet-backdrop'));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
