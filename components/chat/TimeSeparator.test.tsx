import React from 'react';
import { render } from '@testing-library/react-native';
import { setupAllComponents } from 'react-native-css-interop/dist/test';
import { subDays, subYears, setHours, setMinutes, subMonths } from 'date-fns';

setupAllComponents();

import { TimeSeparator } from './TimeSeparator';

// Fix "now" by using consistent dates
// today at 10:47 AM
const todayAt1047 = setMinutes(setHours(new Date(), 10), 47);
const yesterday = subDays(new Date(), 1);
const threeDaysAgo = subDays(new Date(), 3);
const threeMonthsAgo = subMonths(new Date(), 3);
const twoYearsAgo = subYears(new Date(), 2);

describe('TimeSeparator', () => {
  it('Test 1: timestamp === today renders 12-hour time with AM/PM (e.g. "10:47 AM")', () => {
    const { getByText } = render(<TimeSeparator timestamp={todayAt1047} />);
    // Should render "10:47 AM"
    expect(getByText('10:47 AM')).toBeTruthy();
  });

  it('Test 2: timestamp === yesterday renders exact string "Yesterday"', () => {
    const { getByText } = render(<TimeSeparator timestamp={yesterday} />);
    expect(getByText('Yesterday')).toBeTruthy();
  });

  it('Test 3: timestamp 3 days ago renders weekday name', () => {
    const { getByText } = render(<TimeSeparator timestamp={threeDaysAgo} />);
    // Should render a weekday name (format EEEE)
    const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const expectedDay = weekdays[threeDaysAgo.getDay()]!;
    expect(getByText(expectedDay)).toBeTruthy();
  });

  it('Test 4: timestamp 3 months ago (same year) renders "MMMM d" format (e.g. "April 14")', () => {
    const { getByText } = render(<TimeSeparator timestamp={threeMonthsAgo} />);
    const months = ['January', 'February', 'March', 'April', 'May', 'June',
                    'July', 'August', 'September', 'October', 'November', 'December'];
    const expectedMonth = months[threeMonthsAgo.getMonth()]!;
    const expectedDay = threeMonthsAgo.getDate().toString();
    const text = getByText(`${expectedMonth} ${expectedDay}`);
    expect(text).toBeTruthy();
  });

  it('Test 5: timestamp 2 years ago renders "MMMM d, yyyy" format (e.g. "July 12, 2024")', () => {
    const { getByText } = render(<TimeSeparator timestamp={twoYearsAgo} />);
    const months = ['January', 'February', 'March', 'April', 'May', 'June',
                    'July', 'August', 'September', 'October', 'November', 'December'];
    const expectedMonth = months[twoYearsAgo.getMonth()]!;
    const expectedDay = twoYearsAgo.getDate().toString();
    const expectedYear = twoYearsAgo.getFullYear().toString();
    const text = getByText(`${expectedMonth} ${expectedDay}, ${expectedYear}`);
    expect(text).toBeTruthy();
  });

  it('Test 6: text uses text-label + text-text-secondary + centered container', () => {
    const { getByTestId } = render(<TimeSeparator timestamp={yesterday} testID="time-sep" />);
    const root = getByTestId('time-sep');
    expect(root.props.className).toContain('items-center');
    // Find the Text inside and check its className
    const textEl = root.findByType(require('react-native').Text);
    expect(textEl.props.className).toContain('text-label');
    expect(textEl.props.className).toContain('text-text-secondary');
  });
});
