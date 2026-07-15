import React from 'react';
import { Banner } from '@/components/primitives/Banner';

export interface OfflineBannerProps {
  /** True when the device has no network connection. Returns null when false. */
  isOffline: boolean;
  testID?: string;
}

/**
 * OfflineBanner — D-07 offline indicator wrapping the Phase 1 Banner primitive.
 *
 * Renders the verbatim UI-SPEC offline copy when isOffline=true.
 * Returns null when isOffline=false (no DOM footprint when online).
 *
 * Copy (UI-SPEC Copywriting Contract — Offline / network states):
 *   "You're offline — messages will send when you reconnect."
 *
 * Banner tone='warning' maps to bg-secondary + text-destructive per Banner.tsx
 * color contract (UI-SPEC Phase 2 Color section).
 *
 * Note on apostrophe: Using a JS expression child {"You're offline — ..."} to avoid
 * ESLint no-unescaped-entities violations on bare apostrophes in JSX text.
 */
export function OfflineBanner({ isOffline, testID }: OfflineBannerProps) {
  if (!isOffline) return null;
  return (
    <Banner tone="warning" testID={testID ?? 'offline-banner'}>
      {"You're offline — messages will send when you reconnect."}
    </Banner>
  );
}
