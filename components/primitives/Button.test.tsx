import React from 'react';
import { Text } from 'react-native';
import { render, screen, fireEvent } from '@/test-utils/render';
import { Button } from './Button';

describe('Button', () => {
  it("variant='primary' uses bg-accent", () => {
    render(
      <Button variant="primary" onPress={() => {}}>
        <Text>Sign up</Text>
      </Button>,
    );
    const cn = String(screen.getByRole('button').props.className ?? '');
    expect(cn).toContain('bg-accent');
  });

  it("variant='destructive' uses bg-destructive", () => {
    render(
      <Button variant="destructive" onPress={() => {}}>
        <Text>Delete</Text>
      </Button>,
    );
    const cn = String(screen.getByRole('button').props.className ?? '');
    expect(cn).toContain('bg-destructive');
  });

  it("variant='secondary' uses bg-secondary", () => {
    render(
      <Button variant="secondary" onPress={() => {}}>
        <Text>Cancel</Text>
      </Button>,
    );
    const cn = String(screen.getByRole('button').props.className ?? '');
    expect(cn).toContain('bg-secondary');
  });

  it("variant='text' has no fill", () => {
    render(
      <Button variant="text" onPress={() => {}}>
        <Text>Cancel</Text>
      </Button>,
    );
    const cn = String(screen.getByRole('button').props.className ?? '');
    expect(cn).not.toContain('bg-accent');
    expect(cn).not.toContain('bg-secondary');
    expect(cn).not.toContain('bg-destructive');
  });

  it('invokes onPress when pressed and not disabled/loading', () => {
    const onPress = jest.fn();
    render(
      <Button onPress={onPress}>
        <Text>go</Text>
      </Button>,
    );
    fireEvent.press(screen.getByRole('button'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('disabled=true prevents onPress from firing', () => {
    const onPress = jest.fn();
    render(
      <Button onPress={onPress} disabled>
        <Text>go</Text>
      </Button>,
    );
    fireEvent.press(screen.getByRole('button'));
    expect(onPress).not.toHaveBeenCalled();
  });

  it('loading=true prevents onPress from firing AND renders an ActivityIndicator', () => {
    const onPress = jest.fn();
    render(
      <Button onPress={onPress} loading>
        <Text>go</Text>
      </Button>,
    );
    fireEvent.press(screen.getByRole('button'));
    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByTestId('button-loading-indicator')).toBeVisible();
  });

  it('default state (not disabled, not loading) is not opacity-50', () => {
    render(
      <Button onPress={() => {}}>
        <Text>go</Text>
      </Button>,
    );
    const cn = String(screen.getByRole('button').props.className ?? '');
    expect(cn).not.toContain('opacity-50');
  });

  it('disabled=true adds opacity-50', () => {
    render(
      <Button onPress={() => {}} disabled>
        <Text>go</Text>
      </Button>,
    );
    const cn = String(screen.getByRole('button').props.className ?? '');
    expect(cn).toContain('opacity-50');
  });

  it('renders with accessibilityRole=button', () => {
    render(
      <Button onPress={() => {}}>
        <Text>go</Text>
      </Button>,
    );
    expect(screen.getByRole('button')).toBeVisible();
  });

  it('primary variant has 44px min touch target (min-h-touch)', () => {
    render(
      <Button variant="primary" onPress={() => {}}>
        <Text>go</Text>
      </Button>,
    );
    const cn = String(screen.getByRole('button').props.className ?? '');
    expect(cn).toContain('min-h-touch');
  });
});
