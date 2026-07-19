# Quick Task: UI Polish Batch 2

**ID:** 260719-5w0
**Slug:** ui-polish-batch-2-auth-tokens-screen-pad

## Fixes

1. **P1-02 Semantic spacing tokens in auth + profile screens**
   Replace raw Tailwind numeric classes (px-4, pt-6, pt-8, pt-4, style={{ gap: N }}) with semantic tokens (px-md, pt-lg, pt-xl, pt-md, gap-{token}) in sign-in, sign-up, forgot-password, reset-password, profile.

2. **P1-03 Screen double-pad on list screens**
   Add `noPadding?: boolean` to Screen; when true skip px-md on the inner View. Pass `noPadding` on Groups index and Members screens. Update Screen.test.tsx to cover the noPadding branch.

3. **P1-04 ActivityIndicator color**
   Add `color="#007AFF"` to every `<ActivityIndicator` callsite in the app that lacks one. Files: index.tsx, chat.tsx, reset-password.tsx, join/[token].tsx, claim/[token].tsx, claim/[token]/confirm.tsx.

## Commit
One atomic commit: `refactor(ui): use semantic spacing tokens in auth; fix Screen double-pad; add ActivityIndicator color`
