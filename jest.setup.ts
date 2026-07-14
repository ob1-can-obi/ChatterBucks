import '@testing-library/jest-native/extend-expect';

// Mock expo-secure-store (SecureStore isn't available in jest environment)
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

// Mock react-native-url-polyfill/auto side-effect
jest.mock('react-native-url-polyfill/auto', () => ({}));

// Mock @expo/vector-icons — the real package pulls in expo-font which requires the
// Expo runtime (asset registry, font loader) that isn't available in the Jest env.
// Primitives assert Pressable behavior + accessibilityRole/Label; icons render as
// pass-through null components so tests aren't coupled to icon vendor internals.
jest.mock('@expo/vector-icons', () => ({
  Feather: () => null,
  Ionicons: () => null,
  MaterialIcons: () => null,
}));

// Mock expo-auth-session. In tests Platform.OS defaults to 'ios' (jest-expo preset),
// so lib/redirect-url.ts's makeRedirectUri path is exercised. The real makeRedirectUri
// pulls in expo-linking → expo-constants → requires an app.json manifest, which is not
// available inside the Jest runner. This mock returns a deterministic mock URL so tests
// can assert on the /reset-password suffix.
jest.mock('expo-auth-session', () => ({
  makeRedirectUri: jest.fn(({ path = '' } = {}) => `chatterbucks://${path.replace(/^\//, '')}`),
}));

// Mock expo-clipboard — real module pulls in expo-modules-core native binding which
// isn't available in Jest. Consumers (Plan 01-09 Members / Settings copy-link flows)
// only need to assert that setStringAsync was invoked with the correct URL.
jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn(async () => true),
  getStringAsync: jest.fn(async () => ''),
}));

// Silence expected warnings
const originalWarn = console.warn;
console.warn = (...args: unknown[]) => {
  const msg = String(args[0] ?? '');
  if (msg.includes('Require cycle:') || msg.includes('componentWillReceiveProps')) return;
  originalWarn(...args);
};
