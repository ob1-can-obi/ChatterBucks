/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './app/**/*.{js,jsx,ts,tsx}',
    './components/**/*.{js,jsx,ts,tsx}',
    './lib/**/*.{js,jsx,ts,tsx}',
  ],
  darkMode: 'class',
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        // 60/30/10 split per UI-SPEC.md Color section (lines 76-102)
        'dominant': '#FFFFFF',      // 60% — screen background
        'secondary': '#F2F2F7',     // 30% — grouped surfaces, tab bar, pill background
        'accent': '#007AFF',        // 10% — primary CTAs, active tab, focus rings
        'ai-bubble': '#EFF6FF',    // D-04 AI message background — schema-ready in Phase 2, populated in Phase 4
        'destructive': '#FF3B30',   // destructive claim confirm, revoke, delete
        'text-primary': '#000000',
        'text-secondary': '#3C3C4399', // #3C3C43 at 60% opacity
        'divider': '#C6C6C8',
        'success': '#34C759',
        // Dark mode reserved for stretch — declared but not wired via `dark:` in Phase 1
      },
      spacing: {
        // 8-point scale from UI-SPEC.md lines 39-45
        'xs': '4px',
        'sm': '8px',
        'md': '16px',
        'lg': '24px',
        'xl': '32px',
        '2xl': '48px',
        '3xl': '64px',
      },
      fontSize: {
        // Typography scale from UI-SPEC.md lines 55-71
        'body': ['16px', { lineHeight: '24px', fontWeight: '400' }],
        'label': ['14px', { lineHeight: '20px', fontWeight: '400' }],
        'heading': ['20px', { lineHeight: '26px', fontWeight: '600' }],
        'display': ['28px', { lineHeight: '34px', fontWeight: '600' }],
      },
      minHeight: {
        'row': '56px',   // Groups list rows + Members list rows per UI-SPEC line 50
        'touch': '44px', // Minimum touch target per UI-SPEC line 48
      },
    },
  },
  plugins: [],
};
