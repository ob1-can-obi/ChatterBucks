import React from 'react';
import { render, screen } from '@/test-utils/render';
import { TombstoneBubble } from './TombstoneBubble';

describe('TombstoneBubble', () => {
  it('Test 1: isOwn=false renders "This message was deleted." exactly', () => {
    render(<TombstoneBubble isOwn={false} />);
    expect(screen.getByText('This message was deleted.')).toBeTruthy();
  });

  it('Test 2: isOwn=true renders "You deleted this message." exactly', () => {
    render(<TombstoneBubble isOwn={true} />);
    expect(screen.getByText('You deleted this message.')).toBeTruthy();
  });

  it('Test 3: text has italic style (NativeWind "italic" class present)', () => {
    render(<TombstoneBubble isOwn={false} />);
    const textEl = screen.getByText('This message was deleted.');
    expect(String(textEl.props.className ?? '')).toContain('italic');
  });

  it('Test 4: uses bg-secondary bubble fill + text-text-secondary', () => {
    render(<TombstoneBubble isOwn={false} testID="tomb" />);
    const root = screen.getByTestId('tomb');
    expect(String(root.props.className ?? '')).toContain('bg-secondary');
    const textEl = screen.getByText('This message was deleted.');
    expect(String(textEl.props.className ?? '')).toContain('text-text-secondary');
  });

  it('Test 5: no onPress / no touch target — pure View + Text', () => {
    render(<TombstoneBubble isOwn={false} testID="tomb" />);
    const root = screen.getByTestId('tomb');
    // Should not have onPress — it's a plain View
    expect(root.props.onPress).toBeUndefined();
    expect(root.props.accessibilityRole).not.toBe('button');
  });
});
