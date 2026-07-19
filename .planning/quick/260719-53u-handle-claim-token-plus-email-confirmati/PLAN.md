# Quick Fix: Handle claimToken + Email Confirmation in Sign-Up

**Bug (P1-02):** When `claimToken` is present in the URL AND Supabase returns `session: null`
(email-confirmation-required mode), the current `if (!claimToken)` guard skips the session-null
branch entirely — user sees no feedback and is stranded on the signup form.

## Approach

1. Remove the `!claimToken` guard that gates the session-null branch.
2. In the session-null path: fire `setInfoToast` with existing copy + call `router.replace`
   to `/(auth)/sign-in` — appending `?claimToken={token}` when claimToken is present so the
   claim flow can resume after email confirmation + sign-in.
3. The `useEffect` auto-claim on session null→present is untouched (handles the no-confirmation
   path where Supabase returns a live session immediately).
4. Add one test: claimToken present + session null → toast shown + router.replace includes
   both `/(auth)/sign-in` and `claimToken=test-token`.

## Files

- `app/(auth)/sign-up.tsx` — restructure `onSubmit` session-null branch
- `app/(auth)/__tests__/sign-up.test.tsx` — add one new test case
