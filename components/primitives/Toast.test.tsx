import React from 'react';
import { render, screen } from '@/test-utils/render';
import { Toast } from './Toast';

describe('Toast (auto-dismiss)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('renders the message string', () => {
    render(<Toast message="Link copied" onDismiss={jest.fn()} />);
    expect(screen.getByText('Link copied')).toBeVisible();
  });

  it('auto-dismisses after default duration (2000ms per UI-SPEC.md line 333)', () => {
    const onDismiss = jest.fn();
    render(<Toast message="Copied" onDismiss={onDismiss} />);
    expect(onDismiss).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1999);
    expect(onDismiss).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('respects a custom duration', () => {
    const onDismiss = jest.fn();
    render(<Toast message="x" duration={500} onDismiss={onDismiss} />);
    jest.advanceTimersByTime(500);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
