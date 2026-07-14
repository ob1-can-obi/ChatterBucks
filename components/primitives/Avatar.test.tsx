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
});
