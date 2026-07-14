/**
 * App-level config constants derived from environment or platform.
 *
 * Kept as a separate module so Plan 05 mutation hooks (invites) can import URL
 * prefixes without pulling redirect-url's Platform check into every call site.
 */
import { appOrigin } from '@/lib/redirect-url';

export const APP_ORIGIN = appOrigin();

/**
 * Prefix for reusable group invite links (D-09). Final URL shape:
 *   ${INVITE_URL_PREFIX}<token>
 * e.g., https://chatterbucks.app/join/AbC123... or chatterbucks:///join/AbC123...
 */
export const INVITE_URL_PREFIX = `${APP_ORIGIN}/join/`;

/**
 * Prefix for per-placeholder claim links (D-13). Final URL shape:
 *   ${CLAIM_URL_PREFIX}<token>
 */
export const CLAIM_URL_PREFIX = `${APP_ORIGIN}/claim/`;

/**
 * Path for the in-app password reset screen (D-06). Passed via getRedirectUrl()
 * to Supabase Auth's resetPasswordForEmail redirectTo option.
 */
export const RESET_PASSWORD_PATH = '/reset-password';
