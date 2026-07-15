import React from 'react';
import { readFileSync } from 'fs';
import { join } from 'path';
import { render } from '@/test-utils/render';

// eslint-disable-next-line import/first
import Ledger from '@/app/(authenticated)/groups/[id]/ledger';

describe('Ledger stub screen (defense-in-depth for direct URL entry)', () => {
  it('Test G1: renders verbatim "Coming soon in Phase 3" text', () => {
    const { getByText } = render(<Ledger />);
    expect(getByText('Coming soon in Phase 3')).toBeTruthy();
  });

  it('Test G2: does not crash / does not redirect', () => {
    const { toJSON } = render(<Ledger />);
    expect(toJSON()).not.toBeNull();
  });

  it('Test A1: source file uses only RN primitives (no web-only DOM)', () => {
    const source = readFileSync(join(__dirname, '..', 'ledger.tsx'), 'utf-8');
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
