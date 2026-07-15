import { LinkifyIt } from 'linkify-it';

/**
 * URL detection for message body rendering (CHAT-03, D-19).
 *
 * Detects only http:// and https:// prefixed URLs per D-19 ("basic http/https prefix match").
 * Bare domain detection is deliberately DISABLED to avoid false positives on things like
 * "email me at name@example.com" or "see file.txt in the repo".
 */

export interface LinkMatch {
  /** Start index in the source string (inclusive). */
  start: number;
  /** End index in the source string (exclusive — string.slice(start, end) === url). */
  end: number;
  /** The matched URL string. */
  url: string;
}

// Single shared instance — LinkifyIt is stateless after construction; safe to reuse.
// Disable fuzzy matching per D-19: only explicit http:// or https:// prefixes match.
// This prevents "example.com" from becoming a clickable link (IP privacy risk on tap).
const linkify = new LinkifyIt({ fuzzyLink: false, fuzzyIP: false, fuzzyEmail: false });

export function detectLinks(text: string | null | undefined): LinkMatch[] {
  if (!text) return [];
  const matches = linkify.match(text);
  if (!matches) return [];
  return matches
    .filter((m) => m.schema === 'http:' || m.schema === 'https:')
    .map((m) => ({ start: m.index, end: m.lastIndex, url: m.url }));
}
