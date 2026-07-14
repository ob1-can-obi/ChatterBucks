import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import { render, screen } from '@/test-utils/render';
import { Modal } from './Modal';

describe('Modal', () => {
  const base = {
    title: 'Revoke invite link?',
    body: 'The current link will stop working immediately.',
    primaryLabel: 'Revoke',
    onConfirm: jest.fn(),
    onCancel: jest.fn(),
  };
  beforeEach(() => jest.clearAllMocks());

  it('renders nothing when visible=false', () => {
    render(<Modal {...base} visible={false} />);
    expect(screen.queryByText('Revoke invite link?')).toBeNull();
  });

  it('renders title, body, primary, and Cancel when visible=true', () => {
    render(<Modal {...base} visible />);
    expect(screen.getByText('Revoke invite link?')).toBeVisible();
    expect(screen.getByText('The current link will stop working immediately.')).toBeVisible();
    expect(screen.getByText('Revoke')).toBeVisible();
    expect(screen.getByText('Cancel')).toBeVisible();
  });

  it('primary tap fires onConfirm; Cancel tap fires onCancel', () => {
    render(<Modal {...base} visible />);
    fireEvent.press(screen.getByText('Revoke'));
    expect(base.onConfirm).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByText('Cancel'));
    expect(base.onCancel).toHaveBeenCalledTimes(1);
  });

  it('non-destructive (default): backdrop tap fires onCancel', () => {
    render(<Modal {...base} visible testID="m" />);
    fireEvent.press(screen.getByTestId('m-backdrop'));
    expect(base.onCancel).toHaveBeenCalledTimes(1);
  });

  it('destructive=true: backdrop tap does NOT fire onCancel (T-01-05-01 safety)', () => {
    render(<Modal {...base} visible destructive testID="m" />);
    fireEvent.press(screen.getByTestId('m-backdrop'));
    expect(base.onCancel).not.toHaveBeenCalled();
  });

  it('primaryTone=destructive renders primary button with bg-destructive class', () => {
    render(<Modal {...base} visible primaryTone="destructive" testID="m" />);
    expect(String(screen.getByTestId('m-primary').props.className ?? '')).toMatch(
      /bg-destructive/,
    );
  });
});
