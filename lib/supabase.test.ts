import { setSessionVerified, _getVerifiedFlagForTest } from '@/lib/supabase';

describe('lib/supabase — conditional storage adapter (D-05, Pattern 2)', () => {
  afterEach(() => {
    // Reset to default (unverified) after each test to avoid cross-test bleed.
    setSessionVerified(false);
  });

  it('starts with verifiedFlag=false (unverified)', () => {
    expect(_getVerifiedFlagForTest()).toBe(false);
  });

  it('setSessionVerified(true) flips the flag to verified (SecureStore/localStorage backend)', () => {
    setSessionVerified(true);
    expect(_getVerifiedFlagForTest()).toBe(true);
  });

  it('setSessionVerified(false) resets the flag back to unverified (memory Map backend)', () => {
    setSessionVerified(true);
    setSessionVerified(false);
    expect(_getVerifiedFlagForTest()).toBe(false);
  });

  it('multiple flip cycles are stable', () => {
    for (let i = 0; i < 5; i += 1) {
      setSessionVerified(true);
      expect(_getVerifiedFlagForTest()).toBe(true);
      setSessionVerified(false);
      expect(_getVerifiedFlagForTest()).toBe(false);
    }
  });

  // Full storage-adapter routing behavior (writing to SecureStore vs memory Map on setItem)
  // requires deep Supabase-client mocking; the flag-transition behavior above is the minimum
  // viable TDD guard. Full integration verified via Maestro E2E in Plan 09.
});
