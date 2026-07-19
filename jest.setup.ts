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

// Mock react-native-safe-area-context — SafeAreaView is used in components but the real
// package requires a native SafeAreaProvider in the render tree. Mock returns zero insets
// so useSafeAreaInsets() works in tests without a provider context.
jest.mock('react-native-safe-area-context', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return {
    SafeAreaView: View,
    SafeAreaProvider: View,
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
    useSafeAreaFrame: () => ({ x: 0, y: 0, width: 390, height: 844 }),
    initialWindowMetrics: { insets: { top: 0, right: 0, bottom: 0, left: 0 }, frame: { x: 0, y: 0, width: 390, height: 844 } },
  };
});

// Silence expected warnings
const originalWarn = console.warn;
console.warn = (...args: unknown[]) => {
  const msg = String(args[0] ?? '');
  if (msg.includes('Require cycle:') || msg.includes('componentWillReceiveProps')) return;
  originalWarn(...args);
};

// Phase 2 mocks — chat feature: image picker, image manipulator, netinfo
jest.mock('expo-image-picker', () => ({
  launchCameraAsync: jest.fn(async () => ({
    canceled: false,
    assets: [{ uri: 'file://test-camera.jpg', width: 3000, height: 2000 }],
  })),
  launchImageLibraryAsync: jest.fn(async () => ({
    canceled: false,
    assets: [{ uri: 'file://test-library.jpg', width: 3000, height: 2000 }],
  })),
  MediaTypeOptions: { Images: 'Images' },
  requestCameraPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
}));

jest.mock('expo-image-manipulator', () => ({
  manipulateAsync: jest.fn(async () => ({
    uri: 'file://compressed.jpg',
    width: 2576,
    height: 1717,
  })),
  SaveFormat: { JPEG: 'jpeg', PNG: 'png' },
}));

jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {
    fetch: jest.fn(async () => ({ isConnected: true, isInternetReachable: true })),
    addEventListener: jest.fn(() => () => {}), // returns an unsubscribe fn
  },
  useNetInfo: jest.fn(() => ({ isConnected: true, isInternetReachable: true })),
}));

// expo-image mock — the real package pulls in native module for caching.
// Use a named function (not an arrow that calls React.createElement at jest.mock hoisting time)
// to avoid the "_ReactNativeCSSInterop out-of-scope variable" babel-jest hoisting error.
jest.mock('expo-image', () => ({
  Image: 'Image',
}));
