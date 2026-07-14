import { makeRedirectUri } from 'expo-auth-session';
import { Platform } from 'react-native';

/**
 * Builds a redirect URL that works on web (uses window.location.origin) and native
 * (uses expo-auth-session's makeRedirectUri).
 *
 * Used for:
 *   - password reset (`getRedirectUrl('/reset-password')` → email → in-app screen)
 *   - Google OAuth callback (`getRedirectUrl('/')` → post-auth landing)
 *   - Invite/claim link construction is done via `appOrigin()` + a hard-coded prefix
 *
 * Pattern 6 (RESEARCH.md lines 632-677, Shared Pattern 10 in PATTERNS.md).
 */
export function getRedirectUrl(path: string): string {
  if (Platform.OS === 'web') {
    // On web, use the current origin. `window` is defined only on web — Platform.OS guards it.
    // eslint-disable-next-line no-restricted-syntax
    return `${window.location.origin}${path}`;
  }
  return makeRedirectUri({ path });
}

/**
 * Base origin for constructing outbound invite links (e.g., for /claim/:token URLs shared via SMS).
 * On web this is `window.location.origin`; on native, defaults to the configured Expo scheme URL.
 *
 * Consumed by lib/constants/config.ts to build INVITE_URL_PREFIX and CLAIM_URL_PREFIX.
 */
export function appOrigin(): string {
  if (Platform.OS === 'web') {
    // eslint-disable-next-line no-restricted-syntax
    return window.location.origin;
  }
  return makeRedirectUri({ path: '' });
}
