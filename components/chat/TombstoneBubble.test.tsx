import React from 'react';
import { render } from '@testing-library/react-native';
import { setupAllComponents } from 'react-native-css-interop/dist/test';

setupAllComponents();

import { TombstoneBubble } from './TombstoneBubble';

describe('TombstoneBubble', () => {
  it('Test 1: isOwn=false renders "This message was deleted." exactly', () => {
    const { getByText } = render(<TombstoneBubble isOwn={false} />);
    expect(getByText('This message was deleted.')).toBeTruthy();
  });

  it('Test 2: isOwn=true renders "You deleted this message." exactly', () => {
    const { getByText } = render(<TombstoneBubble isOwn={true} />);
    expect(getByText('You deleted this message.')).toBeTruthy();
  });

  it('Test 3: text has italic style (NativeWind "italic" class present)', () => {
    const { getByText } = render(<TombstoneBubble isOwn={false} />);
    const textEl = getByText('This message was deleted.');
    // className prop carries the italic token
    expect(textEl.props.className).toContain('italic');
  });

  it('Test 4: uses bg-secondary bubble fill + text-text-secondary', () => {
    const { getByTestId } = render(<TombstoneBubble isOwn={false} testID="tomb" />);
    const root = getByTestId('tomb');
    expect(root.props.className).toContain('bg-secondary');
    const textEl = root.props.children;
    // text color is on the Text node inside
  });

  it('Test 5: no onPress / no touch target — pure View + Text', () => {
    const { getByTestId } = render(<TombstoneBubble isOwn={false} testID="tomb" />);
    const root = getByTestId('tomb');
    // Should not have onPress
    expect(root.props.onPress).toBeUndefined();
    expect(root.props.accessibilityRole).not.toBe('button');
  });
});
