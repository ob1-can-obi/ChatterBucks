import React from 'react';
import { fireEvent, act } from '@testing-library/react-native';
import { readFileSync } from 'fs';
import { join } from 'path';
import { render } from '@/test-utils/render';

let mockPathname = '/groups/abc/chat';

jest.mock('expo-router', () => ({
  router: { replace: jest.fn(), push: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: () => ({ id: 'abc' }),
  usePathname: () => mockPathname,
  Redirect: ({ href }: { href: string }) => {
    const React = jest.requireActual('react');
    const { View } = jest.requireActual('react-native');
    return React.createElement(View, { testID: `redirect-${href}` });
  },
  Slot: () => {
    const React = jest.requireActual('react');
    const { View } = jest.requireActual('react-native');
    return React.createElement(View, { testID: 'slot' });
  },
}));

jest.mock('@/lib/hooks/useGroup', () => ({
  useGroup: jest.fn(() => ({
    data: { id: 'abc', name: 'Prague Weekend', settlement_currency: 'EUR' },
    isLoading: false,
    error: null,
  })),
}));

// eslint-disable-next-line import/first
import GroupLayout from '@/app/(authenticated)/groups/[id]/_layout';
// eslint-disable-next-line import/first
import { router } from 'expo-router';

describe('GroupLayout — in-group shell (D-08 redirect + D-19 tab bar)', () => {
  beforeEach(() => {
    mockPathname = '/groups/abc/chat';
    (router.push as jest.Mock).mockReset();
    (router.replace as jest.Mock).mockReset();
    (router.back as jest.Mock).mockReset();
    (router.canGoBack as jest.Mock).mockReset();
    (router.canGoBack as jest.Mock).mockReturnValue(true);
    jest.useRealTimers();
  });

  // --- Tab bar rendering (D-19) ---
  it('Test L1: renders TabBar with exactly 4 tabs in D-19 order: Chat, Expenses, Ledger, Members', () => {
    mockPathname = '/groups/abc/chat';
    const { getAllByRole } = render(<GroupLayout />);
    const tabs = getAllByRole('tab');
    expect(tabs).toHaveLength(4);
    expect(tabs[0]).toHaveTextContent('Chat');
    expect(tabs[1]).toHaveTextContent('Expenses');
    expect(tabs[2]).toHaveTextContent('Ledger');
    expect(tabs[3]).toHaveTextContent('Members');
  });

  it('Test L2: Chat tab is active when pathname ends /chat', () => {
    mockPathname = '/groups/abc/chat';
    const { getAllByRole } = render(<GroupLayout />);
    const tabs = getAllByRole('tab');
    expect(tabs[0]?.props.accessibilityState.selected).toBe(true);
    expect(tabs[3]?.props.accessibilityState.selected).toBe(false);
  });

  it('Test L3: Members tab is active when pathname ends /members', () => {
    mockPathname = '/groups/abc/members';
    const { getAllByRole } = render(<GroupLayout />);
    const tabs = getAllByRole('tab');
    expect(tabs[3]?.props.accessibilityState.selected).toBe(true);
    expect(tabs[0]?.props.accessibilityState.selected).toBe(false);
  });

  it('Test L4: Expenses tab reflects URL even though it is disabled', () => {
    mockPathname = '/groups/abc/expenses';
    const { getAllByRole } = render(<GroupLayout />);
    const tabs = getAllByRole('tab');
    // Expenses is disabled (grayed) — so it is NEVER selected. Instead, its
    // accessibilityState.disabled reflects the grayed state.
    expect(tabs[1]?.props.accessibilityState.disabled).toBe(true);
  });

  // --- Default-tab redirect (D-08) ---
  it('Test L5: redirects to /chat when pathname is /groups/[id] (no sub-route)', () => {
    mockPathname = '/groups/abc';
    const { getByTestId } = render(<GroupLayout />);
    expect(getByTestId('redirect-/groups/abc/chat')).toBeTruthy();
  });

  // --- Grayed-tab tap (D-19 + UI-SPEC line 334) ---
  it('Test L6: tapping the disabled Expenses tab shows verbatim UI-SPEC Toast and does NOT navigate', async () => {
    mockPathname = '/groups/abc/chat';
    const { getAllByRole, findByText } = render(<GroupLayout />);
    const tabs = getAllByRole('tab');
    await act(async () => {
      fireEvent.press(tabs[1]!);
    });
    await findByText('Coming soon — expenses ship in the next update.');
    // Router push was NOT called for the disabled tab path
    const pushCalls = (router.push as jest.Mock).mock.calls.flat();
    expect(pushCalls).not.toContain('/groups/abc/expenses');
  });

  it('Test L7: tapping the disabled Ledger tab shows verbatim UI-SPEC Toast', async () => {
    mockPathname = '/groups/abc/chat';
    const { getAllByRole, findByText } = render(<GroupLayout />);
    const tabs = getAllByRole('tab');
    await act(async () => {
      fireEvent.press(tabs[2]!);
    });
    await findByText('Coming soon — ledger ships in the next update.');
    const pushCalls = (router.push as jest.Mock).mock.calls.flat();
    expect(pushCalls).not.toContain('/groups/abc/ledger');
  });

  // --- Enabled-tab navigation ---
  // Note: router.push uses the typed object form `{ pathname, params }` (see _layout.tsx)
  // to satisfy expo-router's typed-routes TS2345 gate. Runtime routes are unchanged.
  it('Test L8: tapping Members tab calls router.push with pathname /groups/[id]/members', () => {
    mockPathname = '/groups/abc/chat';
    const { getAllByRole } = render(<GroupLayout />);
    const tabs = getAllByRole('tab');
    fireEvent.press(tabs[3]!);
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/groups/[id]/members',
      params: { id: 'abc' },
    });
  });

  it('Test L9: tapping Chat tab calls router.push with pathname /groups/[id]/chat', () => {
    mockPathname = '/groups/abc/members';
    const { getAllByRole } = render(<GroupLayout />);
    const tabs = getAllByRole('tab');
    fireEvent.press(tabs[0]!);
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/groups/[id]/chat',
      params: { id: 'abc' },
    });
  });

  it('Test L10: pressing Expenses/Ledger never calls router.push for those paths', () => {
    mockPathname = '/groups/abc/chat';
    const { getAllByRole } = render(<GroupLayout />);
    const tabs = getAllByRole('tab');
    fireEvent.press(tabs[1]!); // expenses
    fireEvent.press(tabs[2]!); // ledger
    const pushCalls = (router.push as jest.Mock).mock.calls.flat();
    expect(pushCalls).not.toContain('/groups/abc/expenses');
    expect(pushCalls).not.toContain('/groups/abc/ledger');
  });

  // --- Slot rendering ---
  it('Test L11: renders Slot (child-route content) above the TabBar', () => {
    mockPathname = '/groups/abc/chat';
    const { getByTestId } = render(<GroupLayout />);
    expect(getByTestId('slot')).toBeTruthy();
  });

  // --- Anti-pattern regression ---
  it('Test A1: source file uses only RN primitives (no web-only DOM)', () => {
    const source = readFileSync(join(__dirname, '..', '_layout.tsx'), 'utf-8');
    const codeOnly = source
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .filter((l) => !l.trim().startsWith('//'))
      .join('\n');
    expect(codeOnly).not.toMatch(/<div\b/);
    expect(codeOnly).not.toMatch(/<span\b/);
    expect(codeOnly).not.toMatch(/<p[\s>]/);
    expect(codeOnly).not.toMatch(/\bwindow\./);
    expect(codeOnly).not.toMatch(/\bdocument\./);
  });

  // --- HeaderBar behavior (H-series) ---
  describe('HeaderBar', () => {
    it('Test H1: renders HeaderBar and shows group name from useGroup as the title', () => {
      const { getByTestId } = render(<GroupLayout />);
      expect(getByTestId('header-title')).toHaveTextContent('Prague Weekend');
    });

    it('Test H2: tapping back button when canGoBack is true calls router.back()', () => {
      (router.canGoBack as jest.Mock).mockReturnValue(true);
      const { getByTestId } = render(<GroupLayout />);
      fireEvent.press(getByTestId('header-back-button'));
      expect(router.back).toHaveBeenCalledTimes(1);
      expect(router.replace).not.toHaveBeenCalled();
    });

    it('Test H3: tapping back button when canGoBack is false calls router.replace("/")', () => {
      (router.canGoBack as jest.Mock).mockReturnValue(false);
      const { getByTestId } = render(<GroupLayout />);
      fireEvent.press(getByTestId('header-back-button'));
      expect(router.replace).toHaveBeenCalledWith('/');
      expect(router.back).not.toHaveBeenCalled();
    });

    it('Test H4: tapping settings gear calls router.push with settings pathname and id param', () => {
      const { getByTestId } = render(<GroupLayout />);
      fireEvent.press(getByTestId('header-settings-button'));
      expect(router.push).toHaveBeenCalledWith({
        pathname: '/groups/[id]/settings',
        params: { id: 'abc' },
      });
    });
  });
});
