import React from 'react';
import { render, screen, fireEvent } from '@/test-utils/render';
import { Banner } from './Banner';

describe('Banner', () => {
  it('renders body text', () => {
    render(<Banner>Verify your email</Banner>);
    expect(screen.getByText('Verify your email')).toBeVisible();
  });

  it('default tone=info uses bg-secondary', () => {
    render(<Banner>msg</Banner>);
    const cn = String(screen.getByTestId('banner-root').props.className ?? '');
    expect(cn).toContain('bg-secondary');
  });

  it('tone=success uses bg-success', () => {
    render(<Banner tone="success">msg</Banner>);
    const cn = String(screen.getByTestId('banner-root').props.className ?? '');
    expect(cn).toContain('bg-success');
  });

  it('tone=warning uses text-destructive on body text', () => {
    render(<Banner tone="warning">warn</Banner>);
    const body = screen.getByTestId('banner-body');
    expect(String(body.props.className ?? '')).toContain('text-destructive');
  });

  it('dismissible=true renders a Dismiss button', () => {
    render(
      <Banner dismissible onDismiss={() => {}}>
        x
      </Banner>,
    );
    expect(screen.queryByLabelText('Dismiss')).not.toBeNull();
  });

  it('pressing Dismiss invokes onDismiss exactly once', () => {
    const onDismiss = jest.fn();
    render(
      <Banner dismissible onDismiss={onDismiss}>
        x
      </Banner>,
    );
    fireEvent.press(screen.getByLabelText('Dismiss'));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('dismissible=false (default) does not render a Dismiss button', () => {
    render(<Banner>x</Banner>);
    expect(screen.queryByLabelText('Dismiss')).toBeNull();
  });

  it('Dismiss button hit area is at least 44px', () => {
    render(
      <Banner dismissible onDismiss={() => {}}>
        x
      </Banner>,
    );
    const cn = String(screen.getByLabelText('Dismiss').props.className ?? '');
    expect(cn).toContain('min-h-touch');
    expect(cn).toContain('min-w-touch');
  });
});
