import '@testing-library/jest-native/extend-expect';

// Mock expo-secure-store (SecureStore isn't available in jest environment)
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

// Mock react-native-url-polyfill/auto side-effect
jest.mock('react-native-url-polyfill/auto', () => ({}));

// Silence expected warnings
const originalWarn = console.warn;
console.warn = (...args: unknown[]) => {
  const msg = String(args[0] ?? '');
  if (msg.includes('Require cycle:') || msg.includes('componentWillReceiveProps')) return;
  originalWarn(...args);
};
