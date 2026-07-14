import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import { render, screen } from '@/test-utils/render';
import { ConfirmScreen } from './ConfirmScreen';

describe('ConfirmScreen (D-16 full-screen destructive confirm)', () => {
  const base = {
    heading: "Claim Bob's identity in Trip to Japan?",
    body: "Bob's existing expenses in this group will become yours. This can be undone by any group member, but it changes who owes whom.",
    primaryLabel: 'Yes, claim identity',
    secondaryLabel: 'No, cancel',
    onPrimary: jest.fn(),
    onSecondary: jest.fn(),
  };
  beforeEach(() => jest.clearAllMocks());

  it('renders heading, body, primary, secondary', () => {
    render(<ConfirmScreen {...base} />);
    expect(screen.getByText("Claim Bob's identity in Trip to Japan?")).toBeVisible();
    expect(screen.getByText(/Bob's existing expenses/)).toBeVisible();
    expect(screen.getByText('Yes, claim identity')).toBeVisible();
    expect(screen.getByText('No, cancel')).toBeVisible();
  });

  it('primary fires onPrimary; secondary fires onSecondary', () => {
    render(<ConfirmScreen {...base} />);
    fireEvent.press(screen.getByText('Yes, claim identity'));
    expect(base.onPrimary).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByText('No, cancel'));
    expect(base.onSecondary).toHaveBeenCalledTimes(1);
  });

  it('root is full-screen (flex-1), NOT modal/overlay (T-01-05-02)', () => {
    render(<ConfirmScreen {...base} testID="cs" />);
    expect(String(screen.getByTestId('cs').props.className ?? '')).toMatch(/flex-1/);
  });

  it('heading uses text-display (D-16 unmissable size)', () => {
    render(<ConfirmScreen {...base} />);
    expect(String(screen.getByText(base.heading).props.className ?? '')).toMatch(
      /text-display/,
    );
  });

  it('primary button uses bg-destructive (D-16 destructive tone always)', () => {
    render(<ConfirmScreen {...base} testID="cs" />);
    expect(String(screen.getByTestId('cs-primary').props.className ?? '')).toMatch(
      /bg-destructive/,
    );
  });
});
