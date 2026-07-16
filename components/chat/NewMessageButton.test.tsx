import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import { render, screen } from '@/test-utils/render';
import { NewMessageButton } from './NewMessageButton';

describe('NewMessageButton', () => {
  const defaultProps = {
    visible: true,
    onPress: jest.fn(),
    testID: 'new-message-btn',
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // Test 1: visible=false → renders null
  it('visible=false renders nothing', () => {
    render(<NewMessageButton {...defaultProps} visible={false} />);
    expect(screen.queryByText('New message ↓')).toBeNull();
  });

  // Test 2: visible=true → renders button with label 'New message ↓' (U+2193)
  it('visible=true renders button with "New message ↓" label', () => {
    render(<NewMessageButton {...defaultProps} />);
    // The ↓ character must be U+2193 DOWNWARDS ARROW
    expect(screen.getByText('New message ↓')).toBeTruthy();
  });

  // Test 3: Tap fires onPress
  it('tap fires onPress', () => {
    render(<NewMessageButton {...defaultProps} />);
    fireEvent.press(screen.getByTestId('new-message-btn-button'));
    expect(defaultProps.onPress).toHaveBeenCalled();
  });

  // Test 4: Position is absolute, bottom-lg self-center (floating layout)
  // Verified via source grep in acceptance criteria (layout not testable in Jest)
  it('root container has absolute positioning class in source', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require('fs');
    const source = fs.readFileSync(
      require.resolve('./NewMessageButton'),
      'utf8'
    );
    expect(source).toContain('absolute');
    expect(source).toContain('bottom-lg');
  });

  // Test 5: accessibilityLabel is 'Jump to newest messages'
  it('button accessibilityLabel is "Jump to newest messages"', () => {
    render(<NewMessageButton {...defaultProps} />);
    const btn = screen.getByTestId('new-message-btn-button');
    expect(btn.props.accessibilityLabel).toBe('Jump to newest messages');
  });
});
