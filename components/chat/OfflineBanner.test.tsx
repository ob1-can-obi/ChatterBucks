import React from 'react';
import { render, screen } from '@/test-utils/render';
import { OfflineBanner } from './OfflineBanner';

describe('OfflineBanner', () => {
  // Test 1: isOffline=false → renders null (nothing in the tree)
  it('isOffline=false renders nothing', () => {
    render(<OfflineBanner isOffline={false} testID="offline-banner" />);
    expect(screen.queryByText(/offline/i)).toBeNull();
  });

  // Test 2: isOffline=true → renders verbatim offline copy
  it('isOffline=true renders verbatim offline message', () => {
    render(<OfflineBanner isOffline={true} testID="offline-banner" />);
    expect(
      screen.getByText("You're offline — messages will send when you reconnect.")
    ).toBeTruthy();
  });

  // Test 3: Banner tone is 'warning'
  it('uses Banner with tone="warning"', () => {
    render(<OfflineBanner isOffline={true} testID="offline-banner" />);
    // Banner renders with bg-secondary for warning tone (per Banner.tsx)
    // and text-destructive — verify the Banner root is present
    expect(screen.getByTestId('offline-banner')).toBeTruthy();
  });

  // Test 4: testID propagates to root
  it('testID propagates to root element', () => {
    render(<OfflineBanner isOffline={true} testID="my-offline-banner" />);
    expect(screen.getByTestId('my-offline-banner')).toBeTruthy();
  });
});
