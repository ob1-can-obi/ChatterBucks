import React from 'react';
import { render, screen } from '@/test-utils/render';
import { HelperText } from './HelperText';

describe('HelperText', () => {
  it('renders children text', () => {
    render(<HelperText>Helper copy</HelperText>);
    expect(screen.getByText('Helper copy')).toBeVisible();
  });

  it('applies text-label (14px) and text-text-secondary (muted) typography', () => {
    render(<HelperText>x</HelperText>);
    const cn = String(screen.getByText('x').props.className ?? '');
    expect(cn).toContain('text-label');
    expect(cn).toContain('text-text-secondary');
  });

  it('renders D-14 explanatory copy verbatim per UI-SPEC.md line 193', () => {
    const d14Copy =
      'This link lets Bob sign up and instantly become "Bob" in this group. Any expenses added for them will already be theirs.';
    render(<HelperText>{d14Copy}</HelperText>);
    expect(screen.getByText(d14Copy)).toBeVisible();
  });
});
