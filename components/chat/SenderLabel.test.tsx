import React from 'react';
import { render, screen } from '@/test-utils/render';
import { SenderLabel } from './SenderLabel';

describe('SenderLabel', () => {
  it('Test 1: renders Avatar (a11y label "Avatar for {display_name}") + display_name text', () => {
    render(<SenderLabel member={{ display_name: 'Alice Smith', imageUrl: null }} />);
    expect(screen.getByLabelText('Avatar for Alice Smith')).toBeTruthy();
    expect(screen.getByText('Alice Smith')).toBeTruthy();
  });

  it('Test 2: Avatar is rendered with size sm (w-8 h-8 classes)', () => {
    render(<SenderLabel member={{ display_name: 'Bob' }} />);
    const avatarEl = screen.getByLabelText('Avatar for Bob');
    expect(String(avatarEl.props.className ?? '')).toContain('w-8');
    expect(String(avatarEl.props.className ?? '')).toContain('h-8');
  });

  it('Test 3: display_name renders at text-label + text-text-secondary', () => {
    render(<SenderLabel member={{ display_name: 'Carol' }} />);
    const nameEl = screen.getByText('Carol');
    expect(String(nameEl.props.className ?? '')).toContain('text-label');
    expect(String(nameEl.props.className ?? '')).toContain('text-text-secondary');
  });

  it('Test 4: no imageUrl → Avatar shows initials only (bg-secondary background, no image)', () => {
    render(<SenderLabel member={{ display_name: 'Dave Knight', imageUrl: undefined }} />);
    const avatarEl = screen.getByLabelText('Avatar for Dave Knight');
    // With no imageUrl, Avatar renders with bg-secondary (initials-only branch)
    expect(String(avatarEl.props.className ?? '')).toContain('bg-secondary');
  });
});
