import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import { readFileSync } from 'fs';
import { join } from 'path';
import { render } from '@/test-utils/render';

// Mock @shopify/flash-list — the ESM entry can't be transformed by the default
// jest-expo preset's transformIgnorePatterns (adding it there breaks expo-modules-core;
// see jest.config.js comment). Provide a FlatList-shaped stand-in so RTL can render rows.
jest.mock('@shopify/flash-list', () => {
  const React = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  return {
    FlashList: ({
      data,
      renderItem,
      keyExtractor,
    }: {
      data: unknown[];
      renderItem: (info: { item: unknown; index: number }) => React.ReactElement;
      keyExtractor?: (item: unknown, index: number) => string;
    }) =>
      React.createElement(
        View,
        { testID: 'flash-list' },
        data.map((item, index) =>
          React.createElement(
            View,
            { key: keyExtractor ? keyExtractor(item, index) : String(index) },
            renderItem({ item, index }),
          ),
        ),
      ),
  };
});

// Mock hooks
jest.mock('@/lib/hooks/useGroups', () => ({
  useGroups: jest.fn(),
}));

// Mock useProfile — supplies the D-21 header Avatar with display_name/avatar_url.
// (The plan's <interfaces> block referenced `useAuthStore((s) => s.profile)`, but
// the shipped authStore has no `profile` field — useProfile is the corresponding
// hook from Plan 01-06 that exposes users.display_name + users.avatar_url.)
jest.mock('@/lib/hooks/useProfile', () => ({
  useProfile: jest.fn(),
}));

// Mock router
jest.mock('expo-router', () => ({
  router: { replace: jest.fn(), push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({}),
}));

// eslint-disable-next-line import/first
import Groups from '@/app/(authenticated)/index';
// eslint-disable-next-line import/first
import { useGroups } from '@/lib/hooks/useGroups';
// eslint-disable-next-line import/first
import { useProfile } from '@/lib/hooks/useProfile';
// eslint-disable-next-line import/first
import { router } from 'expo-router';

const mockedUseGroups = useGroups as jest.MockedFunction<typeof useGroups>;
const mockedUseProfile = useProfile as jest.MockedFunction<typeof useProfile>;

describe('Groups list screen (GRP-06, D-18, D-21, D-01 empty state)', () => {
  beforeEach(() => {
    // Default profile
    mockedUseProfile.mockReturnValue({
      data: { id: 'u1', display_name: 'Alice', avatar_url: null },
      isLoading: false,
    } as unknown as ReturnType<typeof useProfile>);
    (router.push as jest.Mock).mockReset();
    (router.replace as jest.Mock).mockReset();
  });

  // --- Loading + error states ---
  it('Test 1: renders a loading indicator when useGroups is loading', () => {
    mockedUseGroups.mockReturnValue({
      data: undefined,
      isLoading: true,
      error: null,
    } as unknown as ReturnType<typeof useGroups>);
    const { queryByText, getByTestId } = render(<Groups />);
    // Loading indicator (Text "Loading…")
    expect(getByTestId('groups-loading')).toBeTruthy();
    // No empty state, no rows
    expect(queryByText('No groups yet')).toBeNull();
  });

  it('Test 2: renders the verbatim UI-SPEC line 258 network-failure copy on error', () => {
    mockedUseGroups.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('network down'),
    } as unknown as ReturnType<typeof useGroups>);
    const { getByText } = render(<Groups />);
    expect(
      getByText("Can't reach ChatterBucks right now. Check your connection and try again."),
    ).toBeTruthy();
  });

  // --- Empty state (D-01) ---
  it('Test 3: renders EmptyState with verbatim UI-SPEC copy on empty data', () => {
    mockedUseGroups.mockReturnValue({
      data: [],
      isLoading: false,
      error: null,
    } as unknown as ReturnType<typeof useGroups>);
    const { getByText } = render(<Groups />);
    expect(getByText('No groups yet')).toBeTruthy();
    expect(
      getByText('Create your first group to start splitting expenses with friends.'),
    ).toBeTruthy();
    expect(getByText('Create a group')).toBeTruthy();
  });

  it('Test 4: tapping the Create a group CTA calls router.push("/groups/new")', () => {
    mockedUseGroups.mockReturnValue({
      data: [],
      isLoading: false,
      error: null,
    } as unknown as ReturnType<typeof useGroups>);
    const { getByText } = render(<Groups />);
    fireEvent.press(getByText('Create a group'));
    expect(router.push).toHaveBeenCalledWith('/groups/new');
  });

  // --- Populated state (D-18) ---
  const twoGroups = [
    {
      id: 'g1',
      name: 'Trip to Japan',
      settlement_currency: 'JPY',
      updated_at: '2026-07-14T12:00:00Z',
      group_members: [{ count: 4 }],
    },
    {
      id: 'g2',
      name: 'Roommates',
      settlement_currency: 'USD',
      updated_at: '2026-07-10T09:00:00Z',
      group_members: [{ count: 2 }],
    },
  ];

  it('Test 5+6+7: renders two ListRows in server order with primary/secondary/currency Pill', () => {
    mockedUseGroups.mockReturnValue({
      data: twoGroups,
      isLoading: false,
      error: null,
    } as unknown as ReturnType<typeof useGroups>);
    const { getByText, getAllByRole } = render(<Groups />);
    // First row (already sorted by hook)
    expect(getByText('Trip to Japan')).toBeTruthy();
    expect(getByText('4 members')).toBeTruthy();
    expect(getByText('JPY')).toBeTruthy();
    // Second row
    expect(getByText('Roommates')).toBeTruthy();
    expect(getByText('2 members')).toBeTruthy();
    expect(getByText('USD')).toBeTruthy();
    // At least the two row buttons (plus header profile button)
    const buttons = getAllByRole('button');
    expect(buttons.length).toBeGreaterThanOrEqual(2);
  });

  it('Test 8: tapping a group row calls router.push("/groups/g1/chat") (D-08 default landing)', () => {
    mockedUseGroups.mockReturnValue({
      data: twoGroups,
      isLoading: false,
      error: null,
    } as unknown as ReturnType<typeof useGroups>);
    const { getByText } = render(<Groups />);
    fireEvent.press(getByText('Trip to Japan'));
    expect(router.push).toHaveBeenCalledWith('/groups/g1/chat');
  });

  it('Test 9: header shows "Groups" title and profile Avatar in rightSlot that navigates to /profile (D-21)', () => {
    mockedUseGroups.mockReturnValue({
      data: twoGroups,
      isLoading: false,
      error: null,
    } as unknown as ReturnType<typeof useGroups>);
    const { getByText, getByTestId } = render(<Groups />);
    expect(getByText('Groups')).toBeTruthy();
    const profileBtn = getByTestId('groups-profile-button');
    fireEvent.press(profileBtn);
    expect(router.push).toHaveBeenCalledWith('/profile');
  });

  // --- Anti-pattern regressions (source-file greps) ---
  it('Test 10: source file contains no client-side .sort( on the groups array', () => {
    const source = readFileSync(
      join(__dirname, '..', 'index.tsx'),
      'utf-8',
    );
    // Strip comments to avoid false positives from JSDoc mentions.
    const stripped = source
      .split('\n')
      .filter((l) => !l.trim().startsWith('//') && !l.trim().startsWith('*'))
      .join('\n');
    expect(stripped).not.toMatch(/\.sort\(/);
  });

  it('Test 11: source file uses only RN primitives (no web-only DOM)', () => {
    const source = readFileSync(
      join(__dirname, '..', 'index.tsx'),
      'utf-8',
    );
    // Strip JSDoc / line comments so we only inspect executable code
    // (Shared Pattern 2 forbids client-side user_id filters in code, not in
    // explanatory comments that document the pattern).
    const codeOnly = source
      .replace(/\/\*[\s\S]*?\*\//g, '') // block comments (JSDoc)
      .split('\n')
      .filter((l) => !l.trim().startsWith('//'))
      .join('\n');
    expect(codeOnly).not.toMatch(/<div\b/);
    expect(codeOnly).not.toMatch(/<span\b/);
    expect(codeOnly).not.toMatch(/<p[\s>]/);
    expect(codeOnly).not.toMatch(/\bwindow\./);
    expect(codeOnly).not.toMatch(/\bdocument\./);
    // No client-side user_id filter (Shared Pattern 2)
    expect(codeOnly).not.toMatch(/\buser_id\b/);
    expect(codeOnly).not.toMatch(/auth\.uid/);
  });
});
