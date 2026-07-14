import React from 'react';
import { View } from 'react-native';
import { render } from '@testing-library/react-native';

describe('NativeWind smoke test (Wave 0 regression guard per RESEARCH.md Pitfall 9)', () => {
  it('applies className styles to React Native primitives', () => {
    const { getByTestId } = render(
      <View testID="smoke" className="bg-red-500 h-10" />
    );
    const node = getByTestId('smoke');
    // NativeWind resolves className → style prop. If Babel/Metro/Tailwind config is broken,
    // className is silently dropped and style is empty/undefined.
    const style = Array.isArray(node.props.style) ? Object.assign({}, ...node.props.style) : node.props.style;
    expect(style).toBeDefined();
    expect(style).not.toBeNull();
    // The compiled style should include a backgroundColor OR a height — proof className was resolved
    const hasStyle = style && (style.backgroundColor !== undefined || style.height !== undefined);
    expect(hasStyle).toBe(true);
  });

  it('applies semantic accent color from tailwind.config.js', () => {
    const { getByTestId } = render(
      <View testID="accent" className="bg-accent" />
    );
    const node = getByTestId('accent');
    const style = Array.isArray(node.props.style) ? Object.assign({}, ...node.props.style) : node.props.style;
    expect(style?.backgroundColor).toBe('#007AFF');
  });
});
