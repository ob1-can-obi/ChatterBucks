import React from 'react';
import { View, Text } from 'react-native';
import { format, isToday, isYesterday, differenceInCalendarDays } from 'date-fns';

export interface TimeSeparatorProps {
  timestamp: Date;
  testID?: string;
}

/**
 * TimeSeparator — time group header per D-02 rules.
 *
 * Format rules (ordered: first match wins):
 *   Today        → "10:47 AM"       (h:mm a — 12-hour with AM/PM)
 *   Yesterday    → "Yesterday"       (verbatim string, UI-SPEC Copywriting Contract)
 *   < 7 days     → "Wednesday"       (EEEE — full weekday name)
 *   Same year    → "July 12"         (MMMM d — month + day)
 *   Older        → "July 12, 2024"   (MMMM d, yyyy — full date)
 */
export function TimeSeparator({ timestamp, testID }: TimeSeparatorProps) {
  let label: string;

  if (isToday(timestamp)) {
    label = format(timestamp, 'h:mm a');
  } else if (isYesterday(timestamp)) {
    label = 'Yesterday';
  } else if (differenceInCalendarDays(new Date(), timestamp) < 7) {
    label = format(timestamp, 'EEEE');
  } else if (timestamp.getFullYear() === new Date().getFullYear()) {
    label = format(timestamp, 'MMMM d');
  } else {
    label = format(timestamp, 'MMMM d, yyyy');
  }

  return (
    <View testID={testID} className="items-center py-sm">
      <Text className="text-label text-text-secondary">{label}</Text>
    </View>
  );
}
