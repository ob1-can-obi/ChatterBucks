/* eslint-disable import/first -- jest.mock blocks must precede component import */
import React from 'react';
import { Text } from 'react-native';
import { render, screen, fireEvent } from '@/test-utils/render';

jest.mock('expo-router', () => ({
  router: {
    back: jest.fn(),
    replace: jest.fn(),
    canGoBack: jest.fn(),
  },
}));

import { router } from 'expo-router';
import { Screen } from './Screen';

const mockedRouter = router as jest.Mocked<typeof router>;

describe('Screen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders children inside a padded SafeAreaView', () => {
    render(
      <Screen>
        <Text>hello</Text>
      </Screen>,
    );
    const root = screen.getByTestId('screen-root');
    const cn = String(root.props.className ?? '');
    expect(cn).toContain('px-md');
    expect(cn).toContain('flex-1');
    expect(screen.getByText('hello')).toBeVisible();
  });

  it('omits px-md when noPadding is true', () => {
    render(
      <Screen noPadding>
        <Text>list content</Text>
      </Screen>,
    );
    const root = screen.getByTestId('screen-root');
    const cn = String(root.props.className ?? '');
    expect(cn).not.toContain('px-md');
    expect(cn).toContain('flex-1');
  });

  it('renders a HeaderBar when title is provided', () => {
    render(
      <Screen title="Groups">
        <Text>x</Text>
      </Screen>,
    );
    expect(screen.getByTestId('header-bar')).toBeVisible();
    expect(screen.getByText('Groups')).toBeVisible();
  });

  it('renders a HeaderBar when showBack is true (even without title)', () => {
    render(
      <Screen showBack>
        <Text>x</Text>
      </Screen>,
    );
    expect(screen.queryByLabelText('Go back')).not.toBeNull();
  });

  it('does not render a HeaderBar when title/showBack/rightSlot are all absent', () => {
    render(
      <Screen>
        <Text>x</Text>
      </Screen>,
    );
    expect(screen.queryByTestId('header-bar')).toBeNull();
  });

  // BUG 6 regression: back button calls router.back() when history is available
  it('BUG 6 regression: showBack default handler calls router.back() when canGoBack() is true', () => {
    (mockedRouter.canGoBack as jest.Mock).mockReturnValue(true);
    render(
      <Screen title="Settings" showBack>
        <Text>content</Text>
      </Screen>,
    );
    const backButton = screen.getByLabelText('Go back');
    fireEvent.press(backButton);
    expect(mockedRouter.back).toHaveBeenCalledTimes(1);
    expect(mockedRouter.replace).not.toHaveBeenCalled();
  });

  // BUG 6 regression: back button falls back to router.replace('/') when canGoBack() is false
  it('BUG 6 regression: showBack default handler falls back to router.replace("/") when canGoBack() is false (direct URL / SSR)', () => {
    (mockedRouter.canGoBack as jest.Mock).mockReturnValue(false);
    render(
      <Screen title="Settings" showBack>
        <Text>content</Text>
      </Screen>,
    );
    const backButton = screen.getByLabelText('Go back');
    fireEvent.press(backButton);
    expect(mockedRouter.back).not.toHaveBeenCalled();
    expect(mockedRouter.replace).toHaveBeenCalledWith('/');
  });

  // BUG 6 regression: explicit onBack prop is respected over the default handler
  it('BUG 6 regression: explicit onBack prop overrides the default router.back() handler', () => {
    (mockedRouter.canGoBack as jest.Mock).mockReturnValue(true);
    const customOnBack = jest.fn();
    render(
      <Screen title="Settings" showBack onBack={customOnBack}>
        <Text>content</Text>
      </Screen>,
    );
    const backButton = screen.getByLabelText('Go back');
    fireEvent.press(backButton);
    expect(customOnBack).toHaveBeenCalledTimes(1);
    expect(mockedRouter.back).not.toHaveBeenCalled();
  });
});
