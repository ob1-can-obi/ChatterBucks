# Plan: Remove failed message from cache on Delete

**Quick ID:** 260719-508

## Problem
`handleFailedDeleteLocal` in chat.tsx only calls `setFailedTarget(null)`, closing
the action sheet. The failed optimistic bubble remains in the TanStack Query infinite
cache until `gcTime` eviction (5 min) or app restart.

## Fix (chat.tsx only)
1. Import `useQueryClient` from `@tanstack/react-query` and `queryKeys` from `@/lib/hooks/queryKeys`.
2. Call `queryClient.setQueryData` inside `handleFailedDeleteLocal`, filtering the
   failed message (`failedTarget.id`) out of every page in the infinite query.
3. Infinite query structure: `InfiniteData<Message[], string | undefined>` where
   each page is a flat `Message[]`. Filter via `page.filter(msg => msg.id !== id)`.

## Regression Test (chat.test.tsx, Test 18)
- Seed cache with a failed optimistic message (`_sendState='failed'`, `id='client-temp-1'`).
- Spy on `queryClient.setQueryData`.
- Tap the failed indicator bubble → press Delete in the action sheet.
- Assert `setQueryData` was called AND the resulting cache no longer contains the message.

## Verification
- `npx tsc --noEmit` = 0 errors
- `npx eslint app/(authenticated)/groups/[id]/chat.tsx app/(authenticated)/groups/[id]/__tests__/chat.test.tsx` = 0 errors
- `npx jest --silent` = 481 passing (480 baseline + 1 new)
