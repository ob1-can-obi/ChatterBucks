# ChatterBucks

## What This Is

ChatterBucks is a group expense-sharing app for trips and shared spending, built around a real-time group chat. Instead of one person later playing accountant in Splitwise or SPLID, people just *talk* about spending in the chat ("I covered the Airbnb," "Sarah got dinner, ~$120, split 4 ways," + a photo of the receipt), and an LLM participates like another member of the group — reading the conversation and continuously producing an accurate, itemized, editable ledger of who paid, who owes whom, and how much. It targets groups who want expense-splitting to be conversational and effortless rather than a manual bookkeeping chore.

## Core Value

Turn a messy group conversation (text + receipt photos) into a correct, verifiable, editable ledger of who owes whom — automatically, with every AI-derived expense traceable back to the exact chat message it came from. **If everything else fails, the chat → cited, editable ledger must work.**

## Requirements

### Validated

<!-- Shipped and confirmed valuable. -->

(None yet — ship to validate)

### Active

<!-- Current scope. Building toward these. All are hypotheses until shipped and validated. -->

**Accounts, groups & onboarding (public product)**
- [ ] User can create an account and sign in
- [ ] User can create a trip/group and invite others (including adding people by name who may not have accounts yet)
- [ ] Onboarding gets a new user from sign-up into a working group quickly

**Real-time group chat**
- [ ] Each group has a real-time chat with live message delivery
- [ ] Chat shows presence and typing indicators (WhatsApp-grade)
- [ ] Users can share images (receipts/bills) and links in the chat

**AI participant ("just another dude")**
- [ ] The LLM reads the group conversation and adds/updates expenses like a member of the group, continuously
- [ ] The LLM reads receipt/bill photos shared in chat and attaches them to the right expense (multimodal)
- [ ] The LLM flags ambiguity it wasn't sure about (e.g. "unclear if Tom was in on this") for humans to resolve
- [ ] Humans can change, override, or delete anything the AI proposed — the AI has no authority over people

**Grounding via citations**
- [ ] Every AI-derived expense has a citation button that jumps to the exact chat message(s) it was derived from
- [ ] Citations ground the model's output (the model must reference real source text, reducing hallucination) and let humans verify each expense

**Expenses & ledger**
- [ ] Users can manually add/edit/delete expenses (Splitwise-style), in the same ledger the AI writes to
- [ ] Every expense tracks its full change history (audit trail of who/what/when changed)
- [ ] Ledger computes who owes whom and minimizes the number of settle-up transactions
- [ ] Per group: linked Chat, Expenses page, and Ledger page

**Splitting**
- [ ] Expenses can be split equally, by shares/nights, by exact amounts, or by percentages
- [ ] Individual people can be excluded from specific expenses

**Multi-currency**
- [ ] People can log expenses in different currencies; the group settles up in one chosen currency (with FX conversion)

### Out of Scope

<!-- Explicit boundaries. Includes reasoning to prevent re-adding. -->

- In-app payment *processing* (Stripe / real money movement) — heavy regulatory / money-transmission burden; not needed to prove the core value
- Apple Pay / Apple Cash / Zelle one-click payment links — no public API exists to generate P2P payment links for these; the realistic settle-up path is prefilled Venmo / PayPal.me / Cash App deep links, which is deferred to a later phase
- Prefilled settle-up deep links (Venmo / PayPal / Cash App) — deferred to a **later phase**; v1 computes and clearly displays who-owes-whom, without launching a payment
- Native iOS/Android build — deferred; v1 ships as a phone-dimension web app, architected so the native build is a fast follow (see Key Decisions)

## Context

- The pain being solved: on group trips, people discuss spending casually in a chat (WhatsApp/iMessage), then someone has to consolidate it all afterward and manually enter splits into Splitwise/SPLID. ChatterBucks removes the "designated accountant" by making the chat itself the input.
- Mental model from the user: the LLM is "just another dude" in the group — it can add and edit expenses like a person and keep going as the conversation evolves, but people always have final say and can change anything.
- Two ways expenses enter the ledger, one source of truth: manual entry (like Splitwise) and AI-driven entry, both writing to the same expenses/ledger.
- Chat is the grounding substrate: receipt photos and links shared in chat become part of the record, and every AI expense links back to its originating message(s). This "click to jump to the source message" behavior doubles as the model's grounding mechanism.
- Two honest technical realities surfaced during questioning:
  - **"MCP" is optional, not required.** The core flow is chat text/images → LLM with structured/tool output → JSON expenses → database → ledger page. Exposing the expense engine as a reusable MCP tool server is a possible later architecture layer, not a prerequisite.
  - **Apple Pay / Zelle can't do one-click P2P links.** Apple Cash is Messages/Wallet-only with no public link API; Zelle is bank-locked. Venmo, PayPal.me, and Cash App support prefilled one-tap links (recipient + amount + note), so "hassle-free settle-up" is achievable through those rails when payment links are built.

## Constraints

- **Platform**: Phone-dimension **web app first** (for fast iteration/testing), then package to native iOS + Android — architected so the native build is nearly free rather than a rewrite.
- **AI provider**: Claude — Sonnet 5 default (multimodal for receipt photos; high-res vision tier). Grounding uses **schema-enforced, server-validated citations** (a required `source_message_ids` field on the extraction tool, verified server-side against the real message context) — **not** the native Citations API, which research found is text-only (can't cite receipt images) and incompatible with structured tool output.
- **Trust model**: The AI never has authority — every AI action must be human-overridable and auditable. This is a hard product constraint, not a nice-to-have.
- **Scope discipline**: v1 must land the core (chat → cited, editable ledger) before the heavier subsystems (full real-time presence, multi-currency FX, full split flexibility). Payment links are explicitly a later phase.

## Key Decisions

<!-- Decisions that constrain future work. Add throughout project lifecycle. -->

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Web-first (phone dimensions), then native | Fastest path to test the novel AI chat→ledger core before investing in native | — Pending |
| Build with Expo / React Native Web from day one (to confirm in research) | Lets the phone-dimension web app become native iOS+Android with (near) zero rewrite | — Pending |
| Claude (Sonnet 5) as the LLM | Multimodal (reads receipt photos, high-res vision tier) + schema-enforced grounding | — Pending |
| LLM is a peer, not an authority; everything AI-produced is human-editable + audited | User's core framing ("the LLM is just another dude"); builds trust in an AI-driven ledger | — Pending |
| Citations link every AI expense to its source message(s) via schema-enforced `source_message_ids` (server-validated), not the native Citations API | Verifiable (not self-reported) grounding that also works for receipt images; reduces hallucination | — Pending (corrected from initial "native citations" assumption after research) |
| Compute-and-display settle-up in v1; payment deep links (Venmo/PayPal/Cash App) later | Keeps v1 focused on the hard part (accurate ledger); avoids money-movement complexity | — Pending |
| Manual + AI expense entry share one ledger | Familiar Splitwise-style control alongside the AI convenience | — Pending |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-07-13 after initialization*
