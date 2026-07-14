import React from 'react';
import { render, screen, fireEvent } from '@/test-utils/render';
import { LinkText } from './LinkText';

describe('LinkText', () => {
  it('renders children as accent-colored text-body', () => {
    render(<LinkText onPress={() => {}}>Forgot password?</LinkText>);
    const el = screen.getByText('Forgot password?');
    const cn = String(el.props.className ?? '');
    expect(cn).toContain('text-accent');
    expect(cn).toContain('text-body');
  });

  it('invokes onPress on press', () => {
    const onPress = jest.fn();
    render(<LinkText onPress={onPress}>Forgot password?</LinkText>);
    fireEvent.press(screen.getByRole('link'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('uses accessibilityRole=link (not button)', () => {
    render(<LinkText onPress={() => {}}>x</LinkText>);
    expect(screen.getByRole('link')).toBeVisible();
  });

  it('hit area is at least 44px (min-h-touch)', () => {
    render(<LinkText onPress={() => {}}>x</LinkText>);
    const cn = String(screen.getByRole('link').props.className ?? '');
    expect(cn).toContain('min-h-touch');
  });
});
