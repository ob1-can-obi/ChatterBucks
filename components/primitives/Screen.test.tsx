import React from 'react';
import { Text } from 'react-native';
import { render, screen } from '@/test-utils/render';
import { Screen } from './Screen';

describe('Screen', () => {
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
});
