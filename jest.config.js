/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/$1',
  },
  testPathIgnorePatterns: ['/node_modules/', '/.expo/', '/supabase/'],
  // NOTE: transformIgnorePatterns intentionally left to the jest-expo preset default,
  // which already permits expo/@expo/react-native/@react-native/react-navigation/@react-navigation
  // etc. Overriding it here caused expo-modules-core's TS files to bypass the transformer
  // (see: SyntaxError from expo-modules-core/src/polyfill/dangerous-internal.ts on preset load).
  collectCoverageFrom: [
    'app/**/*.{ts,tsx}',
    'components/**/*.{ts,tsx}',
    'lib/**/*.{ts,tsx}',
    '!**/*.test.{ts,tsx}',
    '!**/__smoke__/**',
  ],
};
