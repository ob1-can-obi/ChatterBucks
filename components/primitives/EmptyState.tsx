import React from 'react';
import { View, Text, Pressable } from 'react-native';

export interface EmptyStateProps {
  heading: string;
  body: string;
  primaryCTA?: { label: string; onPress: () => void };
  secondaryLink?: { label: string; onPress: () => void };
  testID?: string;
}

/**
 * EmptyState — heading + body + primaryCTA + optional secondaryLink per
 * UI-SPEC.md Component Inventory (line 326).
 *
 * Direct consumers:
 *   - D-01 empty Groups list ("No groups yet — Create your first group…")
 *   - D-08 empty in-group Chat ("Start the conversation — Add an expense or…")
 *   - Members view alternative "Add someone by name" secondary link path
 *
 * Heading uses text-display (28px semibold per UI-SPEC.md line 63) to be
 * genuinely welcoming rather than a small header. Body uses text-body with
 * text-text-secondary for the muted subtitle voice.
 *
 * Primary CTA: bg-accent Pressable (44px min-touch) — this is the app-blessed
 * accent button style, deliberately NOT delegated to the Button primitive so
 * EmptyState can control the vertical rhythm (mb-md/mb-xl) without the caller
 * threading style/layout knobs.
 */

export function EmptyState({
  heading,
  body,
  primaryCTA,
  secondaryLink,
  testID,
}: EmptyStateProps) {
  return (
    <View
      testID={testID}
      className="flex-1 items-center justify-center px-md py-2xl"
    >
      <Text className="text-display text-text-primary text-center mb-md">{heading}</Text>
      <Text className="text-body text-text-secondary text-center mb-xl">{body}</Text>
      {primaryCTA ? (
        <Pressable
          onPress={primaryCTA.onPress}
          accessibilityRole="button"
          accessibilityLabel={primaryCTA.label}
          className="min-h-touch bg-accent rounded-md px-lg justify-center items-center"
        >
          <Text className="text-body text-dominant font-semibold">{primaryCTA.label}</Text>
        </Pressable>
      ) : null}
      {secondaryLink ? (
        <Pressable
          onPress={secondaryLink.onPress}
          accessibilityRole="link"
          accessibilityLabel={secondaryLink.label}
          className="min-h-touch justify-center items-center mt-md"
        >
          <Text className="text-body text-accent">{secondaryLink.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
