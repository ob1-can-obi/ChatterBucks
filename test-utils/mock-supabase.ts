/**
 * Minimal Supabase client mock for unit tests. Query hooks and mutation hooks
 * are tested against this shape rather than a live Supabase instance.
 * Extend the returned chain per test as needed.
 */
export type MockResult<T = unknown> = { data: T | null; error: { message: string; status?: number } | null };

export function makeMockSupabase(overrides: {
  from?: (table: string) => unknown;
  rpc?: (fn: string, args?: unknown) => Promise<MockResult>;
  auth?: unknown;
  channel?: (_name: string) => unknown;
  removeChannel?: (channel: unknown) => Promise<string>;
  storage?: unknown;
} = {}) {
  const defaultFrom = (_table: string) => ({
    select: () => ({
      eq: () => ({ single: async () => ({ data: null, error: null }) }),
      order: () => ({ then: (cb: (r: MockResult<[]>) => unknown) => cb({ data: [], error: null }) }),
      is: () => ({ is: () => ({ single: async () => ({ data: null, error: null }) }) }),
    }),
    insert: () => ({ select: () => ({ single: async () => ({ data: { id: 'mock-id' }, error: null }) }) }),
    update: () => ({ eq: () => ({ then: (cb: (r: MockResult) => unknown) => cb({ data: null, error: null }) }) }),
    delete: () => ({ eq: () => ({ then: (cb: (r: MockResult) => unknown) => cb({ data: null, error: null }) }) }),
  });

  const defaultAuth = {
    signUp: jest.fn(async () => ({ data: { user: { id: 'test-user' } }, error: null })),
    signInWithPassword: jest.fn(async () => ({ data: { session: { access_token: 't' } }, error: null })),
    signInWithOAuth: jest.fn(async () => ({ data: { url: 'https://google.com' }, error: null })),
    signOut: jest.fn(async () => ({ error: null })),
    getUser: jest.fn(async () => ({ data: { user: { id: 'test-user', email_confirmed_at: null } }, error: null })),
    getSession: jest.fn(async () => ({ data: { session: null }, error: null })),
    updateUser: jest.fn(async () => ({ data: { user: { id: 'test-user' } }, error: null })),
    resetPasswordForEmail: jest.fn(async () => ({ data: {}, error: null })),
    onAuthStateChange: jest.fn(() => ({ data: { subscription: { unsubscribe: jest.fn() } } })),
  };

  const defaultChannel = (_name: string) => ({
    on: jest.fn().mockReturnThis(),
    subscribe: jest.fn().mockReturnThis(),
    unsubscribe: jest.fn(async () => 'ok'),
  });

  const defaultStorage = {
    from: jest.fn((_bucket: string) => ({
      upload: jest.fn(async () => ({ data: { path: 'test-path' }, error: null })),
      createSignedUrl: jest.fn(async () => ({ data: { signedUrl: 'https://signed.example/test.jpg' }, error: null })),
      remove: jest.fn(async () => ({ data: [], error: null })),
    })),
  };

  const defaultRemoveChannel = jest.fn(async () => 'ok');

  return {
    from: overrides.from ?? defaultFrom,
    rpc: overrides.rpc ?? (async () => ({ data: null, error: null })),
    auth: overrides.auth ?? defaultAuth,
    channel: overrides.channel ?? defaultChannel,
    removeChannel: overrides.removeChannel ?? defaultRemoveChannel,
    storage: overrides.storage ?? defaultStorage,
  };
}
