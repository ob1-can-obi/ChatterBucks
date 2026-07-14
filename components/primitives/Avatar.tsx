import React from 'react';
import { View, Text, Image } from 'react-native';

export type AvatarSize = 'sm' | 'md' | 'lg';

export interface AvatarProps {
  name: string;
  imageUrl?: string;
  size?: AvatarSize;
  testID?: string;
}

/**
 * Avatar — circle avatar with initials fallback per UI-SPEC.md Component Inventory
 * (line 319) and CONTEXT.md D-02 initials-avatar behavior.
 *
 * Size mapping (per UI-SPEC.md Spacing lines 33-45):
 *   sm — 32px (w-8 h-8)   — inline chat/message avatars (future)
 *   md — 44px (w-11 h-11) — DEFAULT — Members list rows (D-20) — 44px = min touch
 *   lg — 64px (w-16 h-16) — profile / claim confirm screens
 *
 * When `imageUrl` is provided, renders an <Image> filling the circle; the
 * text-initials branch is skipped entirely (verified by RTL test).
 *
 * accessibilityRole='image' — screen readers announce "Avatar for {name}"
 * regardless of whether the visual is initials or a photo.
 */

const sizeClass: Record<AvatarSize, string> = {
  sm: 'w-8 h-8',
  md: 'w-11 h-11',
  lg: 'w-16 h-16',
};

const initialsTextClass: Record<AvatarSize, string> = {
  sm: 'text-label',
  md: 'text-body',
  lg: 'text-heading',
};

function initialsFor(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0]!.charAt(0).toUpperCase();
  return (words[0]!.charAt(0) + words[1]!.charAt(0)).toUpperCase();
}

export function Avatar({ name, imageUrl, size = 'md', testID }: AvatarProps) {
  const dim = sizeClass[size];
  const a11yLabel = `Avatar for ${name}`;

  if (imageUrl) {
    return (
      <View
        testID={testID}
        className={`${dim} rounded-full bg-secondary overflow-hidden`}
        accessibilityRole="image"
        accessibilityLabel={a11yLabel}
      >
        <Image source={{ uri: imageUrl }} className="w-full h-full" />
      </View>
    );
  }

  return (
    <View
      testID={testID}
      className={`${dim} rounded-full bg-secondary items-center justify-center`}
      accessibilityRole="image"
      accessibilityLabel={a11yLabel}
    >
      <Text className={`${initialsTextClass[size]} text-text-primary font-semibold`}>
        {initialsFor(name)}
      </Text>
    </View>
  );
}
