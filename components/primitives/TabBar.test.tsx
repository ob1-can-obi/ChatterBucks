import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import { render, screen } from '@/test-utils/render';
import { TabBar, type Tab } from './TabBar';

const tabs: Tab[] = [
  { key: 'chat', label: 'Chat', state: 'active' },
  { key: 'expenses', label: 'Expenses', state: 'disabled' },
  { key: 'ledger', label: 'Ledger', state: 'disabled' },
  { key: 'members', label: 'Members', state: 'inactive' },
];

describe('TabBar (D-19 four-tab bar with grayed disabled state)', () => {
  it('renders all 4 tab labels', () => {
    render(<TabBar tabs={tabs} onSelect={jest.fn()} />);
    expect(screen.getByText('Chat')).toBeVisible();
    expect(screen.getByText('Expenses')).toBeVisible();
    expect(screen.getByText('Ledger')).toBeVisible();
    expect(screen.getByText('Members')).toBeVisible();
  });

  it('tapping active tab fires onSelect with its key', () => {
    const onSelect = jest.fn();
    render(<TabBar tabs={tabs} onSelect={onSelect} />);
    fireEvent.press(screen.getByText('Chat'));
    expect(onSelect).toHaveBeenCalledWith('chat');
  });

  it('tapping inactive tab fires onSelect with its key', () => {
    const onSelect = jest.fn();
    render(<TabBar tabs={tabs} onSelect={onSelect} />);
    fireEvent.press(screen.getByText('Members'));
    expect(onSelect).toHaveBeenCalledWith('members');
  });

  it('D-19: tapping a disabled tab does NOT call onSelect; it calls onDisabledPress', () => {
    const onSelect = jest.fn();
    const onDisabledPress = jest.fn();
    render(<TabBar tabs={tabs} onSelect={onSelect} onDisabledPress={onDisabledPress} />);
    fireEvent.press(screen.getByText('Expenses'));
    expect(onSelect).not.toHaveBeenCalled();
    expect(onDisabledPress).toHaveBeenCalledWith('expenses');
  });

  it('disabled tab label uses text-text-secondary; active tab label uses text-accent', () => {
    render(<TabBar tabs={tabs} onSelect={jest.fn()} />);
    expect(String(screen.getByText('Expenses').props.className ?? '')).toMatch(/text-secondary/);
    expect(String(screen.getByText('Chat').props.className ?? '')).toMatch(/text-accent/);
  });

  it('every tab button meets min-h-touch (44px)', () => {
    render(<TabBar tabs={tabs} onSelect={jest.fn()} testID="tabbar" />);
    for (const t of tabs) {
      const el = screen.getByTestId(`tabbar-${t.key}`);
      expect(String(el.props.className ?? '')).toMatch(/min-h-touch/);
    }
  });
});
