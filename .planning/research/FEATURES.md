# Feature Research

**Domain:** Group expense-splitting apps (chat-driven, AI-augmented)
**Researched:** 2026-07-13
**Confidence:** HIGH (table stakes, debt simplification) / MEDIUM (differentiator feasibility specifics, some competitor detail sourced via aggregator sites rather than primary docs)

## Feature Landscape

Benchmarked against Splitwise, Tricount (bunq), Settle Up, Splid, and — because it is the closest existing analog to ChatterBucks' core idea — **HippoSplit**, a "chat-first" AI expense tracker discovered during this research (see Competitor Feature Analysis below). HippoSplit matters more than the classic four for scoping the differentiators section, because it proves the "chat + AI receipt parsing" concept is already viable in market, while also revealing exactly what it does *not* do — which is where ChatterBucks' actual competitive space lives.

### Table Stakes (Users Expect These)

Every mainstream expense-splitter (Splitwise, Tricount, Settle Up, Splid) converges on the same core set below. Missing any of these makes ChatterBucks feel broken relative to the category, independent of the AI story.

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Account creation & sign-in | Any public, multi-device product needs identity; all 4 competitors require it (Splid is the outlier — no sign-up needed for solo/offline use) | LOW-MEDIUM | Standard auth. Public-product requirement per PROJECT.md. |
| Create group/trip + invite others | The organizing unit in every competitor ("group," "tricount," "trip") | LOW-MEDIUM | Maps directly to PROJECT.md's per-group model. |
| Add members without requiring an account (name-only / "ghost" members) | Real groups always have holdouts who won't install another app; Splitwise, Settle Up (shareable view-only link), and HippoSplit ("guest access is a game changer") all support this | MEDIUM | **Known pitfall to design around:** Splitwise's ghost accounts cannot later be merged with a real signed-up account without losing history — a long-standing user complaint. Build the merge path in from day 1. |
| Fast onboarding (sign-up → working group quickly) | Explicit PROJECT.md requirement; conversion drops sharply if first group takes many steps | LOW-MEDIUM | UX/flow concern more than new tech — sequencing of screens, not new subsystems. |
| Manual add/edit/delete expense | The original table stakes of the category; every competitor supports it as the primary (often only) input method | LOW | Must share the exact same data model the AI writes into — see Dependencies. |
| Split types: equal, shares (incl. nights-weighted), exact amounts, percentages | Universal across Splitwise, Tricount, Settle Up, Splid, HippoSplit | MEDIUM | "Shares/nights" maps to the well-known person-nights lodging pattern (e.g., 3 people x 4 nights + 1 person x 2 nights = 14 person-nights, cost ÷ 14 = rate) — not a novel split type, a well-trodden real-world one. |
| Exclude specific people from an expense | Ordinary reality ("I skipped that dinner") — implemented everywhere as a per-person include/exclude toggle on the split | LOW | Effectively a variant of the split-type UI, not a separate subsystem. |
| Multiple payers on a single expense | Common real scenario (two people split paying one big bill); Splitwise and Splitup explicitly support it | LOW-MEDIUM | Changes the expense data model from `paid_by: person` to `paid_by: [{person, amount}]`. |
| Balances / "who owes whom" view, separate from the expense list | The actual point of these apps; every competitor has a distinct Balances/Totals view apart from the transaction list | LOW-MEDIUM | Maps to PROJECT.md's "Ledger page" as distinct from "Expenses page." |
| Debt simplification (minimize settle-up transactions) | Splitwise, Settle Up, Tricount, and Splid all do this; users expect the app to do the math, not show a full pairwise debt matrix | MEDIUM | NP-hard in the general case; every competitor uses a greedy heuristic, not a perfect solver. See dedicated section below. |
| Record a settlement / mark as paid (no money movement) | Universal "Settle Up" button that logs a payment as a special transaction type, distinct from actually moving money | LOW | This is bookkeeping, not payment processing — keep this distinction sharp against the Anti-Features section. |
| Multi-currency expense entry + one settle-up currency with FX conversion | Tricount, Settle Up, Splid (150+ currencies), and Splitwise Pro all support this; expected for any group with international members or travel | MEDIUM-HIGH | Requires a live/periodic FX rate source and a per-group "default settle-up currency" setting; debt simplification must run *after* currency conversion. |
| Receipt/photo attached to an expense (storage only, not parsing) | Tricount and Settle Up let you attach a photo as proof even without AI | LOW | This is the "dumb" version of the differentiator below — plain image storage. |
| Real-time group chat (instant send/receive) | This is the substrate of the entire product, not a bolt-on; competitive bar is WhatsApp/iMessage, not "has a chat tab" | MEDIUM | No classic expense-splitter has this; it is table stakes *for ChatterBucks specifically* because chat is the primary input surface. |
| Presence & typing indicators | Explicit "WhatsApp-grade" requirement in PROJECT.md; users raised on modern chat notice its absence immediately | MEDIUM | Standard real-time infra (presence channels), well-understood but non-trivial at scale. |
| Image & link sharing in chat | Baseline of any modern chat product | LOW-MEDIUM | Hard dependency for receipt-photo reading — see Dependencies. |
| Activity feed / notifications (new expense, edits, mentions) | Splitwise, SplitIt, Splito, ShareCost all have this; without it users miss changes made by others (or silently by the AI) | MEDIUM | For ChatterBucks this doubles as the mechanism by which humans notice AI-proposed changes worth reviewing. |
| Payment reminders / nudges | Splitwise's "Remind" action lives inside the Balances tab | LOW | Minor, but expected once balances exist; cheap to add. |
| Expense categories | Near-universal light categorization (food, lodging, transport) across all competitors | LOW | Nice-to-have polish, not core to the value prop — nearly free once the data model exists. |
| Search/filter expenses | Expected once a group accumulates weeks of history | LOW | Standard list filtering; low priority relative to core loop. |

### Debt Simplification — Expected Behavior (Deep Dive)

This is explicitly called out because every competitor treats it as core, and the underlying problem (minimum-transaction debt netting) is provably NP-hard, so "expected behavior" is really "expected heuristic behavior," not a perfect solve:

- **What it computes:** net balance per person = total they paid − total they owe, across all expenses in the group. It does **not** change how much anyone owes in total — only how many payments are needed to zero everyone out.
- **How competitors implement it:** Splitwise uses a network-flow-style greedy heuristic — repeatedly match the largest creditor with the largest debtor and settle as much of that pair as possible, then move to the next pair, until all balances are zero. Settle Up and Tricount describe the same outcome ("fewest possible transfers," "reimbursement suggestions") without publishing algorithm detail; Splid computes it entirely offline/client-side. None claim mathematically optimal minimization for all cases — all use "good enough, fast" heuristics.
- **Scope: per-group only, not cross-group.** Splitwise explicitly considered and **rejected** simplifying debts across multiple groups/friendships — their team's own conclusion was that the added confusion for users outweighed the benefit. This directly validates ChatterBucks' PROJECT.md structure (each group has its own Ledger page) — debt simplification should be scoped to one group's ledger, not attempt to net a person's balance across all their trips.
- **Interacts with multi-currency:** simplification must run on amounts already converted to the group's chosen settle-up currency — you cannot net a USD debt against a EUR debt without first resolving FX.
- **Toggle vs. always-on:** Splitwise makes it an optional per-group setting (off by default, historically buried in "advanced options," which users complained about). Recommendation: make it always-on and visible for ChatterBucks — the "who owes whom, minimized" framing is explicitly named in PROJECT.md as a requirement, not an opt-in.
- **Live recomputation:** because ChatterBucks expenses can be added or edited continuously by both humans and the AI, simplified balances must recompute on every write, not on a manual "simplify now" action.

### Differentiators (Competitive Advantage)

These are where ChatterBucks actually competes. None of the four classic competitors attempt any of this. **HippoSplit is the one existing product that overlaps** — it is chat-first and uses AI to parse receipts — which sharpens rather than eliminates the differentiation: HippoSplit's AI is positioned as a parsing/autofill convenience layer ("AI only helps you save time by filling things in faster," balances "computed by HippoSplit's backend, not guessed by the AI"), not as a participant. Its public materials show no evidence of citation/grounding back to source messages, no described ambiguity-flagging behavior, and no described full audit trail — all central to ChatterBucks' framing.

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| LLM as a continuous, autonomous group participant (not a slash-command or "scan" button) | This *is* the core value proposition — "just another dude" who never stops listening, vs. a tool you invoke | HIGH | The biggest architectural and product bet in the project. No competitor, including HippoSplit, appears to run the AI as an always-on participant vs. a per-message/per-photo parsing utility. |
| Chat text → structured, itemized expense extraction | Removes the "designated accountant" — casual mentions ("Sarah got dinner, ~$120, split 4 ways") become ledger entries without anyone opening a form | HIGH | Needs robust natural-language understanding of informal, ambiguous, multi-turn statements — much harder than parsing a single well-formed message. |
| Multimodal receipt-photo reading tied into the live chat stream | Photos are just messages in the conversation, not a separate "scan receipt" flow — lower friction than Splitwise Pro's camera-only capture | HIGH | Depends on chat image sharing (table stakes) + chat→ledger extraction. Claude's multimodal input is well-documented and suited to this. |
| Citation grounding / "jump to source message" | Verifiability: every AI-derived number traces to the exact words or photo it came from, which is the trust mechanism that makes an AI-run ledger credible with real money | HIGH | Anthropic's Citations API (generally available) is confirmed (HIGH confidence, multiple official/secondary sources) to let Claude cite the exact spans of provided source documents that support each output claim. Applying it to a *live, growing chat transcript* rather than a static uploaded document is a genuine, non-trivial adaptation — treat the transcript as the cited "document" with each message as an addressable chunk. This is the single most technically novel piece of the product. |
| Ambiguity flagging (AI raises uncertainty instead of silently guessing) | Reduces silent errors in a system handling shared money — matches PROJECT.md's explicit "unclear if Tom was in on this" example | MEDIUM-HIGH | Matches an established AI-agent design pattern: confidence-based routing, where low-confidence outputs are escalated to a human review queue rather than auto-applied. This is a known, well-supported UX pattern to build on, not an invented one. |
| AI "chat presence" — confirmation and clarifying messages posted back into the thread | Makes the AI feel like a participant, not a backend job — "Got it, added $120 dinner split 4 ways" or "Was Tom in on this?" posted where the group can see and correct it immediately | MEDIUM-HIGH | This is the behavioral surface of ambiguity flagging + extraction; without it, "just another dude" is just marketing copy over a silent cron job. Depends on both of the above. |
| Full field-level change history / audit trail per expense | Direct, validated gap in the incumbent leader: Splitwise's own help docs and years of user feedback confirm it shows only the *most recent* edit as a comment, not a complete diff history — a frequently requested, still-unmet feature | MEDIUM-HIGH | Needs an event-sourced or append-only diff model designed in from the start (retrofitting full history onto a mutable-row data model later is expensive — flag for architecture). |
| One shared ledger, two authors (manual entry + autonomous AI entry), both fully human-editable | No competitor blends "traditional manual entry" and "always-on AI observer" as equally first-class, mutually overridable writers to the same records; HippoSplit's AI is closer to an autofill tool the human still drives | MEDIUM | Mostly a data-model and permissions decision: expenses need an `origin` (manual/AI) and `status` (confirmed/AI-proposed/edited) field, not a fundamentally new subsystem. |
| Visible trust model: AI has no unilateral authority | Users need to trust an AI-run ledger with real shared money; making "AI proposed, human can always override" visible in the UI (not just true in the backend) is itself a differentiator against any competitor's black-box automation | MEDIUM | Partly a UX/labeling feature (e.g., "AI-added, unconfirmed" badges) layered on top of the audit trail and dual-authorship features above. |

### Anti-Features (Commonly Requested, Often Problematic)

| Feature | Why Requested | Why Problematic (for v1) | Alternative |
|---------|---------------|---------------------------|-------------|
| In-app payment processing (Stripe, real money movement) | "Just let me pay from inside the app" | Heavy regulatory / money-transmission burden; not needed to prove the core value (chat → cited, editable ledger) — explicitly out of scope per PROJECT.md | Compute and display who-owes-whom clearly; let users pay through whatever rail they already use |
| Apple Pay / Apple Cash / Zelle one-click payment links | Feels like the "native" iOS payment rail | No public API exists to generate P2P payment links for either — a hard platform limitation, not a priority call — explicitly out of scope per PROJECT.md | None available; don't build a workaround UI that implies this is possible |
| Prefilled Venmo / PayPal.me / Cash App settle-up deep links | Genuinely common among mature competitors — Splitwise has shipped Venmo settle-up since 2013, and PayPal since; this is real table stakes *among incumbents*, not a fringe ask | Real money-movement handoff adds a second integration surface (auth, regional restrictions — Splitwise's Venmo integration is US-only) before the harder, more novel core (accurate AI-derived ledger) is proven — explicitly deferred to a later phase per PROJECT.md | v1 computes and clearly displays who-owes-whom without launching a payment; add deep links once the ledger itself is trusted |
| Cross-group / cross-friendship debt netting | "I owe Sam from the ski trip but Sam owes me from brunch — just net it all" | Splitwise itself built and then intentionally limited this — their own conclusion was that the confusion it caused outweighed the benefit; also conflicts with ChatterBucks' per-group Ledger page structure | Keep debt simplification strictly scoped to one group's ledger, matching the per-trip mental model |
| Full offline-first architecture with conflict resolution | Tricount, Splid, and Settle Up all market offline support as a headline feature | ChatterBucks' core mechanic — an AI reading a live conversation — is fundamentally an online, server-mediated process; building robust offline queuing *and* reconciling it against an AI that may have already acted on other members' messages is a large tax for a use case (no-signal group trips) that is secondary to proving the core hypothesis | Basic send-retry / connection-loss handling for chat is fine; do not treat full offline parity as a v1 design pillar |
| Personal budgeting / spending analytics & trend dashboards | Splitwise Pro and Settle Up both upsell "spending trends," "category breakdowns" as premium features | Dilutes focus from the core "who owes whom, verifiably" value prop into a different product category (personal finance) | If ever built, treat as a clearly separate, later add-on — not part of proving the core loop |
| Cross-group "friends" balance / social graph (Splitwise's "see total balance with a person across multiple groups") | Feels natural to power users who share several groups with the same people | A parallel navigation paradigm (friend-centric, not group-centric) that conflicts with PROJECT.md's group/trip-first mental model; meaningful added complexity for uncertain v1 value | Keep balances strictly per-group for v1; revisit only if usage data shows people run many overlapping groups with the same members |
| AI auto-confirming or finalizing a settlement without human sign-off | "The AI already knows they paid back — why ask me to confirm?" | Directly conflicts with the hard product constraint that "the AI never has authority — every AI action must be human-overridable and auditable"; settlements involve claims about real money changing hands, which is exactly where silent AI authority is least acceptable | AI can propose a settle-up record from a chat mention ("I paid you back for the cab") the same way it proposes an expense — flagged, citable, human-confirmable — never auto-finalized |
| Camera-only receipt capture (no gallery/forwarded-photo support) | Mirrors how Splitwise Pro's receipt scanner works today | Known, long-standing Splitwise user complaint; also simply doesn't fit ChatterBucks' model, where a receipt is just an ordinary image shared in chat (camera, gallery, or forwarded) | Don't build a dedicated "scan receipt" camera flow at all — treat every image shared in chat uniformly as a candidate receipt for the AI to read |
| Recurring/subscription expense automation | Splitwise and HippoSplit both offer scheduled recurring bills (rent, subscriptions) | Doesn't help validate the core "chat → cited ledger" hypothesis; adds a scheduling subsystem orthogonal to the AI story | Defer; a recurring rent charge can be manually re-added or, later, the AI could recognize "rent again" from chat without needing a formal scheduler |
| CSV/PDF export | Splid and Settle Up offer this for reimbursement/tax purposes | Real but secondary utility; doesn't validate core value | Defer past MVP; revisit once there's a validated group of retained users asking for it |

## Feature Dependencies

```
Accounts & Auth
    └──requires──> (foundational, no dependency)

Create Group/Trip + Invite
    └──requires──> Accounts & Auth

Add Members Without Accounts (ghost/name-only)
    └──requires──> Create Group/Trip

Real-Time Group Chat
    └──requires──> Create Group/Trip

Image & Link Sharing in Chat
    └──requires──> Real-Time Group Chat

Presence & Typing Indicators ──enhances──> Real-Time Group Chat

Manual Expense CRUD + Split Types (equal/shares/exact/percentage)
    └──requires──> Create Group/Trip

Multiple Payers per Expense ──requires──> Manual Expense CRUD
Exclude People from an Expense ──requires──> Manual Expense CRUD

Multi-Currency Entry + FX Settle Currency
    └──requires──> Manual Expense CRUD
    └──requires──> External FX rate source

Balances / Who-Owes-Whom Ledger
    └──requires──> Manual Expense CRUD (needs expenses to compute from)

Debt Simplification (minimize transactions)
    └──requires──> Balances / Who-Owes-Whom Ledger
    └──requires──> Multi-Currency Entry (must net in one resolved currency)

Record Settle-Up (mark paid) ──requires──> Debt Simplification
Payment Reminders/Nudges ──requires──> Balances / Who-Owes-Whom Ledger

Chat → Ledger AI Extraction ("LLM as group member")
    └──requires──> Real-Time Group Chat
    └──requires──> Manual Expense CRUD + Split Types (AI writes into the SAME data model)

Receipt-Photo Reading (multimodal)
    └──requires──> Image & Link Sharing in Chat
    └──requires──> Chat → Ledger AI Extraction

Itemized Receipt Splitting (item-level + tax/tip proration)
    └──requires──> Receipt-Photo Reading
    └──resolves-to──> Exact Amounts split type (an input method, not a new split type)

Citation Grounding ("jump to source message")
    └──requires──> Chat → Ledger AI Extraction
    └──requires──> Real-Time Group Chat (stable, addressable message IDs)

Ambiguity Flagging ──requires──> Chat → Ledger AI Extraction
AI Chat Presence (confirmations/clarifications)
    └──requires──> Ambiguity Flagging
    └──requires──> Chat → Ledger AI Extraction

Full Field-Level Change History / Audit Trail
    ──enhances──> Manual Expense CRUD
    ──enhances──> Chat → Ledger AI Extraction
    (should be designed in from day 1 — retrofitting full history onto a
     mutable-row model later is expensive; this is a data-model decision,
     not a UI feature)

Human Override of AI
    └──requires──> Chat → Ledger AI Extraction
    └──requires──> Full Field-Level Change History (to show what was overridden, by whom)

Prefilled Settle-Up Deep Links (Venmo/PayPal/CashApp) [DEFERRED]
    └──requires──> Debt Simplification
    └──requires──> Multi-Currency Entry

Cross-Group Debt Netting [ANTI-FEATURE]
    ──conflicts──> Per-Group Ledger structure (PROJECT.md: Chat/Expenses/Ledger are per group)
```

### Dependency Notes

- **Manual Expense CRUD is a hard prerequisite for the AI differentiators, not a separate track.** The AI doesn't get its own data model — it writes into the identical expense/split/ledger structure that manual entry uses. This means the "boring" table-stakes ledger (split types, multi-payer, multi-currency fields) has to be solid *before* AI writes become trustworthy, because every AI-derived expense is only as expressive as the underlying schema allows.
- **Citation grounding requires chat messages to be stable, individually addressable records from day one.** If chat is initially built as an ephemeral or loosely-IDed stream, retrofitting "jump to exact message" later means migrating history. Message addressability is an architectural decision this feature forces early.
- **Full audit trail enhances but is architecturally entangled with both entry paths.** Treat it as a foundational data-model choice (event-sourced/append-only) rather than a feature to bolt on after manual + AI entry both exist — this is the single highest-leverage "build it right the first time" item in the whole feature set.
- **Debt simplification depends on multi-currency resolution, not the other way around.** Sequencing note for the roadmap: multi-currency FX conversion must land before or alongside debt simplification, since simplification can't net unlike currencies.
- **Itemized receipt splitting is not a new split type — it's an input method that resolves to "exact amounts."** PROJECT.md's active split types (equal/shares/exact/percentage) don't need a fifth "itemized" entry; the itemized receipt UI (driven by the AI reading a photo) should compute down to per-person exact amounts under the hood, keeping the ledger's split-type surface area small.
- **Ambiguity flagging and AI chat presence are two faces of one capability.** You cannot flag ambiguity usefully without some visible surface to flag it *in* — for ChatterBucks that surface is the chat itself (the AI posting back into the conversation), so these should be scoped and built together, not sequenced far apart.
- **Prefilled settle-up deep links (deferred) depend on both debt simplification and multi-currency being solid first** — there's no point wiring a Venmo link to an amount that might still be wrong because FX or netting isn't trustworthy yet. This is a natural argument for why PROJECT.md defers it to a later phase.

## MVP Definition

### Launch With (v1)

This section mirrors PROJECT.md's "Active" requirements — treat it as the already-agreed v1 scope, organized by dependency order rather than re-litigated.

- [ ] Accounts, groups, invites (incl. name-only members) — foundation everything else sits on
- [ ] Real-time chat with presence/typing, image + link sharing — the input substrate
- [ ] Manual expense CRUD with all four split types (equal/shares/exact/percentage) + person exclusion — the ledger the AI writes into must already work manually
- [ ] Multi-currency entry + one group settle-up currency with FX — needed before debt math is trustworthy
- [ ] Balances/ledger view with debt simplification, scoped per group — the actual "who owes whom" payoff
- [ ] Record settle-up (mark paid, no processing) — closes the loop without touching payment rails
- [ ] Chat → ledger AI extraction, continuous, writing to the same ledger as manual entry — the core hypothesis
- [ ] Multimodal receipt-photo reading, attached to the right expense — the second half of the core hypothesis
- [ ] Citation grounding ("jump to source message") on every AI-derived expense — the trust mechanism; without this the AI ledger is just an unverifiable black box
- [ ] Ambiguity flagging + AI chat presence (confirmation/clarifying messages) — makes "just another dude" real, not marketing copy
- [ ] Full field-level change history per expense — must be architected in from day 1, not added later
- [ ] Human override of any AI-produced data — the trust constraint that makes the rest safe to ship

### Add After Validation (v1.x)

- [ ] Prefilled Venmo/PayPal.me/Cash App settle-up deep links — once the ledger itself is trusted and debt simplification + multi-currency are proven correct in production
- [ ] Expense categories — cheap, additive polish once the core loop is validated
- [ ] Search/filter expenses — matters once groups accumulate real history
- [ ] Payment reminders/nudges — small addition once balances exist and are trusted

### Future Consideration (v2+)

- [ ] Native iOS/Android build — deferred per PROJECT.md; architecture should keep this cheap, not build it now
- [ ] CSV/PDF export — real but secondary utility (taxes, reimbursement); revisit once there's a retained user base asking for it
- [ ] Recurring/subscription expenses — orthogonal to the AI story; low priority
- [ ] Cross-group "friends" balances / social graph — different mental model than the group-first design; revisit only if usage data shows demand
- [ ] Personal budgeting / spending analytics dashboards — different product category; only if there's clear pull
- [ ] Full offline-first support — in tension with the live-AI-participant core mechanic; revisit if user research shows it's a blocker for target groups (e.g., trips with poor connectivity)

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|----------------------|----------|
| Real-time chat (send/receive, images, presence) | HIGH | MEDIUM | P1 |
| Manual expense CRUD + 4 split types | HIGH | LOW-MEDIUM | P1 |
| Balances/ledger + debt simplification | HIGH | MEDIUM | P1 |
| Chat → ledger AI extraction | HIGH | HIGH | P1 |
| Citation grounding (jump to source message) | HIGH | HIGH | P1 |
| Receipt-photo reading (multimodal) | HIGH | HIGH | P1 |
| Ambiguity flagging + AI chat presence | HIGH | MEDIUM-HIGH | P1 |
| Full field-level audit trail | HIGH (trust) | MEDIUM-HIGH | P1 |
| Human override of AI | HIGH (trust) | MEDIUM | P1 |
| Multi-currency + FX | MEDIUM-HIGH | MEDIUM-HIGH | P1 |
| Add members without accounts | MEDIUM-HIGH | MEDIUM | P1 |
| Record settle-up (no processing) | MEDIUM | LOW | P1 |
| Prefilled settle-up deep links (Venmo/PayPal/CashApp) | MEDIUM | MEDIUM | P2 |
| Expense categories | LOW-MEDIUM | LOW | P2 |
| Search/filter expenses | LOW-MEDIUM | LOW | P2 |
| Payment reminders | LOW | LOW | P2 |
| CSV/PDF export | LOW | LOW-MEDIUM | P3 |
| Recurring expenses | LOW | MEDIUM | P3 |
| Cross-group friend balances | LOW | MEDIUM-HIGH | P3 |
| Spending analytics/budgeting | LOW | MEDIUM | P3 |
| Native iOS/Android build | MEDIUM (long-term) | MEDIUM (if architected for it) | P3 (for v1 milestone) |

**Priority key:**
- P1: Must have for launch
- P2: Should have, add when possible
- P3: Nice to have, future consideration

## Competitor Feature Analysis

| Feature | Splitwise | Tricount | Settle Up | Splid | HippoSplit (closest AI analog) | ChatterBucks Approach |
|---------|-----------|----------|-----------|-------|-------------------------------|------------------------|
| Primary input method | Manual form entry (+ Pro receipt scan) | Manual form entry | Manual form entry | Manual form entry | Chat message, photo, or form | Chat is the *primary* surface; manual form is an equal, always-available second path into the same ledger |
| Split types | Equal, unequal %, shares, exact, adjustments | Equal, amount, custom shares | Equal, weights, itemized | Equal, unequal | Equal, custom, %, shares, itemized | Equal, shares/nights, exact, percentage (itemized resolves to "exact" under the hood) |
| Debt simplification | Yes — greedy heuristic, per-group toggle (off by default, historically buried in settings) | Yes — "reimbursement suggestions" | Yes — "fewest possible transfers" | Yes — offline-computed | Yes — "simplified payments" | Yes — always-on, per-group only (no cross-group netting, matching Splitwise's own reversal of that idea) |
| Multi-currency | Pro only (auto FX convert) | Yes, core feature | Yes, real-time rates | Yes, 150+ currencies | Yes, 150+ currencies | Yes — required active scope; group settles in one chosen currency |
| Receipt handling | Photo attach free; itemized OCR is Pro-only, camera-only capture (known complaint) | Photo attach | Photo attach (premium) | — | AI-parsed line items from photo | AI-read receipts flow through chat like any other image; no separate "scan" flow, no camera-only restriction |
| Add people without accounts | Workaround only (dummy email or web-only name-only group members) | — | Shareable view-only link | No sign-up needed by design | Guest access via link | Required, first-class (PROJECT.md) — with an explicit plan to avoid Splitwise's un-mergeable ghost-account trap |
| Change history / audit trail | Shows only the most recent edit as a comment; long-standing user complaint about lack of full history | Not surfaced as a differentiator | Not surfaced as a differentiator | Not surfaced as a differentiator | Not described in public materials | Full field-level history per expense, designed in from day 1 — direct differentiation from the category leader's known gap |
| AI role | None (beyond Pro OCR autofill) | None | None | None | Parses messages/photos into structured data on request; balances computed by backend, not the AI | AI is an always-on participant that proactively reads, proposes, flags ambiguity, and posts back into chat — not a parsing utility invoked per message |
| Grounding / source citation | N/A | N/A | N/A | N/A | Not described | Every AI-derived expense cites and links back to its exact source chat message(s) — no competitor analog found |
| Settle-up payment links | Venmo (US-only) + PayPal, real handoff to those apps | Not described as core | Not described as core | Not described as core | Not described | Deferred to a later phase (PROJECT.md) — compute-and-display only in v1 |
| Chat/communication | Comment-on-expense only | None | None | None | Chat-first surface, blended with expense entry | Full real-time group chat as a first-class, separate-but-linked surface from Expenses/Ledger pages |
| Pricing model (context only) | Freemium; Pro $4.99/mo | Free core + premium tier | Freemium | Free core, $4.99 one-time unlock | Free tier + $49.99/yr premium (only group creator needs it) | Not in scope for this research |

## Sources

- [Splitwise App Store listing](https://apps.apple.com/us/app/splitwise/id458023433)
- [Splitwise Pro](https://www.splitwise.com/pro)
- [Splitwise official site](https://www.splitwise.com/)
- [Splitwise: Debts Made Simple (official blog)](https://blog.splitwise.com/2012/09/14/debts-made-simple/)
- [Splitwise: What does the "simplify debts" setting do? (official help)](https://feedback.splitwise.com/knowledgebase/articles/107220-what-does-the-simplify-debts-setting-do)
- [Splitwise: Introducing Settle Up With Splitwise And Venmo (official blog)](https://blog.splitwise.com/2013/09/11/introducing-settle-up-with-splitwise-and-venmo/)
- [Splitwise feedback/helpdesk forums (multiple threads on history/audit trail, ghost users, cross-group debt shuffling)](https://feedback.splitwise.com/)
- [Algorithm Behind Splitwise's Debt Simplification Feature (Medium)](https://medium.com/@mithunmk93/algorithm-behind-splitwises-debt-simplification-feature-8ac485e97688)
- [I Finally Understood Ford–Fulkerson by Solving Splitwise's "Simplify Debts" (dev.to)](https://dev.to/ayush-k-anand/i-finally-understood-ford-fulkerson-by-solving-splitwises-simplify-debts-2dnp)
- [The Splitwise Problem (Anton Cao)](https://antoncao.me/blog/splitwise)
- [Tricount: Multi-Currency Support (official)](https://tricount.com/en-us/expense-tracker-features/multi-currency-support)
- [Tricount: Expense Tracker App Features (official)](https://tricount.com/en-us/expense-tracker-features)
- [Settle Up official site](https://settleup.app/)
- [Splid official site](http://splid.app/english)
- [Splitwise vs Splid vs SettleUp comparison (splitty)](https://splittyapp.com/learn/splitwise-vs-splid-vs-settleup/)
- [HippoSplit — Track and split group expenses, just by chatting (official)](https://hipposplit.com/)
- [HippoSplit — Tricount Alternative comparison page (official)](https://hipposplit.com/tricount-alternative/)
- [Introducing Citations on the Anthropic API (official Anthropic blog)](https://claude.com/blog/introducing-citations-api)
- [Citations - Claude Platform Docs (official)](https://platform.claude.com/docs/en/build-with-claude/citations)
- [Human-in-the-Loop Workflows for AI (Velt)](https://velt.dev/blog/designing-human-in-the-loop-workflows-ai-products)
- [Human-in-the-Loop Checkpoints for AI Agents (MindStudio)](https://www.mindstudio.ai/blog/human-in-the-loop-checkpoints-ai-agents)
- [How to Split Airbnb Costs When People Stay Different Nights](https://splitbillcalculator.net/split-airbnb-costs-different-nights.html)
- [ItemSplit — itemized bill splitter (tax/tip proration methodology)](https://itemsplit.com/)

---
*Feature research for: Group expense-splitting apps (chat-driven, AI-augmented)*
*Researched: 2026-07-13*
