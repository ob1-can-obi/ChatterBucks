import React from 'react';
import { Text } from 'react-native';
import { render, screen, fireEvent } from '@/test-utils/render';
import { HeaderBar } from './HeaderBar';

describe('HeaderBar', () => {
  it('renders title with text-heading typography', () => {
    render(<HeaderBar title="Groups" />);
    const title = screen.getByText('Groups');
    expect(String(title.props.className ?? '')).toContain('text-heading');
  });

  it('renders a back button with accessibilityRole=button and accessibilityLabel=Go back when showBack=true', () => {
    const onBack = jest.fn();
    render(<HeaderBar showBack onBack={onBack} />);
    const backBtn = screen.getByLabelText('Go back');
    expect(backBtn.props.accessibilityRole).toBe('button');
  });

  it('invokes onBack exactly once when back button is pressed', () => {
    const onBack = jest.fn();
    render(<HeaderBar showBack onBack={onBack} />);
    fireEvent.press(screen.getByLabelText('Go back'));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('renders rightSlot content on the right', () => {
    render(<HeaderBar title="X" rightSlot={<Text testID="right-child">right</Text>} />);
    expect(screen.getByTestId('right-child')).toBeVisible();
  });

  it('back button hit area is at least 44px (min-h-touch + min-w-touch)', () => {
    render(<HeaderBar showBack onBack={() => {}} />);
    const cn = String(screen.getByLabelText('Go back').props.className ?? '');
    expect(cn).toContain('min-h-touch');
    expect(cn).toContain('min-w-touch');
  });
});
