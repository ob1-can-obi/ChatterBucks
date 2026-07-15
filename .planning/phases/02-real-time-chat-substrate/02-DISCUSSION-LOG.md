# Phase 2 Discussion Log

**Date:** 2026-07-15
**Duration:** ~15 min
**Format:** 4 gray areas × 3–4 questions each = 14 decisions captured

Human-audit trail of the discuss-phase session. **Not consumed by downstream agents** — CONTEXT.md is the canonical artifact. This log records what was presented, what the user chose, and why (where notes were added), so future retros can reconstruct decision context.

---

## Area 1 — Message Layout & Shape

### Q1: Bubble alignment
- **Presented:** iMessage-style (recommended) / WhatsApp-style / All left-aligned with avatar
- **Selected:** iMessage-style (Recommended)
- **Rationale:** Familiar pattern for phone-first web app; own messages right-aligned in accent color; other members' left-aligned with Avatar + name

### Q2: Timestamp display
- **Presented:** Grouped by time bursts (recommended) / Below every bubble / On tap only
- **Selected:** Grouped by time bursts (Recommended)
- **Rationale:** iMessage pattern — cleaner than per-bubble; time header on burst boundary (>15 min elapsed or date change)

### Q3: AI-sent message visual treatment
- **Presented:** Distinct AI style (recommended, lock now) / Same as human members / Defer to Phase 4
- **Selected:** Distinct AI style (Recommended)
- **Rationale:** Trust model requirement — users MUST always know when the AI is talking. Locked now so Phase 2's schema and render logic anticipate the AI-message shape; Phase 4 drops in without a migration.

## Area 2 — Send Flow

### Q4: Optimistic UI or wait for server?
- **Presented:** Optimistic (recommended) / Send-and-wait / Optimistic with global 'sending' indicator
- **Selected:** Optimistic (Recommended)
- **Rationale:** iMessage/WhatsApp/Signal parity — instant feel. Bubble appears with 'sending' state, upgrades to 'sent' on server confirm

### Q5: Send failure handling
- **Presented:** Red bang + tap to retry (recommended) / Auto-retry then bang / Immediate toast + remove
- **Selected:** Red bang, tap to retry (Recommended)
- **Rationale:** Explicit failure signal, no silent loss, user controls retry vs delete

### Q6: Offline behavior
- **Presented:** Read-only cache + queued send (recommended) / Read-only + disabled send / Defer offline handling
- **Selected:** Read-only, no send (Recommended) — but "no send" reinterpreted as "queued send" per option description (queues locally as pending bubble)
- **Rationale:** Real-world usage includes flaky mobile networks; don't punish users typing during a subway ride

## Area 3 — Image Upload UX

### Q7: Attach button behavior
- **Presented:** Bottom sheet Camera/Library (recommended) / Camera first / Gallery first
- **Selected:** Bottom sheet: Camera / Photo Library (Recommended)
- **Rationale:** Standard iOS/Android pattern; two big buttons — clearer than one flow that has to detect user intent

### Q8: Multiple images per message
- **Presented:** One per message (recommended) / Multiple + single caption / Multiple + per-image captions
- **Selected:** One image per message (Recommended)
- **Rationale:** Simplifies Phase 4 citation (one receipt = one message = one citation target); matches real bill-splitting behavior

### Q9: Preview + caption before send
- **Presented:** Preview + optional caption (recommended) / Send immediately no preview / Preview no caption
- **Selected:** Preview with optional caption (Recommended)
- **Rationale:** Prevents wrong-photo/wrong-group sends; caption context helps AI extraction ("this is dinner, split 4 ways")

### Q10: Compression policy
- **Presented:** 2576px + JPEG (recommended) / 1568px / No compression
- **Selected:** Yes — resize to 2576px long edge + JPEG (Recommended)
- **Rationale:** Matches Claude Sonnet 5 high-res vision tier — image the user sends IS the image the AI reads; saves Storage/upload cost with no visible quality loss for receipts

## Area 4 — Edit / Delete Policy (Cross-Phase Critical)

### Q11: Edit policy
- **Presented:** Edit with 'edited' marker (recommended) / Edit within 15 min / No edit / Edit only if not AI-cited
- **Selected:** Edit allowed with 'edited' marker (Recommended)
- **Rationale:** Flexible for typo/correction UX; original preserved in `messages_history` audit table so Phase 4 AI citations resolve against the historical snapshot the AI actually saw

### Q12: Delete policy
- **Presented:** Delete with tombstone (recommended) / Delete within 15 min / No delete / Delete anytime + citation orphaning OK
- **Selected:** Delete with tombstone (Recommended)
- **Rationale:** Soft-delete via `deleted_at` — row stays in DB, tombstone in UI, AI citations resolve to `"[source removed]"` placeholder instead of 404. WhatsApp/Signal parity + trust invariant preserved.

### Q13: Attachments — same policy as text?
- **Presented:** Same as text (recommended) / Image replaceable within N min / No edit ever, delete same as text
- **Selected:** Same as text (edit caption, delete with tombstone) (Recommended)
- **Rationale:** Consistent mental model; image immutable once uploaded (replace = new message) — what the AI saw is what shipped

### Q14: Who can edit/delete?
- **Presented:** Only sender (recommended) / Sender or any member / Sender-only edit + any-member delete
- **Selected:** Only sender (Recommended)
- **Rationale:** Matches D-11 peer model (Phase 1) — no admin/owner split, but each user owns their own message; simple RLS

---

## Deferred (from user comments during discussion)

None captured — user didn't wander off-scope. All areas covered without scope-creep suggestions.

## Claude's Discretion (called out in CONTEXT.md)

- URL detection regex
- Compose input single-line vs auto-expand
- Long-press vs swipe for message actions
- Copy-message-text long-press menu inclusion
- Send button enabled/disabled logic
- Placeholder-authored messages (physically impossible — placeholders can't authenticate)
- Exact color/opacity of the 'sending' state (UI-SPEC decides)
- Exact tombstone typography (UI-SPEC decides)
- Whether AI distinct visual treatment uses border, tint, or badge (Phase 4 AI-SPEC decides)
- Rate limits per member per group per minute
- Character limits (recommend 4000 body / 2000 caption)

## Notes for Next Steps

- Phase 2 has UI hint = yes → `/gsd-ui-phase 2` should run before `/gsd-plan-phase 2`
- Phase 1 divergence-log entries I/II/III (spec drift accepted) should inform UI-SPEC copy patterns
- New Supabase Storage bucket `chat-images` needs creation before executor runs Wave 1 (parallel to Phase 1's `avatars` bucket)
