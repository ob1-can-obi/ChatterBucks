import React from 'react';
import { render, screen } from '@/test-utils/render';
import { PillPlaceholder } from './PillPlaceholder';

describe('PillPlaceholder (D-20 exact copy)', () => {
  it('renders the exact D-20 copy "○ not signed up"', () => {
    render(<PillPlaceholder />);
    // Exact string per CONTEXT.md D-20 line 179 (U+25CB WHITE CIRCLE + space + "not signed up")
    expect(screen.getByText('○ not signed up')).toBeVisible();
  });

  it('uses muted tone (bg-secondary + text-text-secondary) per UI-SPEC.md line 100', () => {
    render(<PillPlaceholder testID="pp" />);
    const rootCn = String(screen.getByTestId('pp').props.className ?? '');
    expect(rootCn).toMatch(/bg-secondary/);
    expect(String(screen.getByText('○ not signed up').props.className ?? '')).toMatch(
      /text-secondary/,
    );
  });
});
