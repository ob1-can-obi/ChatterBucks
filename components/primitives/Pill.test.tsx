import React from 'react';
import { render, screen } from '@/test-utils/render';
import { Pill } from './Pill';

describe('Pill', () => {
  it('renders label text "USD" with default tone (secondary bg + accent text)', () => {
    render(<Pill label="USD" testID="pill" />);
    expect(screen.getByText('USD')).toBeVisible();
    const rootCn = String(screen.getByTestId('pill').props.className ?? '');
    expect(rootCn).toMatch(/bg-secondary/);
    // Label text carries accent color.
    expect(String(screen.getByText('USD').props.className ?? '')).toMatch(/text-accent/);
  });

  it('renders muted tone with secondary bg + text-text-secondary text', () => {
    render(<Pill label="beta" tone="muted" testID="pill" />);
    const rootCn = String(screen.getByTestId('pill').props.className ?? '');
    expect(rootCn).toMatch(/bg-secondary/);
    expect(String(screen.getByText('beta').props.className ?? '')).toMatch(/text-secondary/);
  });
});
