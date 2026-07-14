import { Platform, Share as RNShare } from 'react-native';
import * as Clipboard from 'expo-clipboard';

/**
 * Cross-platform share helper — Plan 01-09 Task 1.
 *
 * Behavior matrix (single source of truth for every "share this claim/invite link"
 * surface in Phase 1):
 *
 *   - Web + browser supports `navigator.share` (mobile Safari, mobile Chrome):
 *       delegate to the native browser share sheet.
 *   - Web + `navigator.share` absent (desktop Firefox, older browsers):
 *       fall back to `Clipboard.setStringAsync(opts.url ?? opts.message)`.
 *   - Native (iOS, Android): delegate to react-native `Share.share`.
 *
 * Cross-platform discipline (Shared Pattern 8 / Pitfall 10): the ONLY reference to
 * `navigator` in this codebase (apart from the `lib/redirect-url.ts` accessor for
 * `window.location.origin`) lives here, scoped inside a `Platform.OS === 'web'`
 * guard, with an `eslint-disable-next-line no-restricted-syntax` on the line
 * that reads it. Any other `.tsx` in the app that reaches for `navigator.*`
 * SHOULD instead call `share()` from this module.
 *
 * Return shape:
 *   { shared: true, method: 'native' }    — user completed the native share
 *   { shared: false, method: 'native' }   — user cancelled or share was rejected
 *   { shared: true, method: 'clipboard' } — fallback clipboard copy succeeded on web
 */

export type ShareOptions = {
  title?: string;
  message: string;
  url?: string;
};

export type ShareResult = {
  shared: boolean;
  method: 'native' | 'clipboard';
};

export async function share(opts: ShareOptions): Promise<ShareResult> {
  if (Platform.OS === 'web') {
    // eslint-disable-next-line no-restricted-syntax -- Only guarded web-only branch; see Pitfall 10 discipline note above.
    const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { share?: (data: ShareData) => Promise<void> }) : undefined;
    if (nav?.share) {
      try {
        await nav.share({ title: opts.title, text: opts.message, url: opts.url });
        return { shared: true, method: 'native' };
      } catch {
        // AbortError (user cancelled) or NotAllowedError — treat as not shared.
        return { shared: false, method: 'native' };
      }
    }
    // Fallback: copy the URL (preferred) or message to clipboard so the user can
    // paste into their messenger of choice.
    await Clipboard.setStringAsync(opts.url ?? opts.message);
    return { shared: true, method: 'clipboard' };
  }

  try {
    const result = await RNShare.share({
      message: opts.message,
      title: opts.title,
      url: opts.url,
    });
    return { shared: result.action === RNShare.sharedAction, method: 'native' };
  } catch {
    return { shared: false, method: 'native' };
  }
}
