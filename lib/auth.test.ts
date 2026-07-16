import { requestPasswordReset } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

// jest.mock is hoisted by babel-jest above imports, so this runs before the imports
// resolve @/lib/supabase. Uses jest.requireActual to preserve any other real exports
// from the module while overriding `supabase` with the mocked client below.
jest.mock('@/lib/supabase', () => {
  const actual = jest.requireActual('@/lib/supabase');
  return {
    ...actual,
    supabase: {
      auth: {
        resetPasswordForEmail: jest.fn(),
        signUp: jest.fn(),
        signInWithPassword: jest.fn(),
        signInWithOAuth: jest.fn(),
        signOut: jest.fn(),
        updateUser: jest.fn(),
        onAuthStateChange: jest.fn(() => ({
          data: { subscription: { unsubscribe: jest.fn() } },
        })),
      },
    },
  };
});

describe('lib/auth — requestPasswordReset anti-enumeration (Pitfall 7 + UI-SPEC error line 250 + threat T-01-03-01)', () => {
  const mockedReset = supabase.auth.resetPasswordForEmail as jest.Mock;

  afterEach(() => {
    mockedReset.mockReset();
  });

  it('does not throw when Supabase returns 400 (user not found)', async () => {
    mockedReset.mockResolvedValue({ error: { message: 'User not found', status: 400 } });
    await expect(requestPasswordReset('unknown@test.local')).resolves.toBeUndefined();
  });

  it('does not throw on success (no error)', async () => {
    mockedReset.mockResolvedValue({ error: null });
    await expect(requestPasswordReset('known@test.local')).resolves.toBeUndefined();
  });

  it('DOES throw on non-400 errors (infrastructure failure)', async () => {
    mockedReset.mockResolvedValue({ error: { message: 'Network error', status: 500 } });
    await expect(requestPasswordReset('any@test.local')).rejects.toMatchObject({ status: 500 });
  });

  it('DOES throw on other 4xx errors that are not 400 (e.g., 429 rate limit)', async () => {
    mockedReset.mockResolvedValue({ error: { message: 'Too many requests', status: 429 } });
    await expect(requestPasswordReset('any@test.local')).rejects.toMatchObject({ status: 429 });
  });

  it('passes /reset-password as the redirect path (Pattern 6 + Pitfall 8)', async () => {
    mockedReset.mockResolvedValue({ error: null });
    await requestPasswordReset('a@b.c');
    expect(mockedReset).toHaveBeenCalledWith(
      'a@b.c',
      expect.objectContaining({ redirectTo: expect.stringContaining('/reset-password') }),
    );
  });
});
