---
quick_id: 260719-5sl
slug: ui-polish-batch-1-press-feedback-tombsto
status: in-progress
---

# UI Polish Batch 1

## Tasks

1. Button.tsx — add `active:opacity-80` to Pressable className (disabled path keeps opacity-50)
2. ListRow.tsx — add `active:bg-secondary` to the interactive Pressable className
3. TombstoneBubble.tsx — wrap content in alignment View using isOwn (prop already present)
4. chat.tsx — replace inline style backdrop with `bg-black/40` className; change `rounded-t-xl` to `rounded-t-2xl` on both action sheets

## Verification

- npx tsc --noEmit = 0 errors
- npx eslint on touched files = 0 errors
- npx jest --silent = 483 tests pass (update className assertions if needed)
- ONE atomic commit
