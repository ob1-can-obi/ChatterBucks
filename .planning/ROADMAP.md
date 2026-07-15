# Roadmap: ChatterBucks

## Overview

ChatterBucks starts as boring, solid infrastructure — accounts, groups, and a real-time chat with permanently addressable messages — then builds a complete manual, Splitwise-style ledger before any AI exists, so the AI participant has a proven, testable domain layer to write into rather than inventing one underneath itself. Phase 4 is the pivot: the AI reads the live group chat unprompted and turns it into cited, correction-aware expense entries — the single hardest and most important phase in the roadmap, since PROJECT.md is explicit that if everything else fails, this must work. From there, the roadmap layers on what makes the AI trustworthy and pleasant rather than merely functional: receipt-photo reading (Phase 5), visible ambiguity-flagging with human-override guarantees and conflict-safe concurrent edits (Phase 6), full WhatsApp-grade presence/typing (Phase 7), and finally the two heavier subsystems PROJECT.md explicitly defers past the core — full split flexibility (shares, percentages, exclusions) and multi-currency FX (Phase 8). Every phase after Phase 1 builds on schema decisions — money as integer cents, `group_members.id` indirection so placeholder people reconcile with a one-row update, reserved-but-unused FX columns, and an append-only audit-log pattern — that are deliberately front-loaded into the foundation because they are cheap to build correctly on day one and expensive, sometimes migration-expensive, to retrofit once real financial history exists.

## Phases

**Phase Numbering:**

- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [x] **Phase 1: Foundation — Auth, Groups & Onboarding** - Accounts, groups, invites, and placeholder members on a money-safe schema foundation (completed 2026-07-15)
- [x] **Phase 2: Real-Time Chat Substrate** - Live group chat with text, images, links, and permanently addressable messages (completed 2026-07-15)
- [ ] **Phase 3: Manual Expense & Ledger** - Full manual expense CRUD, equal/exact splits, debt-simplified ledger, audit trail
- [ ] **Phase 4: AI Extraction Core (Text + Citations)** - The AI reads chat unprompted, proposes and corrects expenses, and cites its sources
- [ ] **Phase 5: Receipt Image Pipeline** - The AI reads receipt/bill photos and turns them into cited, itemized expenses
- [ ] **Phase 6: AI Trust, Ambiguity & Conflict Safety** - Ambiguity flagging, human-override UI, joke/hypothetical rejection, write-conflict detection
- [ ] **Phase 7: Full Presence & Typing** - WhatsApp-grade online presence, typing indicators, and an "AI is working" state
- [ ] **Phase 8: Full Split Flexibility & Multi-Currency FX** - Shares/percentage splits, exclusions, and foreign-currency expenses with snapshotted FX conversion

## Phase Details

### Phase 1: Foundation — Auth, Groups & Onboarding

**Goal**: New users can sign up, sign in, create a group with a settle-up currency, invite others (including people without accounts yet), and see their groups and members — on a database schema built for money-safe, retrofit-free growth (integer-cents amounts, `group_members.id` indirection, reserved-but-unused FX columns, and an append-only audit-log pattern that later phases build directly on top of).
**Depends on**: Nothing (first phase)
**Requirements**: AUTH-01, AUTH-02, AUTH-03, AUTH-04, AUTH-05, GRP-01, GRP-02, GRP-03, GRP-04, GRP-05, GRP-06
**Success Criteria** (what must be TRUE):

  1. A new user can sign up with email/password or with Google, and stays signed in across sessions and page refreshes.
  2. A user can reset a forgotten password via an emailed link, and can set a display name and optional avatar on their profile.
  3. A user can create a group/trip with a name and a chosen settle-up currency, then invite others to it via a shareable link.
  4. A user can add a person to a group by name who has no account yet (a placeholder member), and that placeholder can later be claimed by a real account without creating a duplicate member or losing its identity.
  5. A user can view a group's member list and see the list of every group they belong to.

**Plans**: TBD
**UI hint**: yes

### Phase 2: Real-Time Chat Substrate

**Goal**: Group members can talk in real time inside their group — sending text, images, and links — with every message individually and permanently addressable, laying the citation substrate the AI participant will depend on from Phase 4 onward.
**Depends on**: Phase 1
**Requirements**: CHAT-01, CHAT-02, CHAT-03, CHAT-04
**Success Criteria** (what must be TRUE):

  1. Group members can send and receive text messages in the group chat in real time.
  2. Users can share images (e.g. receipt/bill photos) in the chat and see them rendered inline.
  3. Users can share links in the chat.
  4. Every chat message is assigned a stable, permanent identifier at the moment it's sent, making it individually addressable for later citation.

**Plans**: 7 plans
Plans:
**Wave 1**

- [x] 02-01-PLAN.md — DB migration: messages/attachments extensions, messages_history audit table, Realtime publication, RLS SELECT/UPDATE policies, 3 SECURITY DEFINER RPCs, chat-images bucket + policies, supabase db push [BLOCKING]
- [x] 02-02-PLAN.md — Scaffolding: install netinfo + linkify-it, extend queryKeys/tailwind/jest.setup/mock-supabase, ship chatQueueStore + detectLinks utility

**Wave 2** *(blocked on Wave 1 completion)*

- [x] 02-03-PLAN.md — Hooks: useMessages (InfiniteQuery + Realtime subscription with UUID dedup), useSendMessage (optimistic mutation + rollback), useSignedImageUrl (cached private-bucket signed URLs)
- [x] 02-04-PLAN.md — Hooks: useEditMessage (audit-preserving edit RPC), useDeleteMessage (soft-delete RPC — no hard delete anywhere), useUploadChatImage (unconditional HEIC→JPEG compress + upload + attachment row)

**Wave 3** *(blocked on Wave 2 completion)*

- [x] 02-05-PLAN.md — Display components: MessageBubble, TombstoneBubble, TimeSeparator, SenderLabel, AiMessageDecoration (with link detection + AI schema-ready branch)
- [x] 02-06-PLAN.md — Input components: ComposeBar, AttachSheet, ImagePreviewScreen, OfflineBanner, NewMessageButton

**Wave 4** *(blocked on Wave 3 completion)*

- [x] 02-07-PLAN.md — Chat screen integration + seed.ts extensions + Maestro E2E flows + human-verify checkpoint

**UI hint**: yes

### Phase 3: Manual Expense & Ledger

**Goal**: Users can run a complete manual expense-splitting workflow — add/edit/delete expenses with multiple payers, equal or exact splits that always sum correctly, a per-group ledger with debt-simplified who-owes-whom, settle-up recording, and a full audit trail — entirely independent of the AI, using the exact domain layer the AI will write through starting in Phase 4.
**Depends on**: Phase 1, Phase 2
**Requirements**: LEDG-01, LEDG-02, LEDG-03, LEDG-04, LEDG-05, LEDG-09, LEDG-10, LEDG-11, LEDG-12, LEDG-13, LEDG-14
**Success Criteria** (what must be TRUE):

  1. A user can manually add, edit, and delete an expense, specifying amount, currency, payer(s) — including more than one payer — and participants.
  2. A user can split an expense equally among selected members or by exact amounts, and the split always sums exactly to the expense total with no lost or created cents.
  3. A user can view a per-group ledger showing who owes whom, simplified to the fewest necessary settle-up transactions.
  4. A user can record a settle-up (mark a debt as paid) without any in-app payment processing taking place.
  5. Every expense change is captured in a full, append-only history (who changed what and when), and each group has linked Chat, Expenses, and Ledger views a user can move between.

**Plans**: TBD
**UI hint**: yes

### Phase 4: AI Extraction Core (Text + Citations)

**Goal**: The AI participant reads the live group chat unprompted and keeps the ledger accurate — proposing new expenses, correcting existing ones instead of duplicating them, and citing the exact source message(s) for every AI-derived expense, with those citations verified server-side rather than trusted at face value. This is the pivotal phase: PROJECT.md is explicit that if everything else fails, this must work.
**Depends on**: Phase 2, Phase 3
**Requirements**: AI-01, AI-02, AI-03
**Success Criteria** (what must be TRUE):

  1. Without being explicitly invoked, the AI reads new group chat messages on an ongoing basis and proposes new expenses to the ledger the same way a human member would.
  2. When the chat corrects a previously AI-proposed expense (e.g. "actually it was $50 not $40"), the AI updates the existing expense rather than creating a duplicate.
  3. Every AI-derived expense shows a citation that jumps to the exact source chat message(s) it came from, and that citation is verified server-side against the real message content before being shown — not just trusted from the model's own claim.

**Plans**: TBD
**UI hint**: yes

### Phase 5: Receipt Image Pipeline

**Goal**: The AI reads receipt and bill photos shared in chat and turns them into itemized, correctly-cited expenses, reusing the same tool-call and citation plumbing established for text in Phase 4.
**Depends on**: Phase 4
**Requirements**: AI-04
**Success Criteria** (what must be TRUE):

  1. When a user shares a receipt or bill photo in chat, the AI reads it and creates or updates the corresponding expense from it.
  2. A receipt-derived expense cites the photo message as its source, viewable the same way a text-derived expense's citation is.
  3. An itemized receipt's line items resolve into an accurate total on the expense, without creating a second, duplicate expense when the chat also discussed the same purchase in text.

**Plans**: TBD
**UI hint**: yes

### Phase 6: AI Trust, Ambiguity & Conflict Safety

**Goal**: The AI's limits are visible and enforced: it flags what it's unsure about instead of guessing, every AI-touched expense is clearly marked and fully human-overridable, it ignores jokes and hypotheticals, and simultaneous AI/human edits never silently clobber each other. This is where "the AI is just another dude, humans have final say" becomes a structural guarantee, not just prose.
**Depends on**: Phase 4
**Requirements**: AI-05, AI-06, AI-07, AI-08
**Success Criteria** (what must be TRUE):

  1. When the AI is unsure about something (e.g. unclear who was included), it flags the ambiguity and posts a clarifying question into the chat instead of guessing.
  2. Every AI-created or AI-edited expense is clearly marked as AI-proposed, and a human can confirm, edit, or delete it at any time — the AI never finalizes an expense unilaterally.
  3. The AI does not create expenses from jokes, sarcasm, or hypothetical statements (e.g. "lol I'll charge you $1000").
  4. If an AI write and a human edit happen concurrently on the same expense, the conflict is detected and surfaced to the user rather than one silently overwriting the other.

**Plans**: TBD
**UI hint**: yes

### Phase 7: Full Presence & Typing

**Goal**: Chat feels like a live conversation — members can see who's online, who's typing, and when the AI participant is actively working — matching the responsiveness of a mainstream messaging app.
**Depends on**: Phase 2, Phase 4
**Requirements**: CHAT-05, CHAT-06, CHAT-07
**Success Criteria** (what must be TRUE):

  1. Chat shows which group members are currently online.
  2. Chat shows a typing indicator when a member is actively composing a message.
  3. Chat shows a distinct "AI is working" indicator while the AI participant is processing new messages.

**Plans**: TBD
**UI hint**: yes

### Phase 8: Full Split Flexibility & Multi-Currency FX

**Goal**: The ledger handles real trip complexity — shares/nights and percentage splits, per-expense exclusions, and expenses logged in foreign currencies that convert into the group's settle-up currency using a rate locked at record time.
**Depends on**: Phase 1, Phase 3
**Requirements**: LEDG-06, LEDG-07, LEDG-08, FX-01, FX-02, FX-03
**Success Criteria** (what must be TRUE):

  1. A user can split an expense by shares (e.g. nights stayed) or by percentages, in addition to equal and exact splits.
  2. A user can exclude specific members from a given expense.
  3. A user can log an expense in a currency different from the group's settle-up currency.
  4. The ledger displays every balance converted into the group's chosen settle-up currency.
  5. Foreign-currency expenses convert using an FX rate snapshotted at the moment the expense was recorded, so balances don't shift later if rates change.

**Plans**: TBD
**UI hint**: yes

## Progress

**Execution Order:**
Phases execute in numeric order: 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Foundation — Auth, Groups & Onboarding | 13/13 | Complete   | 2026-07-15 |
| 2. Real-Time Chat Substrate | 7/7 | Complete   | 2026-07-15 |
| 3. Manual Expense & Ledger | 0/TBD | Not started | - |
| 4. AI Extraction Core (Text + Citations) | 0/TBD | Not started | - |
| 5. Receipt Image Pipeline | 0/TBD | Not started | - |
| 6. AI Trust, Ambiguity & Conflict Safety | 0/TBD | Not started | - |
| 7. Full Presence & Typing | 0/TBD | Not started | - |
| 8. Full Split Flexibility & Multi-Currency FX | 0/TBD | Not started | - |

## Roadmap Notes

**Structural source:** This roadmap follows the 8-phase, dependency-justified build order from `.planning/research/SUMMARY.md` ("Implications for Roadmap"). Phase order encodes real technical dependencies, not arbitrary sequencing: manual ledger (Phase 3) is a hard prerequisite for the AI participant (Phase 4) because the AI writes through the same domain layer a human uses; text extraction (Phase 4) precedes receipts (Phase 5) because image citation reuses the text citation plumbing; presence/typing (Phase 7) and full split/FX (Phase 8) are sequenced last because they are additive and non-blocking, per PROJECT.md's own scope-discipline constraint.

**Schema bedrock, front-loaded into Phase 1:** Four architectural decisions are established in Phase 1's schema even though the requirements that fully exercise them ship later — integer-cents money everywhere, `expenses`-side `group_member_id` (never `user_id`) indirection, reserved-but-unused `amount_original`/`currency_original`/`fx_rate_used`/`fx_rate_date` columns, and an append-only `expense_history` audit pattern. These are cheap to build correctly on day one and expensive to retrofit once real financial rows exist.

**Two deliberate placements worth flagging:**

- **CHAT-04** (stable, permanent message IDs) is mapped to Phase 2, not Phase 1 — no message exists until Phase 2, so the requirement can't be observably true any earlier. Phase 1 establishes the ID-stability *convention*; Phase 2 is where a human can first verify it.
- **LEDG-13** (full expense change history) is mapped to Phase 3, not Phase 1 — no expense exists until Phase 3. The append-only audit-log *pattern* is a Phase 1 architectural decision; the requirement itself only becomes observable once expenses can be created and edited.

**Carried-forward research flags** (from SUMMARY.md, relevant to future `/gsd-research-phase` calls):

- **Phase 4** is the least-validated pattern in the whole plan — the schema-enforced-citation approach (`source_message_ids` required + server-validated) is original synthesis, not an official Anthropic recipe. Prototype against messy real transcripts before considering the phase done.
- **Phase 5** needs a deliberately messy receipt eval set (crumpled, thermal-faded, angled, handwritten, foreign-currency).
- **Phase 6** ambiguity-flagging thresholds are empirical, not a one-time design choice — plan an override-rate feedback loop as part of this phase's scope.
- **Phase 8** needs a focused pass on FX vendor integration and on the debt-simplification "can simplification introduce a payment between people who never shared an expense?" product decision before implementation.

---
*Roadmap created: 2026-07-13*
*Granularity: standard (8 phases)*
