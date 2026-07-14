import { z } from 'zod';

/**
 * Token shape: gen_random_bytes(24) → base64 = 32 chars (24 bytes align cleanly
 * so no padding). Allow 20-64 for tolerance across URL-safe base64 variants
 * (which include '-' and '_' in place of '+' and '/', and may pad with '=').
 *
 * The upper bound (64) accommodates future entropy bumps without a validation
 * bump; the lower bound (20) rejects obviously-truncated input.
 */
const TOKEN_REGEX = /^[A-Za-z0-9+/\-_=]{20,64}$/;

/**
 * Per-placeholder claim link token (D-13). Route: /claim/:token
 */
export const claimTokenSchema = z.string().regex(TOKEN_REGEX, 'Invalid claim token.');

/**
 * Reusable group invite link token (D-09). Route: /join/:token
 */
export const inviteTokenSchema = z.string().regex(TOKEN_REGEX, 'Invalid invite token.');
