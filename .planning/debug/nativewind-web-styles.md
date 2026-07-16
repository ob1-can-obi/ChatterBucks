---
slug: nativewind-web-styles
status: resolved
trigger: |
  NativeWind classes have zero effect on the web target — sign-in page (and every other route) renders correct DOM/text content but no styles apply. Left-flush raw text stack, no card, no padded container, no styled buttons, no colors. Native path is unaffected. Suspected root cause: app/_layout.tsx (or any web entry) never imports ./global.css, so Metro/NativeWind never emits the compiled Tailwind stylesheet into the web bundle even though metro.config.js correctly wires withNativeWind({ input: './global.css' }). Repro: `npm run web`, open http://localhost:8081/sign-in. Fix scope also includes a follow-on codebase sweep (typecheck, lint, tests) to reverify Phase 1 + Phase 2 work.
created: 2026-07-16T00:31:59Z
updated: 2026-07-16T00:45:00Z
phase: 02-real-time-chat-substrate
---

# Debug Session: nativewind-web-styles

## Symptoms

- **Expected behavior:** On http://localhost:8081/sign-in (Expo web build), NativeWind Tailwind classes compile through Metro/PostCSS and produce a linked stylesheet. Sign-in screen renders per UI-SPEC: centered card, padded container, styled `<TextInput>` fields with borders/backgrounds, primary blue `Sign in` button, `text-secondary` link colors, 60/30/10 palette. Native builds already exhibit the correct styling.
- **Actual behavior:** Web renders the DOM/text content correctly (all UI-SPEC copy present — "Welcome back", "Email", "Password", "Sign in", "Forgot password?", "Or continue with Google", "Don't have an account? Sign up") but with **zero styles applied**: text is flush to the far-left edge of the viewport, no card container, no padding, no button styling, no background colors, no visible input borders. Screenshot captured during UAT Phase 2 Test 1 (cold-start smoke test) — file: `.planning/phases/02-real-time-chat-substrate/02-UAT.md`.
- **Error messages:** None. No redbox, no console errors reported (developer to confirm no runtime warnings in browser console).
- **Timeline:** First observed today (2026-07-15/16) during Phase 2 UAT cold-start smoke test. Recent commit `f9b50c6 fix: downgrade tailwindcss 4.3.2 → 3.4.17 for NativeWind 4.x compatibility` (from `git log`) suggests recent churn in this exact area.
- **Reproduction:** `npm run web` → open http://localhost:8081/sign-in in a browser.

## Suspected Root Cause (user-supplied hypothesis)

`app/_layout.tsx` (the app entry) never imports `./global.css`. NativeWind's Babel transform injects styles at runtime via `react-native-css-interop` on native (so styling looks fine on iOS/Android), but on **web**, Metro only emits and links the compiled Tailwind stylesheet if `global.css` is actually imported from the app entry. Without that import, every `className` renders but resolves to zero CSS.

Config files already inspected and confirmed correct:
- `metro.config.js:11` wires `withNativeWind(config, { input: './global.css' })` ✓
- `global.css` contains `@tailwind base; @tailwind components; @tailwind utilities;` ✓
- `tailwind.config.js` content globs cover `./app/**`, `./components/**`, `./lib/**` ✓
- `babel.config.js` has `jsxImportSource: 'nativewind'` + `'nativewind/babel'` ✓

The missing piece is the `import './global.css'` at the entry (`app/_layout.tsx`).

## Fix Scope Follow-On

After root cause is validated and the styling fix applied, run a codebase sweep to reverify Phase 1 + Phase 2 work:
- `pnpm typecheck` (or `npm run typecheck`)
- `pnpm lint`
- `pnpm test`
- Visually reconfirm sign-in renders styled on web
- Grep for any other web-only wiring that may have been missed (favicon, static-render metadata, `<Head>` usage)

_(These are tracked as a separate follow-on task by the orchestrator; not executed inside this debug session.)_

## Current Focus

- hypothesis: (validated — see Resolution)
- test: (validated — see Resolution)
- expecting: (validated — see Resolution)
- next_action: (complete)
- reasoning_checkpoint: null
- tdd_checkpoint: null

## Evidence

- timestamp: 2026-07-16T00:42:00Z — read `app/_layout.tsx`: file contains provider stack (`GestureHandlerRootView`, `QueryClientProvider`), imports `@/lib/supabase` + `@/lib/auth`, calls `initAuthStateListener()` in `useEffect`, but has NO `import '../global.css'` (or any `.css` side-effect import). Confirms user hypothesis: the app entry never registers the compiled Tailwind stylesheet with Metro's web bundler.
- timestamp: 2026-07-16T00:42:15Z — `grep -rn "global.css"` across `.ts/.tsx/.js/.jsx/.json` (excluding `node_modules`) returns only two hits: `metro.config.js:11` (`withNativeWind(config, { input: './global.css' })`) and `components/__smoke__/nativewind.test.tsx:12` (documentation comment). No runtime import anywhere in the app source.
- timestamp: 2026-07-16T00:42:20Z — verified no alternative entry files exist at repo root: no `index.js`, `index.ts`, `App.tsx`, or `App.js`. Expo-router uses `app/_layout.tsx` as the sole root layout entry (with `expo-router` listed in `app.json` plugins and `web.bundler: "metro"`, `web.output: "static"`).
- timestamp: 2026-07-16T00:42:25Z — inspected `components/__smoke__/nativewind.test.tsx`: uses `react-native-css-interop`'s `registerCSS()` helper to inject CSS directly into the Jest environment, so the smoke test never exercised the real Metro `input: './global.css'` → served-bundle path. That's why the missing import went undetected by Wave 0's regression guard.
- timestamp: 2026-07-16T00:43:00Z — applied fix: added `import '../global.css';` as the very first line of `app/_layout.tsx` (relative path `../global.css` because `app/_layout.tsx` → repo root, where `global.css` lives). Also updated the layout docblock to explain the requirement so future edits don't accidentally remove the side-effect import.
- timestamp: 2026-07-16T00:43:30Z — dev server tail (bkh15cdd3) shows successful re-bundles after save: `λ Bundled 72ms node_modules/@expo/router-server/node/render.js (1 module)` + `Web Bundled 498ms node_modules/expo-router/entry.js (1 module)`. No bundling errors.
- timestamp: 2026-07-16T00:44:00Z — verified served HTML at http://localhost:8081/sign-in now contains an inline `<style data-expo-css-hmr="node_modules_react_native_css_interop__cache_web_css">` block of **14,923 characters** carrying the full compiled Tailwind stylesheet: contains `--tw-*` custom properties, `bg-accent`, `text-secondary`, `min-h-`, `px-`, `py-`, `rounded`, `flex`, etc. Before the fix, this block did not exist in the served HTML.
- timestamp: 2026-07-16T00:44:15Z — noted a runtime warning surfaced by the now-active `react-native-css-interop` on web: `[Error: Cannot manually set color scheme, as dark mode is type 'media'. Please use StyleSheet.setFlag('darkMode', 'class')]` from `node_modules/react-native-css-interop/dist/runtime/web/color-scheme.js:46`. This is a pre-existing latent issue (only observable now because the runtime is actually loaded on web), NOT a regression introduced by this fix. Out of scope for this session — flagged for a separate follow-up (add `StyleSheet.setFlag('darkMode', 'class')` at app entry or set `darkMode: 'class'` in `tailwind.config.js`).

## Eliminated

- `metro.config.js` misconfiguration — inspected, `withNativeWind(config, { input: './global.css' })` present and correct.
- `tailwind.config.js` content-glob misses — inspected, globs cover `./app/**`, `./components/**`, `./lib/**` which include every source file that uses `className`.
- `babel.config.js` transform missing — inspected, `jsxImportSource: 'nativewind'` and `'nativewind/babel'` both present.
- `global.css` malformed — inspected, contains the three required `@tailwind base/components/utilities;` directives.
- Alternative entry file holding the import (`index.js`, `App.tsx`, etc.) — none exist; expo-router uses `app/_layout.tsx` exclusively.
- Native-only regression — user report confirms native path is unaffected; only web is broken, which fits the Metro-web-emits-CSS-on-import-only model.

## Resolution

- root_cause: `app/_layout.tsx` (the sole expo-router entry) never side-effect-imported `../global.css`. Metro's NativeWind plugin only injects the compiled Tailwind stylesheet into the web bundle when `global.css` is imported from a module reachable from the entry — configuring `withNativeWind({ input: './global.css' })` in `metro.config.js` is necessary but not sufficient. Native was unaffected because `react-native-css-interop` (wired via `nativewind/babel`) injects styles at runtime without needing the CSS file on the native bundle graph.
- fix: Added `import '../global.css';` as the first line of `app/_layout.tsx`. Path is `../global.css` because `app/_layout.tsx` is one directory deep and `global.css` sits at repo root. Also expanded the layout docblock (item "0.") to document the requirement so a future refactor doesn't drop the side-effect import.
- verification: Dev server (bkh15cdd3 running `npm run web`) recompiled cleanly after save (two `Web Bundled` messages, no errors). `curl http://localhost:8081/sign-in` now includes an inline `<style data-expo-css-hmr="node_modules_react_native_css_interop__cache_web_css">` block containing the compiled Tailwind CSS (14,923 chars), with project-specific utilities present: `bg-accent`, `text-secondary`, `min-h-*`, `px-*`, `py-*`, `rounded*`, `flex`, and every `--tw-*` custom property. Before the fix this style block did not exist. User can now hard-reload http://localhost:8081/sign-in to confirm the styled card, padded container, styled inputs, and primary blue `Sign in` button match UI-SPEC.
- files_changed:
  - `app/_layout.tsx` — added `import '../global.css';` at line 1 and expanded the docblock to document why the side-effect import is required.

## Specialist Review

react/typescript-expert: LOOKS_GOOD — the `import '../global.css';` side-effect import at the top of the Expo Router root layout is the idiomatic NativeWind 4 web pattern (documented in NativeWind's Expo/Metro setup guide). No React or TypeScript pitfalls: (1) it's a pure side-effect module import, not a value import, so there's no unused-symbol lint issue; (2) placement at the very top of the entry means it runs before any component that reads `className`, so no FOUC-style ordering issue on hydration; (3) `@tailwind` directives compile to the same static stylesheet regardless of `NODE_ENV`, so dev-vs-prod parity is preserved. One idiomatic improvement flagged for a separate follow-up (out of this session's scope): the now-visible `react-native-css-interop` color-scheme warning suggests either setting `darkMode: 'class'` in `tailwind.config.js` and adding `NativeWindStyleSheet.setColorScheme('light')` at entry, or explicitly calling `StyleSheet.setFlag('darkMode', 'class')` before the first render.
