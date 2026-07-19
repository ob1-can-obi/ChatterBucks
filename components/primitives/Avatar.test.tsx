import React from 'react';
import { render, screen } from '@/test-utils/render';
import { Avatar } from './Avatar';

describe('Avatar', () => {
  it('renders two-letter initials from a two-word name', () => {
    render(<Avatar name="Sarah Chen" />);
    expect(screen.getByText('SC')).toBeVisible();
  });

  it('renders one-letter initial from a single-word name (lowercase input → uppercase)', () => {
    render(<Avatar name="madonna" />);
    expect(screen.getByText('M')).toBeVisible();
  });

  it('renders an image when imageUrl is provided (no initials text)', () => {
    render(
      <Avatar name="Sarah Chen" imageUrl="https://example.com/a.jpg" testID="avatar" />,
    );
    expect(screen.queryByText('SC')).toBeNull();
    expect(screen.getByTestId('avatar')).toBeVisible();
  });

  it('sizes: sm renders className containing "w-8 h-8"; lg renders "w-16 h-16"; default renders "w-11 h-11"', () => {
    const { rerender } = render(<Avatar name="A B" size="sm" testID="a" />);
    let cn = String(screen.getByTestId('a').props.className ?? '');
    expect(cn).toMatch(/w-8/);
    expect(cn).toMatch(/h-8/);

    rerender(<Avatar name="A B" size="lg" testID="a" />);
    cn = String(screen.getByTestId('a').props.className ?? '');
    expect(cn).toMatch(/w-16/);
    expect(cn).toMatch(/h-16/);

    rerender(<Avatar name="A B" testID="a" />);
    cn = String(screen.getByTestId('a').props.className ?? '');
    expect(cn).toMatch(/w-11/);
    expect(cn).toMatch(/h-11/);
  });

  // BUG 3 regression: Avatar must render a derived initial (1-2 chars max), never
  // the full display_name. This guards against any future callsite passing a full name
  // through a prop other than `name`, or `initialsFor` being accidentally bypassed.
  it('BUG 3 regression: never renders the full display_name string — only the derived initial(s)', () => {
    render(<Avatar name="Jishnu" testID="av" />);
    // Must show exactly "J", not "Jishnu" or any multi-character form of the full name
    expect(screen.getByText('J')).toBeVisible();
    expect(screen.queryByText('Jishnu')).toBeNull();
  });

  it('BUG 3 regression: single-word names of any length yield exactly one uppercase character', () => {
    const { rerender } = render(<Avatar name="Alexander" testID="av" />);
    expect(screen.getByText('A')).toBeVisible();
    expect(screen.queryByText('Alexander')).toBeNull();

    rerender(<Avatar name="Bartholomew" testID="av" />);
    expect(screen.getByText('B')).toBeVisible();
    expect(screen.queryByText('Bartholomew')).toBeNull();
  });
});
