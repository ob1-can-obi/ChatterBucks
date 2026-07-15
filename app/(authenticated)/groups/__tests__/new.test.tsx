import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { readFileSync } from 'fs';
import { join } from 'path';
import { render } from '@/test-utils/render';

// Mock the useCreateGroup mutation hook. The shipped hook takes
// { name, settlement_currency } (snake_case) and returns Promise<string> (the
// new group id directly, not { id }). Plan interfaces block called it
// { name, settlementCurrency } → { id }; we honor the shipped shape.
jest.mock('@/lib/hooks/useCreateGroup', () => ({
  useCreateGroup: jest.fn(),
}));

// Currency picker source of truth (Plan 01-03 shipped it as
// SUPPORTED_CURRENCIES, not the plan's `CURRENCIES` name).
jest.mock('@/lib/constants/currencies', () => ({
  SUPPORTED_CURRENCIES: [
    { code: 'USD', name: 'US Dollar', symbol: '$' },
    { code: 'EUR', name: 'Euro', symbol: '€' },
    { code: 'JPY', name: 'Japanese Yen', symbol: '¥' },
  ],
}));

// Mock router so we don't need a real Expo Router context.
jest.mock('expo-router', () => ({
  router: { replace: jest.fn(), push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({}),
}));

// eslint-disable-next-line import/first
import NewGroup from '@/app/(authenticated)/groups/new';
// eslint-disable-next-line import/first
import { useCreateGroup } from '@/lib/hooks/useCreateGroup';
// eslint-disable-next-line import/first
import { router } from 'expo-router';

const mockedUseCreateGroup = useCreateGroup as jest.MockedFunction<typeof useCreateGroup>;

function makeMutation(overrides: Partial<{
  mutate: jest.Mock;
  isPending: boolean;
}> = {}) {
  return {
    mutate: overrides.mutate ?? jest.fn(),
    isPending: overrides.isPending ?? false,
    mutateAsync: jest.fn(),
    reset: jest.fn(),
  } as unknown as ReturnType<typeof useCreateGroup>;
}

describe('NewGroup screen (GRP-01, UI-SPEC lines 144-152)', () => {
  beforeEach(() => {
    mockedUseCreateGroup.mockReturnValue(makeMutation());
    (router.push as jest.Mock).mockReset();
    (router.replace as jest.Mock).mockReset();
    (router.back as jest.Mock).mockReset();
  });

  // --- Layout + copy ---
  it('Test 1: renders screen with UI-SPEC title "New group"', () => {
    const { getByText } = render(<NewGroup />);
    expect(getByText('New group')).toBeTruthy();
  });

  it('Test 2: renders top-left Cancel link that calls router.back()', () => {
    const { getByTestId } = render(<NewGroup />);
    const cancel = getByTestId('new-group-cancel');
    expect(cancel).toBeTruthy();
    fireEvent.press(cancel);
    expect(router.back).toHaveBeenCalled();
  });

  it('Test 3: renders two labeled inputs Group name + Settle-up currency', () => {
    const { getByText } = render(<NewGroup />);
    expect(getByText('Group name')).toBeTruthy();
    expect(getByText('Settle-up currency')).toBeTruthy();
  });

  it('Test 4: renders verbatim UI-SPEC helper text under currency field', () => {
    const { getByText } = render(<NewGroup />);
    expect(
      getByText(
        'The currency your group will settle up in. You can log expenses in other currencies later.',
      ),
    ).toBeTruthy();
  });

  it('Test 5: primary CTA button label is "Create group"', () => {
    const { getByText } = render(<NewGroup />);
    expect(getByText('Create group')).toBeTruthy();
  });

  // --- Currency picker ---
  it('Test 6+7: currency picker exposes all currencies and selecting updates state', async () => {
    const { getByTestId, getByText, findByText } = render(<NewGroup />);
    // Open picker
    fireEvent.press(getByTestId('new-group-currency-picker'));
    // Options render inside a sheet — each ISO code visible
    await findByText('USD');
    expect(getByText('EUR')).toBeTruthy();
    expect(getByText('JPY')).toBeTruthy();
    // Select JPY
    fireEvent.press(getByText('JPY'));
    // The picker's summary line should now include JPY.
    await waitFor(() =>
      expect(getByTestId('new-group-currency-picker')).toHaveTextContent('JPY'),
    );
  });

  // --- Validation (UI-SPEC lines 251-253) ---
  it('Test 8: empty name shows inline "Group name is required." and does NOT call mutate', () => {
    const mutate = jest.fn();
    mockedUseCreateGroup.mockReturnValue(makeMutation({ mutate }));
    const { getByTestId, getByText } = render(<NewGroup />);
    fireEvent.press(getByTestId('new-group-submit'));
    expect(getByText('Group name is required.')).toBeTruthy();
    expect(mutate).not.toHaveBeenCalled();
  });

  it('Test 9: empty currency shows inline "Choose a settle-up currency." and does NOT call mutate', () => {
    const mutate = jest.fn();
    mockedUseCreateGroup.mockReturnValue(makeMutation({ mutate }));
    const { getByTestId, getByText } = render(<NewGroup />);
    fireEvent.changeText(getByTestId('new-group-name'), 'Trip');
    fireEvent.press(getByTestId('new-group-submit'));
    expect(getByText('Choose a settle-up currency.')).toBeTruthy();
    expect(mutate).not.toHaveBeenCalled();
  });

  it('Test 10: valid submit calls useCreateGroup().mutate({name, settlement_currency}) exactly once', async () => {
    const mutate = jest.fn();
    mockedUseCreateGroup.mockReturnValue(makeMutation({ mutate }));
    const { getByTestId, getByText, findByText } = render(<NewGroup />);
    fireEvent.changeText(getByTestId('new-group-name'), 'Trip');
    fireEvent.press(getByTestId('new-group-currency-picker'));
    await findByText('JPY');
    fireEvent.press(getByText('JPY'));
    fireEvent.press(getByTestId('new-group-submit'));
    // Shipped hook takes snake_case settlement_currency (Rule 3 blocking fix).
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate).toHaveBeenCalledWith(
      { name: 'Trip', settlement_currency: 'JPY' },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
  });

  // --- Success flow (D-08 landing) ---
  it('Test 11: onSuccess handler routes to /groups/{id}/chat via router.replace', async () => {
    const mutate = jest.fn().mockImplementation((_vars, opts) => {
      // Simulate a successful mutation — shipped hook returns a raw id string.
      opts.onSuccess?.('new-group-id');
    });
    mockedUseCreateGroup.mockReturnValue(makeMutation({ mutate }));
    const { getByTestId, getByText, findByText } = render(<NewGroup />);
    fireEvent.changeText(getByTestId('new-group-name'), 'Trip');
    fireEvent.press(getByTestId('new-group-currency-picker'));
    await findByText('JPY');
    fireEvent.press(getByText('JPY'));
    fireEvent.press(getByTestId('new-group-submit'));
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith('/groups/new-group-id/chat'),
    );
  });

  // --- Loading state ---
  it('Test 12: while isPending, submit button shows loading indicator', () => {
    mockedUseCreateGroup.mockReturnValue(makeMutation({ isPending: true }));
    const { getByTestId } = render(<NewGroup />);
    // Button primitive shows an ActivityIndicator with testID "button-loading-indicator" when loading.
    expect(getByTestId('button-loading-indicator')).toBeTruthy();
  });

  // --- Anti-pattern regression ---
  it('Test 13: source file uses only RN primitives (no web-only DOM)', () => {
    const source = readFileSync(join(__dirname, '..', 'new.tsx'), 'utf-8');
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
    expect(codeOnly).not.toMatch(/\buser_id\b/);
    expect(codeOnly).not.toMatch(/auth\.uid/);
  });
});
