import React from 'react';
import { render, screen, fireEvent } from '@/test-utils/render';
import { TextInput } from './TextInput';

describe('TextInput', () => {
  it('renders label text above input', () => {
    render(<TextInput label="Email" value="" onChangeText={() => {}} />);
    expect(screen.getByText('Email')).toBeVisible();
  });

  it('renders the value prop', () => {
    render(<TextInput value="hello@example.com" onChangeText={() => {}} testID="ti" />);
    expect(screen.getByTestId('text-input-field').props.value).toBe('hello@example.com');
  });

  it('invokes onChangeText when text changes', () => {
    const onChangeText = jest.fn();
    render(<TextInput value="" onChangeText={onChangeText} testID="ti" />);
    fireEvent.changeText(screen.getByTestId('text-input-field'), 'x');
    expect(onChangeText).toHaveBeenCalledWith('x');
  });

  it('renders error string below input in text-destructive text-label', () => {
    render(
      <TextInput
        value=""
        onChangeText={() => {}}
        error="Password needs at least 8 characters."
      />,
    );
    const err = screen.getByText('Password needs at least 8 characters.');
    const cn = String(err.props.className ?? '');
    expect(cn).toContain('text-destructive');
    expect(cn).toContain('text-label');
  });

  it('error prop sets input border to border-destructive', () => {
    render(<TextInput value="" onChangeText={() => {}} error="bad" />);
    const cn = String(screen.getByTestId('text-input-field').props.className ?? '');
    expect(cn).toContain('border-destructive');
  });

  it('secureTextEntry=true passes through to underlying TextInput', () => {
    render(<TextInput value="" onChangeText={() => {}} secureTextEntry />);
    expect(screen.getByTestId('text-input-field').props.secureTextEntry).toBe(true);
  });

  it("keyboardType='email-address' passes through", () => {
    render(<TextInput value="" onChangeText={() => {}} keyboardType="email-address" />);
    expect(screen.getByTestId('text-input-field').props.keyboardType).toBe('email-address');
  });

  it('bottom-border-only default (no error): className contains border-b + border-divider', () => {
    render(<TextInput value="" onChangeText={() => {}} />);
    const cn = String(screen.getByTestId('text-input-field').props.className ?? '');
    expect(cn).toContain('border-b');
    expect(cn).toContain('border-divider');
  });
});
