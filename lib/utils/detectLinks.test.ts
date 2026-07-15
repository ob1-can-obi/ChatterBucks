import { detectLinks } from './detectLinks';

describe('detectLinks', () => {
  it('Test 1: detects a single https URL with correct start/end/url', () => {
    const result = detectLinks('hello https://example.com world');
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      start: 6,
      end: 25,
      url: 'https://example.com',
    });
  });

  it('Test 2: returns [] for a string with no links', () => {
    const result = detectLinks('no links here');
    expect(result).toEqual([]);
  });

  it('Test 3: returns 2 matches for a string with two URLs', () => {
    const result = detectLinks('two: http://a.com and https://b.com');
    expect(result).toHaveLength(2);
  });

  it('Test 4: trailing punctuation is excluded from the URL (linkify-it default)', () => {
    const result = detectLinks('trailing: https://example.com.');
    expect(result).toHaveLength(1);
    expect(result[0].url).toBe('https://example.com');
    // The trailing dot must NOT be part of the URL
    expect(result[0].url.endsWith('.')).toBe(false);
  });

  it('Test 5: bare domain without http:// prefix returns [] (fuzzyLink disabled per D-19)', () => {
    const result = detectLinks('bare domain example.com');
    expect(result).toEqual([]);
  });

  it('Test 6: empty string returns []', () => {
    const result = detectLinks('');
    expect(result).toEqual([]);
  });

  it('Test 7: null/undefined input returns [] (defensive for image-only messages)', () => {
    expect(detectLinks(null as unknown as string)).toEqual([]);
    expect(detectLinks(undefined as unknown as string)).toEqual([]);
  });
});
