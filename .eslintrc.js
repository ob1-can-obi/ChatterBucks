module.exports = {
  extends: ['expo', 'prettier'],
  plugins: [],
  rules: {
    // Pitfall 10 (RESEARCH.md lines 848-856): block DOM primitives + window/document
    // outside .web.tsx files. This preserves the future native build.
    'no-restricted-syntax': [
      'error',
      {
        selector: "JSXOpeningElement[name.name=/^(div|span|p|section|article|nav|header|footer|main|button|input|img|a|ul|li|ol|table|tr|td|th)$/]",
        message: 'Do not use raw HTML/DOM primitives. Use <View>, <Text>, <Pressable>, <Image>, <TextInput> from react-native. If truly web-only, put this file in a .web.tsx file split.',
      },
      {
        selector: "MemberExpression[object.name='window']",
        message: 'Do not access `window.*` outside .web.tsx files. Use Platform.OS === "web" guard or split into a .web.tsx file. Storage: use lib/supabase.ts adapter. Navigation: use expo-router.',
      },
      {
        selector: "MemberExpression[object.name='document']",
        message: 'Do not access `document.*` outside .web.tsx files. Use react-native primitives or split into a .web.tsx file.',
      },
    ],
  },
  overrides: [
    {
      // Web-only files may use DOM primitives
      files: ['**/*.web.tsx', '**/*.web.ts'],
      rules: {
        'no-restricted-syntax': 'off',
      },
    },
    {
      // Config files may use Node.js globals
      files: ['*.config.js', 'metro.config.js', 'babel.config.js', 'tailwind.config.js', 'jest.config.js', 'jest.setup.ts', '.eslintrc.js'],
      rules: {
        'no-restricted-syntax': 'off',
        '@typescript-eslint/no-var-requires': 'off',
      },
    },
    {
      // Test files may mock anything
      files: ['**/*.test.{ts,tsx}', 'test-utils/**/*'],
      rules: {
        'no-restricted-syntax': 'off',
      },
    },
  ],
  ignorePatterns: ['node_modules/', '.expo/', 'dist/', 'coverage/', 'supabase/', '.maestro/'],
};
