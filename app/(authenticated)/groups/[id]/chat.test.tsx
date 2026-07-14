import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import { readFileSync } from 'fs';
import { join } from 'path';
import { render } from '@/test-utils/render';

jest.mock('expo-router', () => ({
  router: { replace: jest.fn(), push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({ id: 'abc' }),
}));

// eslint-disable-next-line import/first
import Chat from '@/app/(authenticated)/groups/[id]/chat';
// eslint-disable-next-line import/first
import { router } from 'expo-router';

describe('Chat empty state (D-08, UI-SPEC lines 163-170)', () => {
  beforeEach(() => {
    (router.push as jest.Mock).mockReset();
  });

  it('Test C1: renders verbatim UI-SPEC heading "No messages yet"', () => {
    const { getByText } = render(<Chat />);
    expect(getByText('No messages yet')).toBeTruthy();
  });

  it('Test C2: renders verbatim UI-SPEC body copy', () => {
    const { getByText } = render(<Chat />);
    expect(
      getByText(
        "Once your group has members, you'll chat here about who paid for what — and the ledger keeps itself up to date.",
      ),
    ).toBeTruthy();
  });

  it('Test C3: primary CTA label is "Invite people"', () => {
    const { getByText } = render(<Chat />);
    expect(getByText('Invite people')).toBeTruthy();
  });

  it('Test C4: secondary link label is "Add someone by name"', () => {
    const { getByText } = render(<Chat />);
    expect(getByText('Add someone by name')).toBeTruthy();
  });

  it('Test C5: tapping Invite people navigates to /groups/{id}/members', () => {
    const { getByText } = render(<Chat />);
    fireEvent.press(getByText('Invite people'));
    expect(router.push).toHaveBeenCalledWith('/groups/abc/members');
  });

  it('Test C6: tapping Add someone by name navigates to /groups/{id}/members', () => {
    const { getByText } = render(<Chat />);
    fireEvent.press(getByText('Add someone by name'));
    expect(router.push).toHaveBeenCalledWith('/groups/abc/members');
  });

  it('Test A1: source file uses only RN primitives (no web-only DOM)', () => {
    const source = readFileSync(join(__dirname, 'chat.tsx'), 'utf-8');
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
});
