import React from 'react';
import { render } from '@testing-library/react-native';
import { setupAllComponents } from 'react-native-css-interop/dist/test';

setupAllComponents();

// Override the global Feather mock with a more granular one that exposes name + testID
jest.mock('@expo/vector-icons', () => ({
  Feather: ({ name, testID }: { name: string; testID?: string }) =>
    require('react').createElement('feather-icon-mock', { 'data-name': name, testID }),
}));

import { AiMessageDecoration } from './AiMessageDecoration';

describe('AiMessageDecoration', () => {
  it('Test 1: renders Feather cpu icon with testID "ai-decoration-icon"', () => {
    const { getByTestId } = render(<AiMessageDecoration />);
    const icon = getByTestId('ai-decoration-icon');
    expect(icon.props['data-name']).toBe('cpu');
  });

  it('Test 2: senderLabel prop defaults to "ChatterBucks AI" when omitted', () => {
    const { getByText } = render(<AiMessageDecoration />);
    expect(getByText('ChatterBucks AI')).toBeTruthy();
  });

  it('Test 3: senderLabel prop when provided overrides default', () => {
    const { getByText, queryByText } = render(
      <AiMessageDecoration senderLabel="Custom AI Bot" />,
    );
    expect(getByText('Custom AI Bot')).toBeTruthy();
    expect(queryByText('ChatterBucks AI')).toBeNull();
  });

  it('Test 4: renders text at text-label + text-text-secondary', () => {
    const { getByText } = render(<AiMessageDecoration />);
    const labelEl = getByText('ChatterBucks AI');
    expect(labelEl.props.className).toContain('text-label');
    expect(labelEl.props.className).toContain('text-text-secondary');
  });
});
