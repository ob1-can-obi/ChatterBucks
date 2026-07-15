import React from 'react';
import { render, screen } from '@/test-utils/render';
import { subDays, subYears, setHours, setMinutes, subMonths } from 'date-fns';
import { Text } from 'react-native';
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
    render(<TimeSeparator timestamp={todayAt1047} />);
    expect(screen.getByText('10:47 AM')).toBeTruthy();
  });

  it('Test 2: timestamp === yesterday renders exact string "Yesterday"', () => {
    render(<TimeSeparator timestamp={yesterday} />);
    expect(screen.getByText('Yesterday')).toBeTruthy();
  });

  it('Test 3: timestamp 3 days ago renders weekday name', () => {
    render(<TimeSeparator timestamp={threeDaysAgo} />);
    // Should render a weekday name (format EEEE)
    const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const expectedDay = weekdays[threeDaysAgo.getDay()]!;
    expect(screen.getByText(expectedDay)).toBeTruthy();
  });

  it('Test 4: timestamp 3 months ago (same year) renders "MMMM d" format', () => {
    render(<TimeSeparator timestamp={threeMonthsAgo} />);
    const months = ['January', 'February', 'March', 'April', 'May', 'June',
                    'July', 'August', 'September', 'October', 'November', 'December'];
    const expectedMonth = months[threeMonthsAgo.getMonth()]!;
    const expectedDay = threeMonthsAgo.getDate().toString();
    expect(screen.getByText(`${expectedMonth} ${expectedDay}`)).toBeTruthy();
  });

  it('Test 5: timestamp 2 years ago renders "MMMM d, yyyy" format', () => {
    render(<TimeSeparator timestamp={twoYearsAgo} />);
    const months = ['January', 'February', 'March', 'April', 'May', 'June',
                    'July', 'August', 'September', 'October', 'November', 'December'];
    const expectedMonth = months[twoYearsAgo.getMonth()]!;
    const expectedDay = twoYearsAgo.getDate().toString();
    const expectedYear = twoYearsAgo.getFullYear().toString();
    expect(screen.getByText(`${expectedMonth} ${expectedDay}, ${expectedYear}`)).toBeTruthy();
  });

  it('Test 6: text uses text-label + text-text-secondary + centered container', () => {
    render(<TimeSeparator timestamp={yesterday} testID="time-sep" />);
    const root = screen.getByTestId('time-sep');
    expect(String(root.props.className ?? '')).toContain('items-center');
    const textEl = screen.getByText('Yesterday');
    expect(String(textEl.props.className ?? '')).toContain('text-label');
    expect(String(textEl.props.className ?? '')).toContain('text-text-secondary');
  });
});
