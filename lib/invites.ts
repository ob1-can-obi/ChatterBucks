import { CLAIM_URL_PREFIX, INVITE_URL_PREFIX } from '@/lib/constants/config';
import { claimTokenSchema, inviteTokenSchema } from '@/lib/validation/invite';

/**
 * Build the shareable per-placeholder claim link URL from a token (D-13).
 *
 * Defensively validates token shape — a caller with a malformed token has a
 * bug (tokens come from Postgres gen_random_bytes so shape is stable).
 *
 * Consumed by:
 *   - Plan 07 Members-tab "Copy claim link" action
 *   - Plan 05 useAddPlaceholder mutation (returns the URL for immediate copy)
 */
export function buildClaimUrl(token: string): string {
  const parsed = claimTokenSchema.safeParse(token);
  if (!parsed.success) throw new Error('buildClaimUrl: invalid token shape');
  return `${CLAIM_URL_PREFIX}${encodeURIComponent(token)}`;
}

/**
 * Build the shareable reusable group invite link URL from a token (D-09).
 * Same defensive shape check as buildClaimUrl.
 */
export function buildInviteUrl(token: string): string {
  const parsed = inviteTokenSchema.safeParse(token);
  if (!parsed.success) throw new Error('buildInviteUrl: invalid token shape');
  return `${INVITE_URL_PREFIX}${encodeURIComponent(token)}`;
}
